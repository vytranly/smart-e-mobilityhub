import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class PriorityEngineService {
  constructor(private readonly prisma: PrismaService) {}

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

    // 1. S_battery (w1 = 0.45): Ưu tiên xe pin yếu, +20 nếu < 15%
    const sBattery = Math.min(100, Math.max(0, 100 - batteryPct) + (batteryPct < 15 ? 20 : 0));

    // 2. S_booking (w2 = 0.30): Áp lực lịch đặt từ Module 4
    let sBooking = 20;
    const soonThreshold = new Date(Date.now() + 30 * 60 * 1000);
    const upcomingRes = await this.prisma.reservations.findFirst({
      where: {
        vehicle_id: vehicleId,
        status: 'CONFIRMED',
        start_time: { lte: soonThreshold },
      },
    });

    if (upcomingRes) {
      sBooking = 100;
    } else {
      const [totalShared, availableShared] = await Promise.all([
        this.prisma.vehicles.count({ where: { current_hub_id: hubId, ownership_type: 'SHARED' } }),
        this.prisma.vehicles.count({ where: { current_hub_id: hubId, ownership_type: 'SHARED', status: 'AVAILABLE' } }),
      ]);
      if (totalShared > 0 && availableShared / totalShared < 0.2) {
        sBooking = 70;
      }
    }

    // 3. S_type (w3 = 0.15)
    let sType = ownershipType === 'SHARED' ? 80 : 60;
    if (ownershipType === 'PRIVATE' && isVip) sType += 20;

    // 4. S_wait (w4 = 0.10): Chống đói (Anti-Starvation)
    const waitingMinutes = Math.max(0, (Date.now() - requestedAt.getTime()) / 60000);
    const sWait = Math.min(100, waitingMinutes * 2);

    const score = 0.45 * sBattery + 0.3 * sBooking + 0.15 * sType + 0.1 * sWait + bonusPriority;
    return Number(Math.min(130, score).toFixed(4));
  }

  async recalculateHubQueue(hubId: bigint) {
    const queued = await this.prisma.charging_sessions.findMany({
      where: {
        status: 'QUEUED',
        vehicles: { current_hub_id: hubId },
      },
      include: { vehicles: true },
    });

    for (const item of queued) {
      const newScore = await this.calculateScore({
        hubId,
        vehicleId: item.vehicle_id,
        batteryPct: item.vehicles.battery_pct,
        ownershipType: item.vehicles.ownership_type,
        requestedAt: item.requested_at,
      });

      await this.prisma.charging_sessions.update({
        where: { id: item.id },
        data: { priority_score: newScore },
      });
    }
  }
}