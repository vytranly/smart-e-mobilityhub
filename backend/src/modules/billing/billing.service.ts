import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, transaction_ref_type } from '@prisma/client';
import { BILLING_CONSTANTS, TX_OPTIONS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { IncentivesService } from './incentives.service';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly incentivesService: IncentivesService,
  ) {}

  async getWalletSummary(userId: bigint) {
    const [user, recentTransactions] = await Promise.all([
      this.prisma.users.findUnique({
        where: { id: userId },
        select: { id: true, full_name: true, wallet_balance: true, green_points: true },
      }),
      this.prisma.transactions.findMany({
        where: { user_id: userId },
        orderBy: { created_at: 'desc' },
        take: 10,
      }),
    ]);

    if (!user) throw new NotFoundException('Không tìm thấy người dùng.');
    return {
      user_id: user.id.toString(),
      full_name: user.full_name,
      wallet_balance: Number(user.wallet_balance),
      green_points: user.green_points,
      recent_transactions: recentTransactions,
    };
  }

  async topup(userId: bigint, amount: number) {
    return this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.users.update({
        where: { id: userId },
        data: { wallet_balance: { increment: amount } },
        select: { id: true, wallet_balance: true, green_points: true },
      });

      const transaction = await tx.transactions.create({
        data: {
          user_id: userId,
          reference_type: 'TOPUP',
          amount,
          points_delta: 0,
          status: 'SUCCESS',
        },
      });

      return {
        wallet_balance: Number(updatedUser.wallet_balance),
        transaction,
      };
    }, TX_OPTIONS);
  }

  /** Bước 1: Tạo giao dịch nạp tiền PENDING + dữ liệu QR giả lập */
  async initTopup(userId: bigint, amount: number) {
    const transaction = await this.prisma.transactions.create({
      data: {
        user_id: userId,
        reference_type: 'TOPUP',
        amount,
        points_delta: 0,
        status: 'PENDING',
      },
    });

    const paymentCode = `EMOB-${transaction.id.toString().padStart(6, '0')}`;

    return {
      transaction_id: transaction.id.toString(),
      payment_code: paymentCode,
      amount,
      status: transaction.status,
      qr_payload: `SMART_EMOBILITY|TOPUP|${paymentCode}|${amount}`,
      expires_in_seconds: 600,
    };
  }

  /** Bước 2: Xác nhận nạp tiền (Idempotent + chống race condition cộng tiền 2 lần) */
  async confirmTopup(userId: bigint, transactionId: bigint) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.transactions.findUnique({
        where: { id: transactionId },
      });

      if (!existing || existing.user_id !== userId || existing.reference_type !== 'TOPUP') {
        throw new NotFoundException('Không tìm thấy giao dịch nạp tiền hợp lệ.');
      }

      if (existing.status === 'SUCCESS') {
        const user = await tx.users.findUnique({
          where: { id: userId },
          select: { wallet_balance: true },
        });
        return {
          already_confirmed: true,
          wallet_balance: Number(user?.wallet_balance ?? 0),
          transaction: existing,
        };
      }

      if (existing.status !== 'PENDING') {
        throw new BadRequestException(`Giao dịch đang ở trạng thái ${existing.status}, không thể xác nhận.`);
      }

      const locked = await tx.transactions.updateMany({
        where: { id: transactionId, status: 'PENDING' },
        data: { status: 'SUCCESS' },
      });
      if (locked.count === 0) {
        throw new ConflictException('Giao dịch đang được xử lý bởi yêu cầu khác.');
      }

      const amount = Number(existing.amount);
      const updatedUser = await tx.users.update({
        where: { id: userId },
        data: { wallet_balance: { increment: amount } },
        select: { wallet_balance: true },
      });

      return {
        already_confirmed: false,
        credited_amount: amount,
        wallet_balance: Number(updatedUser.wallet_balance),
        transaction: { ...existing, status: 'SUCCESS' },
      };
    }, TX_OPTIONS);
  }

  async redeemPoints(userId: bigint, points: number) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.users.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('Không tìm thấy người dùng.');
      if (user.green_points < points) {
        throw new BadRequestException(`Không đủ Điểm Xanh (hiện có ${user.green_points} điểm).`);
      }

      const vndValue = points * BILLING_CONSTANTS.VND_PER_POINT;

      const updatedUser = await tx.users.update({
        where: { id: userId },
        data: {
          green_points: { decrement: points },
          wallet_balance: { increment: vndValue },
        },
        select: { wallet_balance: true, green_points: true },
      });

      const transaction = await tx.transactions.create({
        data: {
          user_id: userId,
          reference_type: 'INCENTIVE',
          amount: vndValue,
          points_delta: -points,
          status: 'SUCCESS',
        },
      });

      return {
        redeemed_points: points,
        credited_vnd: vndValue,
        wallet_balance: Number(updatedUser.wallet_balance),
        green_points: updatedUser.green_points,
        transaction,
      };
    }, TX_OPTIONS);
  }

  async getTransactions(userId: bigint, refType?: transaction_ref_type) {
    return this.prisma.transactions.findMany({
      where: {
        user_id: userId,
        ...(refType && { reference_type: refType }),
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  }

  /** Hàm dùng chung: trừ ví an toàn (chống âm ví), cộng Điểm Xanh và ghi sổ cái transactions */
  private async applySettlement(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      referenceType: 'TRIP' | 'CHARGING';
      referenceId: bigint;
      finalCost: number;
      basePoints: number;
      bonusPoints: number;
    },
  ) {
    const { userId, referenceType, referenceId, finalCost, basePoints, bonusPoints } = params;
    const totalPoints = basePoints + bonusPoints;

    const user = await tx.users.findUnique({
      where: { id: userId },
      select: { wallet_balance: true },
    });
    const currentBalance = Number(user?.wallet_balance ?? 0);

    if (currentBalance < finalCost) {
      this.logger.warn(
        `[SHORTFALL] User #${userId} thiếu ${finalCost - currentBalance} VND cho ${referenceType} #${referenceId} (cần ${finalCost}, có ${currentBalance}).`,
      );
    }

    const newBalance = Math.max(0, currentBalance - finalCost);

    await tx.users.update({
      where: { id: userId },
      data: {
        wallet_balance: newBalance,
        ...(totalPoints > 0 && { green_points: { increment: totalPoints } }),
      },
    });

    await tx.transactions.create({
      data: {
        user_id: userId,
        reference_type: referenceType,
        reference_id: referenceId,
        amount: -finalCost,
        points_delta: basePoints,
        status: 'SUCCESS',
      },
    });

    if (bonusPoints > 0) {
      await tx.transactions.create({
        data: {
          user_id: userId,
          reference_type: 'INCENTIVE',
          reference_id: referenceId,
          amount: 0,
          points_delta: bonusPoints,
          status: 'SUCCESS',
        },
      });
    }
  }

  /** Thanh toán chuyến đi (gọi trong $transaction của Module 4 - TripsService.endTrip) */
  async settleTrip(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      tripId: bigint;
      vehicleType: string;
      durationMin: number;
      distanceKm: number;
      endHubId: bigint;
    },
  ) {
    const { userId, tripId, vehicleType, durationMin, distanceKm, endHubId } = params;

    const existingTx = await tx.transactions.findFirst({
      where: { reference_type: 'TRIP', reference_id: tripId, status: 'SUCCESS' },
    });
    if (existingTx) {
      const amount = Math.abs(Number(existingTx.amount));
      return {
        base_cost: amount,
        discount_pct: 0,
        final_cost: amount,
        base_green_points: existingTx.points_delta,
        bonus_green_points: 0,
        total_green_points: existingTx.points_delta,
        applied_rules: [],
      };
    }

    const rate =
      vehicleType === 'E_MOTO'
        ? BILLING_CONSTANTS.TRIP_RATES.E_MOTO
        : BILLING_CONSTANTS.TRIP_RATES.E_BIKE;
    const baseCost = rate.unlock + durationMin * rate.perMin;
    const basePoints = Math.max(
      BILLING_CONSTANTS.MIN_TRIP_POINTS,
      Math.round(distanceKm * BILLING_CONSTANTS.POINTS_PER_KM),
    );

    const incentive = await this.incentivesService.evaluateTripIncentives(tx, endHubId);
    const discountAmount = Math.round((baseCost * incentive.discount_pct) / 100);
    const finalCost = Math.max(0, baseCost - discountAmount);

    await this.applySettlement(tx, {
      userId,
      referenceType: 'TRIP',
      referenceId: tripId,
      finalCost,
      basePoints,
      bonusPoints: incentive.bonus_points,
    });

    return {
      base_cost: baseCost,
      discount_pct: incentive.discount_pct,
      final_cost: finalCost,
      base_green_points: basePoints,
      bonus_green_points: incentive.bonus_points,
      total_green_points: basePoints + incentive.bonus_points,
      applied_rules: incentive.applied_rules,
    };
  }

  /** Thanh toán phiên sạc xe cá nhân (gọi trong $transaction của Module 5 - ChargingDispatcherService) */
  async settleCharging(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      sessionId: bigint;
      energyKwh: number;
      startedAt: Date;
    },
  ) {
    const { userId, sessionId, energyKwh, startedAt } = params;

    const existingTx = await tx.transactions.findFirst({
      where: { reference_type: 'CHARGING', reference_id: sessionId, status: 'SUCCESS' },
    });
    if (existingTx) {
      const amount = Math.abs(Number(existingTx.amount));
      return {
        base_cost: amount,
        discount_pct: 0,
        final_cost: amount,
        bonus_green_points: 0,
        applied_rules: [],
      };
    }

    const baseCost = Math.round(energyKwh * BILLING_CONSTANTS.CHARGE_RATE_VND_PER_KWH);
    const incentive = await this.incentivesService.evaluateChargingIncentives(tx, startedAt);
    const discountAmount = Math.round((baseCost * incentive.discount_pct) / 100);
    const finalCost = Math.max(0, baseCost - discountAmount);

    await this.applySettlement(tx, {
      userId,
      referenceType: 'CHARGING',
      referenceId: sessionId,
      finalCost,
      basePoints: 0,
      bonusPoints: incentive.bonus_points,
    });

    return {
      base_cost: baseCost,
      discount_pct: incentive.discount_pct,
      final_cost: finalCost,
      bonus_green_points: incentive.bonus_points,
      applied_rules: incentive.applied_rules,
    };
  }
}