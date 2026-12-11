import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class OperationsService {
  private readonly logger = new Logger(OperationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getDashboard() {
    const [hubs, vehicles, chargingPoints, queuedSessions, openIncidents, activeOrders, ongoingTrips] =
      await Promise.all([
        this.prisma.hubs.findMany({ orderBy: { id: 'asc' } }),
        this.prisma.vehicles.findMany(),
        this.prisma.charging_points.findMany(),
        this.prisma.charging_sessions.findMany({
          where: { status: 'QUEUED' },
          include: { vehicles: { select: { current_hub_id: true } } },
        }),
        this.prisma.incidents.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
        this.prisma.redistribution_orders.count({ where: { status: { in: ['PENDING', 'IN_PROGRESS'] } } }),
        this.prisma.trips.count({ where: { status: 'ONGOING' } }),
      ]);

    const alerts: Array<{ hub_id: string; hub_name: string; type: string; severity: string; message: string }> = [];

    const hubMetrics = hubs.map((hub) => {
      const hubVehicles = vehicles.filter((v) => v.current_hub_id === hub.id);
      const sharedAvailable = hubVehicles.filter(
        (v) => v.ownership_type === 'SHARED' && v.status === 'AVAILABLE',
      ).length;
      const hubChargers = chargingPoints.filter((c) => c.hub_id === hub.id);
      const availableChargers = hubChargers.filter((c) => c.status === 'AVAILABLE').length;
      const faultyChargers = hubChargers.filter((c) => c.status === 'FAULT').length;
      const queueLen = queuedSessions.filter((s) => s.vehicles.current_hub_id === hub.id).length;

      const occupancyPct =
        hub.max_parking_capacity > 0
          ? Number(((hubVehicles.length / hub.max_parking_capacity) * 100).toFixed(2))
          : 0;

      const avgBatteryPct =
        hubVehicles.length > 0
          ? Number((hubVehicles.reduce((sum, v) => sum + v.battery_pct, 0) / hubVehicles.length).toFixed(2))
          : 0;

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

      if (sharedAvailable <= 2) {
        if (healthStatus === 'NORMAL') healthStatus = 'LOW_FLEET';
        alerts.push({
          hub_id: hub.id.toString(),
          hub_name: hub.name,
          type: 'LOW_FLEET',
          severity: 'MEDIUM',
          message: `Hub ${hub.name} chỉ còn ${sharedAvailable} xe dùng chung sẵn sàng.`,
        });
      }

      if (faultyChargers > 0 || (hubChargers.length > 0 && queueLen > hubChargers.length * 2)) {
        if (healthStatus === 'NORMAL') healthStatus = 'CHARGING_CONGESTED';
        alerts.push({
          hub_id: hub.id.toString(),
          hub_name: hub.name,
          type: 'CHARGING_CONGESTED',
          severity: faultyChargers > 0 ? 'HIGH' : 'MEDIUM',
          message: `Hub ${hub.name}: ${queueLen} xe chờ sạc, ${faultyChargers} trụ bị lỗi FAULT.`,
        });
      }

      return {
        hub_id: hub.id.toString(),
        name: hub.name,
        hub_type: hub.hub_type,
        status: hub.status,
        health_status: healthStatus,
        occupancy_pct: occupancyPct,
        total_vehicles: hubVehicles.length,
        available_vehicles: sharedAvailable,
        total_chargers: hubChargers.length,
        available_chargers: availableChargers,
        faulty_chargers: faultyChargers,
        charging_queue_len: queueLen,
        avg_battery_pct: avgBatteryPct,
      };
    });

    return {
      summary: {
        total_hubs: hubs.length,
        total_vehicles: vehicles.length,
        vehicles_available: vehicles.filter((v) => v.status === 'AVAILABLE').length,
        vehicles_in_use: vehicles.filter((v) => v.status === 'IN_USE').length,
        vehicles_charging: vehicles.filter((v) => v.status === 'CHARGING').length,
        vehicles_maintenance: vehicles.filter((v) => v.status === 'MAINTENANCE').length,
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
  }

  async getHubTelemetry(hubId: bigint, limit = 24) {
    return this.prisma.hub_telemetry_logs.findMany({
      where: { hub_id: hubId },
      orderBy: { recorded_at: 'desc' },
      take: Math.min(Math.max(1, limit), 100),
    });
  }
}