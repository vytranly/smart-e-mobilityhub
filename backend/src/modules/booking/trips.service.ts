import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  BILLING_CONSTANTS,
  BOOKING_CONSTANTS,
  CHARGING_CONSTANTS,
  TX_OPTIONS,
} from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { ChargingService } from '../charging/charging.service';
import { HubsService } from '../hub-fleet/hubs.service';
import { SlotsService } from '../hub-fleet/slots.service';
import { VehiclesService } from '../hub-fleet/vehicles.service';
import { EndTripDto } from './dto/end-trip.dto';
import { StartTripDto } from './dto/start-trip.dto';

interface ResolvedStartTarget {
  vehicleId: bigint;
  expectedVersion: number;
  reservationId: bigint | null;
}

@Injectable()
export class TripsService {
  private readonly logger = new Logger(TripsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vehiclesService: VehiclesService,
    private readonly slotsService: SlotsService,
    private readonly hubsService: HubsService,
    private readonly billingService: BillingService,
    private readonly chargingService: ChargingService,
  ) {}

  private async resolveStartFromReservation(
    tx: Prisma.TransactionClient,
    userId: bigint,
    reservationIdStr: string,
  ): Promise<ResolvedStartTarget> {
    const res = await tx.reservations.findUnique({
      where: { id: BigInt(reservationIdStr) },
    });
    if (!res || res.user_id !== userId || res.status !== 'CONFIRMED' || !res.vehicle_id) {
      throw new BadRequestException('Đơn đặt xe không hợp lệ hoặc đã hết hạn.');
    }
    if (res.expires_at < new Date()) {
      throw new BadRequestException('Đơn đặt xe đã quá thời gian giữ chỗ.');
    }

    const vehicle = await tx.vehicles.findUnique({ where: { id: res.vehicle_id } });
    if (!vehicle) throw new NotFoundException('Không tìm thấy xe.');

    await tx.reservations.update({
      where: { id: res.id },
      data: { status: 'CHECKED_IN' },
    });

    return {
      vehicleId: vehicle.id,
      expectedVersion: vehicle.version,
      reservationId: res.id,
    };
  }

  private async resolveStartDirect(
    tx: Prisma.TransactionClient,
    dto: StartTripDto,
  ): Promise<ResolvedStartTarget> {
    if (!dto.vehicle_id || !dto.expected_version) {
      throw new BadRequestException('Cần cung cấp reservation_id hoặc (vehicle_id + expected_version).');
    }

    const vehicleId = BigInt(dto.vehicle_id);
    let expectedVersion = dto.expected_version;

    const vehicle = await tx.vehicles.findUnique({ where: { id: vehicleId } });
    if (!vehicle || vehicle.ownership_type !== 'SHARED') {
      throw new NotFoundException('Không tìm thấy xe dùng chung.');
    }
    if (vehicle.battery_pct < BOOKING_CONSTANTS.MIN_BATTERY_TO_RENT_PCT) {
      throw new BadRequestException(
        `Xe có mức pin dưới ${BOOKING_CONSTANTS.MIN_BATTERY_TO_RENT_PCT}%, không thể mở khóa.`,
      );
    }
    if (vehicle.status === 'AVAILABLE') {
      const reserved = await this.vehiclesService.transitionStatus(tx, vehicleId, 'RESERVED', expectedVersion);
      expectedVersion = reserved!.version;
    }

    return { vehicleId, expectedVersion, reservationId: null };
  }

  private async releaseOldSlotIfOccupied(tx: Prisma.TransactionClient, oldSlotId: bigint | null) {
    if (!oldSlotId) return;
    const oldSlot = await tx.parking_slots.findUnique({ where: { id: oldSlotId } });
    if (oldSlot && oldSlot.status === 'OCCUPIED') {
      await this.slotsService.transitionSlotStatus(tx, oldSlot.id, 'AVAILABLE', oldSlot.version);
    }
  }

