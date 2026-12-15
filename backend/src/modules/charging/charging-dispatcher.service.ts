import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { charging_points } from '@prisma/client';
import { CHARGING_CONSTANTS, TX_OPTIONS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { HubsService } from '../hub-fleet/hubs.service';
import { VehiclesService } from '../hub-fleet/vehicles.service';
import { ChargingService, ChargingSessionWithVehicle } from './charging.service';
import { PriorityEngineService } from './priority-engine.service';
import { EventsGateway } from '../../common/websocket/events.gateway';
@Injectable()
export class ChargingDispatcherService {
  private readonly logger = new Logger(ChargingDispatcherService.name);
  private isRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly chargingService: ChargingService,
    private readonly priorityEngine: PriorityEngineService,
    private readonly vehiclesService: VehiclesService,
    private readonly hubsService: HubsService,
    private readonly billingService: BillingService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  @Cron('*/30 * * * * *')
  async runSchedulerTick() {
    if (this.isRunning) {
      this.logger.warn('Bỏ qua tick ChargingDispatcher vì lượt trước vẫn đang chạy.');
      return;
    }

    this.isRunning = true;
    try {
      const hubs = await this.prisma.hubs.findMany({ select: { id: true } });
      for (const hub of hubs) {
        await this.processHub(hub.id);
      }
    } catch (error) {
      this.logger.error('Lỗi trong ChargingDispatcher tick:', error);
    } finally {
      this.isRunning = false;
    }
  }

  async processHub(hubId: bigint) {
    let changed = false;

    const activeSessions = await this.prisma.charging_sessions.findMany({
      where: {
        status: 'CHARGING',
        vehicles: { current_hub_id: hubId },
      },
      include: { vehicles: true, charging_points: true },
    });

    for (const session of activeSessions) {
      if (session.charging_points?.status === 'FAULT') {
        await this.handleFaultySession(session);
        changed = true;
        continue;
      }

      if (session.vehicles.battery_pct >= session.target_battery_pct) {
        await this.completeSession(session);
        changed = true;
      }
    }

    await this.priorityEngine.recalculateHubQueue(hubId);

    const availablePoints = await this.prisma.charging_points.findMany({
      where: { hub_id: hubId, status: 'AVAILABLE' },
    });

    if (availablePoints.length > 0) {
      const queuedList = await this.prisma.charging_sessions.findMany({
        where: {
          status: 'QUEUED',
          vehicles: { current_hub_id: hubId },
        },
        include: { vehicles: true },
        orderBy: [{ priority_score: 'desc' }, { requested_at: 'asc' }],
        take: availablePoints.length,
      });

      for (let i = 0; i < queuedList.length; i++) {
        const assigned = await this.assignChargingPoint(queuedList[i], availablePoints[i]);
        if (assigned) changed = true;
      }
    }

    if (changed) {
      await this.hubsService.broadcastHubState(hubId);
    }
    return { hub_id: hubId.toString(), dispatched: changed };
  }

  private async assignChargingPoint(
    session: ChargingSessionWithVehicle,
    point: charging_points,
  ): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const updatedPoint = await tx.charging_points.updateMany({
          where: { id: point.id, status: 'AVAILABLE', version: point.version },
          data: { status: 'CHARGING', version: { increment: 1 } },
        });
        if (updatedPoint.count === 0) {
          throw new Error('Trụ sạc đã được gán bởi tiến trình khác.');
        }

        if (session.vehicles.ownership_type === 'SHARED' && session.vehicles.status === 'AVAILABLE') {
          await this.vehiclesService.transitionStatus(tx, session.vehicle_id, 'CHARGING', session.vehicles.version);
        }

        await tx.charging_sessions.update({
          where: { id: session.id },
          data: {
            charging_point_id: point.id,
            status: 'CHARGING',
            start_battery_pct: session.vehicles.battery_pct,
            started_at: new Date(),
          },
        });
      }, TX_OPTIONS);
      return true;
    } catch (err) {
      this.logger.warn(`Bỏ qua gán trụ #${point.id} cho phiên #${session.id}: ${(err as Error).message}`);
      return false;
    }
  }

  private async completeSession(session: ChargingSessionWithVehicle) {
    const energyKwh = this.chargingService.calculateEnergyKwh(
      session.start_battery_pct,
      session.vehicles.battery_pct,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.charging_sessions.update({
        where: { id: session.id },
        data: {
          status: 'COMPLETED',
          energy_kwh: energyKwh,
          ended_at: new Date(),
        },
      });

      await this.chargingService.releaseChargingResources(tx, session);

      if (session.vehicles.ownership_type === 'PRIVATE' && session.user_id && energyKwh > 0) {
        await this.billingService.settleCharging(tx, {
          userId: session.user_id,
          sessionId: session.id,
          energyKwh,
          startedAt: session.started_at ?? new Date(),
        });
      }
    }, TX_OPTIONS);

    if (session.vehicles.current_hub_id) {
      this.eventsGateway.emitChargingCompleted({
        vehicle_id: session.vehicle_id.toString(),
        charger_id: session.charging_point_id?.toString() ?? '',
        hub_id: session.vehicles.current_hub_id.toString(),
        battery_pct: session.vehicles.battery_pct,
      });
    }
  }
  
  private async handleFaultySession(session: ChargingSessionWithVehicle) {
    await this.prisma.$transaction(async (tx) => {
      await tx.charging_sessions.update({
        where: { id: session.id },
        data: {
          status: 'INTERRUPTED',
          ended_at: new Date(),
        },
      });

      await this.chargingService.releaseChargingResources(tx, session, { releaseCharger: false });

      await tx.charging_sessions.create({
        data: {
          vehicle_id: session.vehicle_id,
          user_id: session.user_id,
          priority_score: Number(session.priority_score) + CHARGING_CONSTANTS.FAULT_RECOVERY_PRIORITY_BONUS,
          status: 'QUEUED',
          requested_at: new Date(),
          start_battery_pct: session.vehicles.battery_pct,
          target_battery_pct: session.target_battery_pct,
        },
      });
    }, TX_OPTIONS);
    this.logger.warn(
      `Trụ #${session.charging_point_id} bị FAULT -> Đã tái điều phối xe #${session.vehicle_id} (+${CHARGING_CONSTANTS.FAULT_RECOVERY_PRIORITY_BONUS} điểm ưu tiên).`,
    );
  }
}