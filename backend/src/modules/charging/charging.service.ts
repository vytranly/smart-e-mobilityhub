import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CHARGING_CONSTANTS, TX_OPTIONS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { EventsGateway } from '../../common/websocket/events.gateway';
import { HubsService } from '../hub-fleet/hubs.service';
import { VehiclesService } from '../hub-fleet/vehicles.service';
import { CreateChargingRequestDto } from './dto/create-charging-request.dto';
import { PriorityEngineService } from './priority-engine.service';

export type ChargingSessionWithVehicle = Prisma.charging_sessionsGetPayload<{
  include: { vehicles: true };
}>;

@Injectable()
export class ChargingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly priorityEngine: PriorityEngineService,
    private readonly vehiclesService: VehiclesService,
    private readonly hubsService: HubsService,
    private readonly billingService: BillingService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  calculateEnergyKwh(startBatteryPct: number, currentBatteryPct: number): number {
    const chargedPct = Math.max(0, currentBatteryPct - startBatteryPct);
    return Number((chargedPct * CHARGING_CONSTANTS.KWH_PER_BATTERY_PCT).toFixed(3));
  }

  /** Hàm dùng chung: giải phóng trụ sạc, chỗ đỗ liên kết và trả xe từ CHARGING về AVAILABLE */
  async releaseChargingResources(
    tx: Prisma.TransactionClient,
    session: ChargingSessionWithVehicle,
    options: { releaseCharger?: boolean } = {},
  ) {
    const { releaseCharger = true } = options;

    if (session.charging_point_id) {
      const point = await tx.charging_points.findUnique({
        where: { id: session.charging_point_id },
        select: { id: true, parking_slot_id: true },
      });

      if (releaseCharger && point) {
        await tx.charging_points.update({
          where: { id: point.id },
          data: { status: 'AVAILABLE', version: { increment: 1 } },
        });
      }

      if (point?.parking_slot_id) {
        await tx.parking_slots.updateMany({
          where: { id: point.parking_slot_id, status: 'OCCUPIED' },
          data: { status: 'AVAILABLE', version: { increment: 1 } },
        });
      }
    }

    if (session.vehicles.status === 'CHARGING') {
      await this.vehiclesService.transitionStatus(tx, session.vehicle_id, 'AVAILABLE', session.vehicles.version);
    }
    if (session.vehicles.current_slot_id !== null || session.charging_point_id !== null) {
      await tx.vehicles.update({
        where: { id: session.vehicle_id },
        data: { current_slot_id: null },
      });
    }
  }

  async createRequest(userId: bigint | null, dto: CreateChargingRequestDto, role?: string) {
    const hubId = BigInt(dto.hub_id);
    const vehicleId = BigInt(dto.vehicle_id);

    const [hub, vehicle] = await Promise.all([
      this.prisma.hubs.findUnique({ where: { id: hubId } }),
      this.prisma.vehicles.findUnique({ where: { id: vehicleId } }),
    ]);

    if (!hub || hub.status !== 'ACTIVE') {
      throw new BadRequestException('Hub không tồn tại hoặc đang ngừng hoạt động.');
    }
    if (!vehicle) throw new NotFoundException('Không tìm thấy phương tiện.');

    // Kiểm tra quyền sở hữu / quyền vận hành (chống IDOR)
    const isOperatorOrSystem = userId === null || role === 'OPERATOR';
    if (!isOperatorOrSystem) {
      if (vehicle.ownership_type === 'SHARED') {
        throw new ForbiddenException('Chỉ vận hành viên mới có quyền đưa xe dùng chung vào hàng đợi sạc.');
      }
      if (vehicle.owner_id !== userId) {
        throw new ForbiddenException('Bạn không có quyền đăng ký sạc cho phương tiện của người khác.');
      }
    }

    // Kiểm tra trạng thái xe hợp lệ
    if (vehicle.status !== 'AVAILABLE') {
      throw new BadRequestException(`Xe đang ở trạng thái ${vehicle.status}, không thể đăng ký sạc.`);
    }

    const existing = await this.prisma.charging_sessions.findFirst({
      where: { vehicle_id: vehicleId, status: { in: ['QUEUED', 'CHARGING'] } },
    });
    if (existing) {
      throw new BadRequestException('Phương tiện này đang nằm trong hàng đợi hoặc đang sạc.');
    }

    // Cập nhật vị trí Hub hiện tại cho xe cá nhân để Queue & Dispatcher nhận diện được
    if (vehicle.ownership_type === 'PRIVATE' && vehicle.current_hub_id !== hubId) {
      await this.prisma.vehicles.update({
        where: { id: vehicleId },
        data: { current_hub_id: hubId },
      });
    }

    // Peak Shaving: nếu hàng đợi tại Hub > ngưỡng, hạ mục tiêu xe SHARED
    const queuedCount = await this.prisma.charging_sessions.count({
      where: { status: 'QUEUED', vehicles: { current_hub_id: hubId } },
    });
    const defaultTarget =
      vehicle.ownership_type === 'SHARED' && queuedCount > CHARGING_CONSTANTS.PEAK_QUEUE_THRESHOLD
        ? CHARGING_CONSTANTS.PEAK_SHARED_TARGET_PCT
        : CHARGING_CONSTANTS.DEFAULT_SHARED_TARGET_PCT;
    const targetBatteryPct = dto.target_battery_pct ?? defaultTarget;

    if (vehicle.battery_pct >= targetBatteryPct) {
      throw new BadRequestException(`Pin hiện tại (${vehicle.battery_pct}%) đã đạt ngưỡng mục tiêu (${targetBatteryPct}%).`);
    }

    const now = new Date();
    const score = await this.priorityEngine.calculateScore({
      hubId,
      vehicleId,
      batteryPct: vehicle.battery_pct,
      ownershipType: vehicle.ownership_type,
      isVip: dto.is_vip ?? false,
      requestedAt: now,
    });

    const estimatedEnergyKwh = this.calculateEnergyKwh(vehicle.battery_pct, targetBatteryPct);

    // Thanh toán trước nguyên tử đối với xe cá nhân (PRIVATE) trước khi vào hàng đợi sạc
    const { session, payment } = await this.prisma.$transaction(async (tx) => {
      const created = await tx.charging_sessions.create({
        data: {
          vehicle_id: vehicleId,
          user_id: userId,
          priority_score: score,
          status: 'QUEUED',
          requested_at: now,
          start_battery_pct: vehicle.battery_pct,
          target_battery_pct: targetBatteryPct,
          bonus_priority: 0,
          is_vip: dto.is_vip ?? false,
        },
      });

      let paymentResult: Awaited<ReturnType<BillingService['prepayCharging']>> | null = null;
      if (vehicle.ownership_type === 'PRIVATE' && userId && estimatedEnergyKwh > 0) {
        paymentResult = await this.billingService.prepayCharging(tx, {
          userId,
          sessionId: created.id,
          estimatedEnergyKwh,
          requestedAt: now,
        });
      }

      return { session: created, payment: paymentResult };
    }, TX_OPTIONS);

    const queue = await this.getHubQueue(hubId);
    const position = queue.findIndex((q) => q.id === session.id) + 1;

    await this.hubsService.broadcastHubState(hubId);
    this.eventsGateway.emitChargingQueueUpdated(hubId.toString(), queue.length);

    return {
      ...session,
      queue_position: position,
      estimated_wait_min: Math.max(0, (position - 1) * CHARGING_CONSTANTS.ESTIMATED_WAIT_MIN_PER_SLOT),
      payment,
    };
  }

  async enqueueSharedVehicle(hubId: bigint, vehicleId: bigint) {
    const existing = await this.prisma.charging_sessions.findFirst({
      where: { vehicle_id: vehicleId, status: { in: ['QUEUED', 'CHARGING'] } },
    });
    if (existing) return existing;

    return this.createRequest(null, {
      hub_id: hubId.toString(),
      vehicle_id: vehicleId.toString(),
    });
  }

  async getHubQueue(hubId: bigint) {
    return this.prisma.charging_sessions.findMany({
      where: {
        status: { in: ['QUEUED', 'CHARGING'] },
        vehicles: { current_hub_id: hubId },
      },
      include: { vehicles: true, charging_points: true },
      orderBy: [{ status: 'asc' }, { priority_score: 'desc' }, { requested_at: 'asc' }],
    });
  }

  async getMySessions(userId: bigint) {
    return this.prisma.charging_sessions.findMany({
      where: { user_id: userId },
      include: { vehicles: true, charging_points: true },
      orderBy: { requested_at: 'desc' },
    });
  }

  async cancelOrStop(userId: bigint, role: string, sessionId: bigint) {
    const session = await this.prisma.charging_sessions.findUnique({
      where: { id: sessionId },
      include: { vehicles: true, charging_points: true },
    });
    if (!session) throw new NotFoundException('Không tìm thấy phiên sạc.');
    if (role !== 'OPERATOR' && session.user_id !== userId) {
      throw new ForbiddenException('Bạn không có quyền hủy phiên sạc này.');
    }
    if (!['QUEUED', 'CHARGING'].includes(session.status)) {
      throw new BadRequestException('Phiên sạc đã kết thúc hoặc đã bị hủy.');
    }

    const { closed, refundAmount } = await this.prisma.$transaction(async (tx) => {
      const nextStatus = session.status === 'QUEUED' ? 'INTERRUPTED' : 'COMPLETED';
      const energyKwh =
        session.status === 'QUEUED'
          ? 0
          : this.calculateEnergyKwh(session.start_battery_pct, session.vehicles.battery_pct);

      const updatedSession = await tx.charging_sessions.update({
        where: { id: sessionId },
        data: {
          status: nextStatus,
          energy_kwh: energyKwh,
          ended_at: new Date(),
        },
      });

      if (session.status === 'CHARGING') {
        await this.releaseChargingResources(tx, session);
      }

      // Hoàn tiền 100% nếu hủy khi QUEUED, hoặc hoàn phần pin chưa sạc nếu dừng sớm khi CHARGING
      let refund = 0;
      if (session.vehicles.ownership_type === 'PRIVATE' && session.user_id) {
        const refundRes = await this.billingService.refundCharging(tx, {
          userId: session.user_id,
          sessionId: session.id,
          startBatteryPct: session.start_battery_pct,
          currentBatteryPct:
            session.status === 'QUEUED' ? session.start_battery_pct : session.vehicles.battery_pct,
          targetBatteryPct: session.target_battery_pct,
        });
        refund = refundRes.refund_amount;
      }

      return { closed: updatedSession, refundAmount: refund };
    }, TX_OPTIONS);

    if (session.vehicles.current_hub_id) {
      await this.hubsService.broadcastHubState(session.vehicles.current_hub_id);
    }
    return {
      ...closed,
      refund_amount: refundAmount,
    };
  }
}