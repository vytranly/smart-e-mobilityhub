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

  /** Trừ Điểm Xanh trực tiếp vào hóa đơn -> phần còn lại mới trừ ví (chống âm ví & ghi sổ cái đầy đủ) */
  private async applySettlement(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      referenceType: 'TRIP' | 'CHARGING';
      referenceId: bigint;
      finalCost: number;
      basePoints: number;
      bonusPoints: number;
      pointsToUse?: number;
    },
  ) {
    const {
      userId,
      referenceType,
      referenceId,
      finalCost,
      basePoints,
      bonusPoints,
      pointsToUse = 0,
    } = params;

    const user = await tx.users.findUnique({
      where: { id: userId },
      select: { wallet_balance: true, green_points: true },
    });
    const currentBalance = Number(user?.wallet_balance ?? 0);
    const currentPoints = user?.green_points ?? 0;

    // 1. Tính số điểm thực tế được phép khấu trừ (không vượt quá điểm hiện có & không vượt quá hóa đơn)
    const maxPointsForBill = Math.ceil(finalCost / BILLING_CONSTANTS.VND_PER_POINT);
    const actualPointsUsed = Math.max(0, Math.min(pointsToUse, currentPoints, maxPointsForBill));
    const pointsDiscountVnd = Math.min(finalCost, actualPointsUsed * BILLING_CONSTANTS.VND_PER_POINT);
    const payableFromWallet = Math.max(0, finalCost - pointsDiscountVnd);

    if (currentBalance < payableFromWallet) {
      this.logger.warn(
        `[SHORTFALL] User #${userId} thiếu ${payableFromWallet - currentBalance} VND cho ${referenceType} #${referenceId}.`,
      );
    }

    const totalEarnedPoints = basePoints + bonusPoints;
    const newBalance = Math.max(0, currentBalance - payableFromWallet);
    const newGreenPoints = currentPoints - actualPointsUsed + totalEarnedPoints;

    await tx.users.update({
      where: { id: userId },
      data: {
        wallet_balance: newBalance,
        green_points: newGreenPoints,
      },
    });

    // Ghi giao dịch thanh toán chính (số tiền thực trừ từ ví)
    await tx.transactions.create({
      data: {
        user_id: userId,
        reference_type: referenceType,
        reference_id: referenceId,
        amount: -payableFromWallet,
        points_delta: basePoints,
        status: 'SUCCESS',
      },
    });

    // Ghi sổ cái nếu có khấu trừ Điểm Xanh
    if (actualPointsUsed > 0) {
      await tx.transactions.create({
        data: {
          user_id: userId,
          reference_type: 'INCENTIVE',
          reference_id: referenceId,
          amount: 0,
          points_delta: -actualPointsUsed,
          status: 'SUCCESS',
        },
      });
    }

    // Ghi sổ cái nếu có điểm thưởng ưu đãi (RETURN_LOW_HUB / OFF_PEAK_CHARGE)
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

    return {
      points_used: actualPointsUsed,
      points_discount_vnd: pointsDiscountVnd,
      payable_from_wallet: payableFromWallet,
    };
  }

  /** Thanh toán chuyến đi (gọi trong $transaction của TripsService.endTrip) */
  async settleTrip(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      tripId: bigint;
      vehicleType: string;
      durationMin: number;
      distanceKm: number;
      endHubId: bigint;
      pointsToUse?: number;
    },
  ) {
    const { userId, tripId, vehicleType, durationMin, distanceKm, endHubId, pointsToUse = 0 } = params;

    const existingTx = await tx.transactions.findFirst({
      where: { reference_type: 'TRIP', reference_id: tripId, status: 'SUCCESS' },
    });
    if (existingTx) {
      const amount = Math.abs(Number(existingTx.amount));
      return {
        base_cost: amount,
        discount_pct: 0,
        final_cost: amount,
        points_used: 0,
        points_discount_vnd: 0,
        payable_from_wallet: amount,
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

    const paymentBreakdown = await this.applySettlement(tx, {
      userId,
      referenceType: 'TRIP',
      referenceId: tripId,
      finalCost,
      basePoints,
      bonusPoints: incentive.bonus_points,
      pointsToUse,
    });

    return {
      base_cost: baseCost,
      discount_pct: incentive.discount_pct,
      final_cost: finalCost,
      ...paymentBreakdown,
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

  /**
   * Thanh toán TRƯỚC phí sạc xe cá nhân (chạy trong $transaction của ChargingService.createRequest).
   * Kiểm tra số dư ví >= finalCost; nếu không đủ sẽ từ chối không cho vào hàng đợi sạc.
   */
  async prepayCharging(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      sessionId: bigint;
      estimatedEnergyKwh: number;
      requestedAt: Date;
    },
  ) {
    const { userId, sessionId, estimatedEnergyKwh, requestedAt } = params;

    const baseCost = Math.round(estimatedEnergyKwh * BILLING_CONSTANTS.CHARGE_RATE_VND_PER_KWH);
    const incentive = await this.incentivesService.evaluateChargingIncentives(tx, requestedAt);
    const discountAmount = Math.round((baseCost * incentive.discount_pct) / 100);
    const finalCost = Math.max(0, baseCost - discountAmount);

    const user = await tx.users.findUnique({
      where: { id: userId },
      select: { wallet_balance: true, green_points: true },
    });
    const currentBalance = Number(user?.wallet_balance ?? 0);

    if (currentBalance < finalCost) {
      throw new BadRequestException(
        `Số dư ví không đủ để thanh toán trước phí sạc (${finalCost.toLocaleString('vi-VN')} VND, hiện có ${currentBalance.toLocaleString('vi-VN')} VND). Vui lòng nạp thêm tiền.`,
      );
    }

    const updatedUser = await tx.users.update({
      where: { id: userId },
      data: {
        wallet_balance: currentBalance - finalCost,
        green_points: { increment: incentive.bonus_points },
      },
      select: { wallet_balance: true, green_points: true },
    });

    await tx.transactions.create({
      data: {
        user_id: userId,
        reference_type: 'CHARGING',
        reference_id: sessionId,
        amount: -finalCost,
        points_delta: 0,
        status: 'SUCCESS',
      },
    });

    if (incentive.bonus_points > 0) {
      await tx.transactions.create({
        data: {
          user_id: userId,
          reference_type: 'INCENTIVE',
          reference_id: sessionId,
          amount: 0,
          points_delta: incentive.bonus_points,
          status: 'SUCCESS',
        },
      });
    }

    return {
      estimated_energy_kwh: estimatedEnergyKwh,
      base_cost: baseCost,
      discount_pct: incentive.discount_pct,
      final_cost: finalCost,
      bonus_green_points: incentive.bonus_points,
      wallet_balance: Number(updatedUser.wallet_balance),
      applied_rules: incentive.applied_rules,
    };
  }

  /**
   * Hoàn tiền phần pin chưa sạc khi hủy chờ (100%) hoặc dừng sạc sớm (tính theo tỷ lệ chưa nạp).
   */
  async refundCharging(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      sessionId: bigint;
      startBatteryPct: number;
      currentBatteryPct: number;
      targetBatteryPct: number;
    },
  ): Promise<{ refund_amount: number }> {
    const { userId, sessionId, startBatteryPct, currentBatteryPct, targetBatteryPct } = params;

    const prepaidTx = await tx.transactions.findFirst({
      where: {
        user_id: userId,
        reference_type: 'CHARGING',
        reference_id: sessionId,
        status: 'SUCCESS',
        amount: { lt: 0 },
      },
    });
    if (!prepaidTx) return { refund_amount: 0 };

    // Chống hoàn tiền 2 lần (Idempotency)
    const existingRefund = await tx.transactions.findFirst({
      where: {
        user_id: userId,
        reference_type: 'CHARGING',
        reference_id: sessionId,
        status: 'SUCCESS',
        amount: { gt: 0 },
      },
    });
    if (existingRefund) return { refund_amount: 0 };

    const prepaidAmount = Math.abs(Number(prepaidTx.amount));
    const plannedDelta = Math.max(1, targetBatteryPct - startBatteryPct);
    const actualDelta = Math.max(0, currentBatteryPct - startBatteryPct);
    const unusedRatio = Math.max(0, Math.min(1, (plannedDelta - actualDelta) / plannedDelta));
    const refundAmount = Math.round(prepaidAmount * unusedRatio);

    if (refundAmount <= 0) return { refund_amount: 0 };

    await tx.users.update({
      where: { id: userId },
      data: { wallet_balance: { increment: refundAmount } },
    });

    await tx.transactions.create({
      data: {
        user_id: userId,
        reference_type: 'CHARGING',
        reference_id: sessionId,
        amount: refundAmount,
        points_delta: 0,
        status: 'SUCCESS',
      },
    });

    return { refund_amount: refundAmount };
  }
}