import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OPERATIONS_CONSTANTS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class OperationsService {
  private readonly logger = new Logger(OperationsService.name);
  private isSnapshotting = false;

  constructor(private readonly prisma: PrismaService) {}

  async getDashboard() {
    const [
      hubs,
      slotGroups,
      vehicleGroups,
      chargerGroups,
      queuedSessions,
      openIncidents,
      activeOrders,
      ongoingTrips,
    ] = await Promise.all([
      this.prisma.hubs.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.parking_slots.groupBy({
        by: ['hub_id', 'status'],
        _count: { _all: true },
      }),
      this.prisma.vehicles.groupBy({
        by: ['current_hub_id', 'status', 'ownership_type'],
        _count: { _all: true },
        _avg: { battery_pct: true },
      }),
      this.prisma.charging_points.groupBy({
        by: ['hub_id', 'status'],
        _count: { _all: true },
      }),
      this.prisma.charging_sessions.findMany({
        where: { status: 'QUEUED' },
        select: { vehicles: { select: { current_hub_id: true } } },
      }),
      this.prisma.incidents.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      this.prisma.redistribution_orders.count({ where: { status: { in: ['PENDING', 'IN_PROGRESS'] } } }),
      this.prisma.trips.count({ where: { status: 'ONGOING' } }),
    ]);

    // 0. Gom nhóm thống kê chỗ đỗ theo Hub (đồng nhất công thức với HubsService)
    const hubSlotStats = new Map<bigint, { total: number; available: number; used: number }>();
    for (const g of slotGroups) {
      const count = g._count._all;
      const current = hubSlotStats.get(g.hub_id) ?? { total: 0, available: 0, used: 0 };
      current.total += count;
      if (g.status === 'AVAILABLE') current.available += count;
      if (g.status === 'OCCUPIED' || g.status === 'RESERVED') current.used += count;
      hubSlotStats.set(g.hub_id, current);
    }

    // 1. Gom nhóm thống kê xe theo Hub + toàn hệ thống (O(G))
    let totalVehicles = 0;
    let vehiclesAvailable = 0;
    let vehiclesInUse = 0;
    let vehiclesCharging = 0;
    let vehiclesMaintenance = 0;

    const hubVehicleStats = new Map<
      bigint,
      { total: number; sharedAvailable: number; weightedBatterySum: number }
    >();

    for (const g of vehicleGroups) {
      const count = g._count._all;
      totalVehicles += count;
      if (g.status === 'AVAILABLE') vehiclesAvailable += count;
      else if (g.status === 'IN_USE') vehiclesInUse += count;
      else if (g.status === 'CHARGING') vehiclesCharging += count;
      else if (g.status === 'MAINTENANCE') vehiclesMaintenance += count;

      if (g.current_hub_id !== null) {
        const current = hubVehicleStats.get(g.current_hub_id) ?? {
          total: 0,
          sharedAvailable: 0,
          weightedBatterySum: 0,
        };
        current.total += count;
        if (g.ownership_type === 'SHARED' && g.status === 'AVAILABLE') {
          current.sharedAvailable += count;
        }
        current.weightedBatterySum += (g._avg.battery_pct ?? 0) * count;
        hubVehicleStats.set(g.current_hub_id, current);
      }
    }

    // 2. Gom nhóm thống kê trụ sạc theo Hub
    const hubChargerStats = new Map<bigint, { total: number; available: number; faulty: number }>();
    for (const g of chargerGroups) {
      const count = g._count._all;
      const current = hubChargerStats.get(g.hub_id) ?? { total: 0, available: 0, faulty: 0 };
      current.total += count;
      if (g.status === 'AVAILABLE') current.available += count;
      else if (g.status === 'FAULT') current.faulty += count;
      hubChargerStats.set(g.hub_id, current);
    }

    // 3. Gom nhóm độ dài hàng đợi sạc theo Hub
    const hubQueueMap = new Map<bigint, number>();
    for (const s of queuedSessions) {
      const hId = s.vehicles.current_hub_id;
      if (hId !== null) {
        hubQueueMap.set(hId, (hubQueueMap.get(hId) ?? 0) + 1);
      }
    }

    // 4. Tổng hợp KPI & Cảnh báo cho từng Hub (O(H))
    const alerts: Array<{
      hub_id: string;
      hub_name: string;
      type: string;
      severity: string;
      message: string;
    }> = [];

    const hubMetrics = hubs.map((hub) => {
      const sStat = hubSlotStats.get(hub.id) ?? { total: 0, available: 0, used: 0 };
      const vStat = hubVehicleStats.get(hub.id) ?? { total: 0, sharedAvailable: 0, weightedBatterySum: 0 };
      const cStat = hubChargerStats.get(hub.id) ?? { total: 0, available: 0, faulty: 0 };
      const queueLen = hubQueueMap.get(hub.id) ?? 0;

      const occupancyPct =
        sStat.total > 0
          ? Number(((sStat.used / sStat.total) * 100).toFixed(2))
          : hub.max_parking_capacity > 0
            ? Number(((vStat.total / hub.max_parking_capacity) * 100).toFixed(2))
            : 0;

      const avgBatteryPct =
        vStat.total > 0 ? Number((vStat.weightedBatterySum / vStat.total).toFixed(2)) : 0;

      let healthStatus = 'NORMAL';

      if (occupancyPct >= hub.warning_threshold_pct) {
        healthStatus = 'OVERLOADED';
        alerts.push({
          hub_id: hub.id.toString(),
          hub_name: hub.name,
          type: 'OVERLOADED',
          severity: 'HIGH',
          message: `Hub ${hub.name} đạt ${occupancyPct}% sức chứa (ngưỡng ${hub.warning_threshold_pct}%).`,
        });
      }

      if (vStat.sharedAvailable <= OPERATIONS_CONSTANTS.LOW_FLEET_AVAILABLE_THRESHOLD) {
        if (healthStatus === 'NORMAL') healthStatus = 'LOW_FLEET';
        alerts.push({
          hub_id: hub.id.toString(),
          hub_name: hub.name,
          type: 'LOW_FLEET',
          severity: 'MEDIUM',
          message: `Hub ${hub.name} chỉ còn ${vStat.sharedAvailable} xe dùng chung sẵn sàng.`,
        });
      }

      if (
        cStat.faulty > 0 ||
        (cStat.total > 0 && queueLen > cStat.total * OPERATIONS_CONSTANTS.CHARGING_CONGESTION_MULTIPLIER)
      ) {
        if (healthStatus === 'NORMAL') healthStatus = 'CHARGING_CONGESTED';
        alerts.push({
          hub_id: hub.id.toString(),
          hub_name: hub.name,
          type: 'CHARGING_CONGESTED',
          severity: cStat.faulty > 0 ? 'HIGH' : 'MEDIUM',
          message: `Hub ${hub.name}: ${queueLen} xe chờ sạc, ${cStat.faulty} trụ bị lỗi FAULT.`,
        });
      }

      return {
        hub_id: hub.id.toString(),
        name: hub.name,
        hub_type: hub.hub_type,
        status: hub.status,
        health_status: healthStatus,
        occupancy_pct: occupancyPct,
        total_slots: sStat.total,
        available_slots: sStat.available,
        total_vehicles: vStat.total,
        available_vehicles: vStat.sharedAvailable,
        total_chargers: cStat.total,
        available_chargers: cStat.available,
        faulty_chargers: cStat.faulty,
        charging_queue_len: queueLen,
        avg_battery_pct: avgBatteryPct,
      };
    });

    return {
      summary: {
        total_hubs: hubs.length,
        total_vehicles: totalVehicles,
        vehicles_available: vehiclesAvailable,
        vehicles_in_use: vehiclesInUse,
        vehicles_charging: vehiclesCharging,
        vehicles_maintenance: vehiclesMaintenance,
        ongoing_trips: ongoingTrips,
        open_incidents: openIncidents,
        active_redistributions: activeOrders,
      },
      alerts,
      hubs: hubMetrics,
      generated_at: new Date(),
    };
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async recordTelemetrySnapshot() {
    if (this.isSnapshotting) {
      this.logger.warn('Bỏ qua Telemetry Snapshot vì lượt trước chưa xong.');
      return { recorded: 0, skipped: true };
    }

    this.isSnapshotting = true;
    try {
      const dashboard = await this.getDashboard();
      const activeHubs = dashboard.hubs.filter((h) => h.status === 'ACTIVE');

      if (activeHubs.length === 0) return { recorded: 0 };

      await this.prisma.hub_telemetry_logs.createMany({
        data: activeHubs.map((h) => ({
          hub_id: BigInt(h.hub_id),
          occupancy_pct: h.occupancy_pct,
          available_vehicles: h.available_vehicles,
          available_chargers: h.available_chargers,
          charging_queue_len: h.charging_queue_len,
          avg_battery_pct: h.avg_battery_pct,
        })),
      });

      this.logger.log(`Đã ghi telemetry snapshot cho ${activeHubs.length} Hub.`);
      return { recorded: activeHubs.length, alerts_count: dashboard.alerts.length };
    } catch (error) {
      this.logger.error('Lỗi ghi Telemetry Snapshot:', error);
      return { recorded: 0, error: true };
    } finally {
      this.isSnapshotting = false;
    }
  }

  async getHubTelemetry(hubId: bigint, limit = 24) {
    return this.prisma.hub_telemetry_logs.findMany({
      where: { hub_id: hubId },
      orderBy: { recorded_at: 'desc' },
      take: Math.min(Math.max(1, limit), 100),
    });
  }
}