  async startTrip(userId: bigint, dto: StartTripDto) {
    const ongoing = await this.prisma.trips.findFirst({
      where: { user_id: userId, status: 'ONGOING' },
    });
    if (ongoing) {
      throw new BadRequestException('Bạn đang có một chuyến đi chưa kết thúc.');
    }

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { wallet_balance: true },
    });
    const currentBalance = Number(user?.wallet_balance ?? 0);
    if (currentBalance < BILLING_CONSTANTS.MIN_BALANCE_TO_RENT) {
      throw new BadRequestException(
        `Số dư ví tối thiểu để thuê xe là ${BILLING_CONSTANTS.MIN_BALANCE_TO_RENT.toLocaleString('vi-VN')} VND (hiện có ${currentBalance.toLocaleString('vi-VN')} VND). Vui lòng nạp thêm tiền.`,
      );
    }

    let startHubId: bigint | null = null;

    const trip = await this.prisma.$transaction(async (tx) => {
      const { vehicleId, expectedVersion, reservationId } = dto.reservation_id
        ? await this.resolveStartFromReservation(tx, userId, dto.reservation_id)
        : await this.resolveStartDirect(tx, dto);

      const vehicle = await tx.vehicles.findUnique({ where: { id: vehicleId } });
      if (!vehicle || !vehicle.current_hub_id) {
        throw new BadRequestException('Xe không có thông tin Hub xuất phát hợp lệ.');
      }

      startHubId = vehicle.current_hub_id;

      await this.vehiclesService.transitionStatus(tx, vehicleId, 'IN_USE', expectedVersion);
      await tx.vehicles.update({
        where: { id: vehicleId },
        data: { current_slot_id: null },
      });

      await this.releaseOldSlotIfOccupied(tx, vehicle.current_slot_id);

      return tx.trips.create({
        data: {
          reservation_id: reservationId,
          user_id: userId,
          vehicle_id: vehicleId,
          start_hub_id: startHubId,
          start_time: new Date(),
          start_battery_pct: vehicle.battery_pct,
          status: 'ONGOING',
        },
      });
    }, TX_OPTIONS);

    if (startHubId) await this.hubsService.broadcastHubState(startHubId);
    return trip;
  }

  async endTrip(userId: bigint, tripId: bigint, dto: EndTripDto) {
    const trip = await this.prisma.trips.findUnique({
      where: { id: tripId },
      include: { vehicles: true },
    });

    if (!trip || trip.user_id !== userId) {
      throw new NotFoundException('Không tìm thấy chuyến đi.');
    }
    if (trip.status !== 'ONGOING') {
      throw new BadRequestException('Chuyến đi này đã kết thúc.');
    }

    const endHubId = BigInt(dto.end_hub_id);
    const endSlotId = dto.end_slot_id ? BigInt(dto.end_slot_id) : null;
    const endTime = new Date();

    const durationMin = Math.max(1, Math.ceil((endTime.getTime() - trip.start_time.getTime()) / 60000));
    const distanceKm = dto.distance_km ?? Number((durationMin * 0.25).toFixed(2));

    const { completedTrip, settlement } = await this.prisma.$transaction(async (tx) => {
      if (endSlotId) {
        const slot = await tx.parking_slots.findUnique({ where: { id: endSlotId } });
        if (!slot || slot.hub_id !== endHubId) {
          throw new BadRequestException('Chỗ đỗ không thuộc Hub trả xe.');
        }
        await this.slotsService.transitionSlotStatus(tx, slot.id, 'OCCUPIED', slot.version);
      }

      await this.vehiclesService.transitionStatus(tx, trip.vehicle_id, 'AVAILABLE', trip.vehicles.version);
      await tx.vehicles.update({
        where: { id: trip.vehicle_id },
        data: {
          current_hub_id: endHubId,
          current_slot_id: endSlotId,
        },
      });

      const updatedTrip = await tx.trips.update({
        where: { id: tripId },
        data: {
          end_hub_id: endHubId,
          end_time: endTime,
          end_battery_pct: trip.vehicles.battery_pct,
          status: 'COMPLETED',
        },
      });

      const billingResult = await this.billingService.settleTrip(tx, {
        userId,
        tripId,
        vehicleType: trip.vehicles.vehicle_type,
        durationMin,
        distanceKm,
        endHubId,
        pointsToUse: dto.points_to_use ?? 0,
      });

      return { completedTrip: updatedTrip, settlement: billingResult };
    }, TX_OPTIONS);

    // Tự động đẩy xe SHARED pin < 30% vào hàng đợi sạc (Module 5)
    let autoQueuedCharging = false;
    if (
      trip.vehicles.ownership_type === 'SHARED' &&
      trip.vehicles.battery_pct < CHARGING_CONSTANTS.AUTO_CHARGE_THRESHOLD_PCT
    ) {
      try {
        await this.chargingService.enqueueSharedVehicle(endHubId, trip.vehicle_id);
        autoQueuedCharging = true;
      } catch (err) {
        this.logger.warn(
          `Không thể tự động xếp hàng sạc cho xe #${trip.vehicle_id}: ${(err as Error).message}`,
        );
      }
    }

    await this.hubsService.broadcastHubState(endHubId);
    if (trip.start_hub_id !== endHubId) {
      await this.hubsService.broadcastHubState(trip.start_hub_id);
    }

    return {
      ...completedTrip,
      duration_minutes: durationMin,
      distance_km: distanceKm,
      total_cost: settlement.final_cost,
      earned_green_points: settlement.total_green_points,
      auto_queued_charging: autoQueuedCharging,
      settlement,
    };
  }

  async findMyTrips(userId: bigint) {
    const trips = await this.prisma.trips.findMany({
      where: { user_id: userId },
      include: { vehicles: true },
      orderBy: { start_time: 'desc' },
    });

    if (trips.length === 0) return [];

    const tripIds = trips.map((t) => t.id);
    const txs = await this.prisma.transactions.findMany({
      where: {
        user_id: userId,
        reference_type: 'TRIP',
        reference_id: { in: tripIds },
        status: 'SUCCESS',
      },
      select: { reference_id: true, amount: true },
    });
    const txCostMap = new Map<string, number>();
    for (const tx of txs) {
      if (tx.reference_id !== null) {
        txCostMap.set(tx.reference_id.toString(), Math.abs(Number(tx.amount)));
      }
    }

    return trips.map((t) => {
      const durationMin =
        t.end_time && t.start_time
          ? Math.max(1, Math.ceil((t.end_time.getTime() - t.start_time.getTime()) / 60000))
          : undefined;
      let totalCost = txCostMap.get(t.id.toString());
      if (totalCost === undefined && t.status === 'COMPLETED' && durationMin !== undefined) {
        const rate =
          t.vehicles?.vehicle_type === 'E_MOTO'
            ? BILLING_CONSTANTS.TRIP_RATES.E_MOTO
            : BILLING_CONSTANTS.TRIP_RATES.E_BIKE;
        totalCost = rate.unlock + durationMin * rate.perMin;
      }
      return {
        ...t,
        duration_minutes: durationMin,
        total_cost: totalCost,
      };
    });
  }
}