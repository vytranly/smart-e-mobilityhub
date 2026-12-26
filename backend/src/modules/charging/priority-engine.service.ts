import { Injectable } from '@nestjs/common';
import { CHARGING_CONSTANTS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class PriorityEngineService {
  constructor(private readonly prisma: PrismaService) {}

  /** Hàm thuần tính điểm ưu tiên trong RAM (không gọi DB) */
  computeScoreSync(params: {
    batteryPct: number;
    ownershipType: string;
    isVip: boolean;
    requestedAt: Date;
    hasUpcomingReservation: boolean;
    isHubLowFleet: boolean;
    bonusPriority?: number;
  }): number {
    const {
      batteryPct,
      ownershipType,
      isVip,
      requestedAt,
      hasUpcomingReservation,
      isHubLowFleet,
      bonusPriority = 0,
    } = params;

    const { BATTERY, BOOKING, TYPE, WAIT } = CHARGING_CONSTANTS.PRIORITY_WEIGHTS;

    // 1. S_battery: Ưu tiên xe pin yếu, cộng thưởng nếu dưới ngưỡng
    const lowBatteryBonus =
      batteryPct < CHARGING_CONSTANTS.LOW_BATTERY_THRESHOLD_PCT ? CHARGING_CONSTANTS.LOW_BATTERY_BONUS : 0;
    const sBattery = Math.min(100, Math.max(0, 100 - batteryPct) + lowBatteryBonus);

    // 2. S_booking: Áp lực lịch đặt từ Module 4
    const sBooking = hasUpcomingReservation ? 100 : isHubLowFleet ? 70 : 20;

    // 3. S_type
    let sType = ownershipType === 'SHARED' ? 80 : 60;
    if (ownershipType === 'PRIVATE' && isVip) sType += 20;

    // 4. S_wait: Chống đói (Anti-Starvation)
    const waitingMinutes = Math.max(0, (Date.now() - requestedAt.getTime()) / 60000);
    const sWait = Math.min(100, waitingMinutes * 2);

    const score = BATTERY * sBattery + BOOKING * sBooking + TYPE * sType + WAIT * sWait + bonusPriority;
    return Number(Math.min(130, score).toFixed(4));
  }

  /** Dùng khi tiếp nhận 1 yêu cầu sạc mới */
  async calculateScore(params: {
    hubId: bigint;
    vehicleId: bigint;
    batteryPct: number;
    ownershipType: string;
    isVip?: boolean;
    requestedAt: Date;
    bonusPriority?: number;
  }): Promise<number> {
    const { hubId, vehicleId, batteryPct, ownershipType, isVip = false, requestedAt, bonusPriority = 0 } = params;
    const soonThreshold = new Date(Date.now() + CHARGING_CONSTANTS.UPCOMING_RESERVATION_WINDOW_MS);

    const [upcomingRes, totalShared, availableShared] = await Promise.all([
      this.prisma.reservations.findFirst({
        where: { vehicle_id: vehicleId, status: 'CONFIRMED', start_time: { lte: soonThreshold } },
        select: { id: true },
      }),
      this.prisma.vehicles.count({ where: { current_hub_id: hubId, ownership_type: 'SHARED' } }),
      this.prisma.vehicles.count({
        where: { current_hub_id: hubId, ownership_type: 'SHARED', status: 'AVAILABLE' },
      }),
    ]);

    return this.computeScoreSync({
      batteryPct,
      ownershipType,
      isVip,
      requestedAt,
      hasUpcomingReservation: Boolean(upcomingRes),
      isHubLowFleet: totalShared > 0 && availableShared / totalShared < CHARGING_CONSTANTS.LOW_FLEET_RATIO_THRESHOLD,
      bonusPriority,
    });
  }

  /** Batch recalculation: chỉ tốn 4 query cố định bất kể độ dài hàng đợi */
  async recalculateHubQueue(hubId: bigint): Promise<void> {
    const queued = await this.prisma.charging_sessions.findMany({
      where: {
        status: 'QUEUED',
        vehicles: { current_hub_id: hubId },
      },
      select: {
        id: true,
        vehicle_id: true,
        requested_at: true,
        bonus_priority: true,
        is_vip: true,
        vehicles: { select: { battery_pct: true, ownership_type: true } },
      },
    });

    if (queued.length === 0) return;

    const vehicleIds = queued.map((q) => q.vehicle_id);
    const soonThreshold = new Date(Date.now() + CHARGING_CONSTANTS.UPCOMING_RESERVATION_WINDOW_MS);

    const [upcomingReservations, totalShared, availableShared] = await Promise.all([
      this.prisma.reservations.findMany({
        where: {
          vehicle_id: { in: vehicleIds },
          status: 'CONFIRMED',
          start_time: { lte: soonThreshold },
        },
        select: { vehicle_id: true },
      }),
      this.prisma.vehicles.count({ where: { current_hub_id: hubId, ownership_type: 'SHARED' } }),
      this.prisma.vehicles.count({
        where: { current_hub_id: hubId, ownership_type: 'SHARED', status: 'AVAILABLE' },
      }),
    ]);

    const reservedVehicleSet = new Set(
      upcomingReservations.map((r) => r.vehicle_id).filter((id): id is bigint => id !== null),
    );
    const isHubLowFleet =
      totalShared > 0 && availableShared / totalShared < CHARGING_CONSTANTS.LOW_FLEET_RATIO_THRESHOLD;

    const updates = queued.map((item) => {
      const newScore = this.computeScoreSync({
        batteryPct: item.vehicles.battery_pct,
        ownershipType: item.vehicles.ownership_type,
        isVip: item.is_vip,
        requestedAt: item.requested_at,
        hasUpcomingReservation: reservedVehicleSet.has(item.vehicle_id),
        isHubLowFleet,
        bonusPriority: item.bonus_priority,
      });

      return this.prisma.charging_sessions.update({
        where: { id: item.id },
        data: { priority_score: newScore },
      });
    });

    await this.prisma.$transaction(updates);
  }
}