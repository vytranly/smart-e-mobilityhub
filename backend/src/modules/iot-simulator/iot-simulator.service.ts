import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Prisma, vehicles } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EventsGateway } from '../../common/websocket/events.gateway';
import { HubsService } from '../hub-fleet/hubs.service';
import { SlotsService } from '../hub-fleet/slots.service';
import { VehiclesService } from '../hub-fleet/vehicles.service';
import { InjectBatteryDto } from './dto/inject-battery.dto';
import { InjectFaultDto } from './dto/inject-fault.dto';
import { UpdateSimulatorConfigDto } from './dto/update-simulator-config.dto';

const SIMULATOR_INTERVAL_NAME = 'iot_simulator_tick_loop';
const LOW_BATTERY_THRESHOLD = 15;
const RANDOM_FAULT_PROBABILITY = 0.005;
const DEFAULT_CHARGER_POWER_KW = 2.0;

export interface TelemetryUpdate {
  vehicle_id: string;
  hub_id: string | null;
  status: string;
  battery_pct: number;
}

type ChargingVehicleWithCharger = Prisma.vehiclesGetPayload<{
  include: {
    parking_slots: {
      include: { charging_points: true };
    };
  };
}>;

@Injectable()
export class IotSimulatorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IotSimulatorService.name);

  private isRunning = false;
  private tickIntervalMs = 5000;
  private speedMultiplier = 1;
  private randomFaultEnabled = false;
  private totalTicks = 0;
  private isTicking = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly eventsGateway: EventsGateway,
    private readonly vehiclesService: VehiclesService,
    private readonly slotsService: SlotsService,
    private readonly hubsService: HubsService,
  ) {}

  onModuleInit() {
    // Mặc định tắt khi khởi động để không làm nhiễu dữ liệu lúc dev; Operator bật qua API
    if (this.isRunning) {
      this.registerInterval();
    }
  }

  onModuleDestroy() {
    this.clearInterval();
  }

  getStatus() {
    return {
      is_running: this.isRunning,
      tick_interval_ms: this.tickIntervalMs,
      speed_multiplier: this.speedMultiplier,
      random_fault_enabled: this.randomFaultEnabled,
      total_ticks: this.totalTicks,
    };
  }

  updateConfig(dto: UpdateSimulatorConfigDto) {
    const intervalChanged =
      dto.tick_interval_ms !== undefined && dto.tick_interval_ms !== this.tickIntervalMs;

    if (dto.tick_interval_ms !== undefined) this.tickIntervalMs = dto.tick_interval_ms;
    if (dto.speed_multiplier !== undefined) this.speedMultiplier = dto.speed_multiplier;
    if (dto.random_fault_enabled !== undefined) this.randomFaultEnabled = dto.random_fault_enabled;
    if (dto.is_running !== undefined) this.isRunning = dto.is_running;

    if (!this.isRunning) {
      this.clearInterval();
    } else if (intervalChanged || !this.schedulerRegistry.doesExist('interval', SIMULATOR_INTERVAL_NAME)) {
      this.clearInterval();
      this.registerInterval();
    }

    this.logger.log(`Simulator config updated: ${JSON.stringify(this.getStatus())}`);
    return this.getStatus();
  }

  private registerInterval() {
    const interval = setInterval(() => {
      void this.runTick();
    }, this.tickIntervalMs);
    this.schedulerRegistry.addInterval(SIMULATOR_INTERVAL_NAME, interval);
  }

  private clearInterval() {
    if (this.schedulerRegistry.doesExist('interval', SIMULATOR_INTERVAL_NAME)) {
      this.schedulerRegistry.deleteInterval(SIMULATOR_INTERVAL_NAME);
    }
  }

  async runTick() {
    if (this.isTicking) return { skipped: true, reason: 'Previous tick still running' };
    this.isTicking = true;

    const updates: TelemetryUpdate[] = [];

    try {
      this.totalTicks += 1;

      await this.processInUseVehicles(updates);
      await this.processChargingVehicles(updates);
      await this.maybeInjectRandomFault();

      if (updates.length > 0) {
        this.eventsGateway.emitTelemetry({
          timestamp: new Date().toISOString(),
          tick: this.totalTicks,
          updates,
        });
      }

      return {
        tick: this.totalTicks,
        updated_count: updates.length,
        updates,
      };
    } finally {
      this.isTicking = false;
    }
  }

  /** 1. Xử lý xe đang di chuyển (IN_USE) -> Tụt pin */
  private async processInUseVehicles(updates: TelemetryUpdate[]) {
    const inUseVehicles = await this.prisma.vehicles.findMany({
      where: { status: 'IN_USE' },
    });

    for (const v of inUseVehicles) {
      await this.drainVehicleBattery(v, updates);
    }
  }

  private async drainVehicleBattery(v: vehicles, updates: TelemetryUpdate[]) {
    const baseDrain = v.vehicle_type === 'E_MOTO' ? 2 : 1;
    const drain = Math.round(baseDrain * this.speedMultiplier);
    const newBattery = Math.max(0, v.battery_pct - drain);

    if (newBattery === 0) {
      await this.handleBatteryDepleted(v, updates);
      return;
    }

    const res = await this.prisma.vehicles.updateMany({
      where: { id: v.id, status: 'IN_USE' },
      data: { battery_pct: newBattery },
    });
    if (res.count === 0) return;

    if (newBattery <= LOW_BATTERY_THRESHOLD && v.battery_pct > LOW_BATTERY_THRESHOLD) {
      this.eventsGateway.emitOperatorAlert({
        hubId: v.current_hub_id ? Number(v.current_hub_id) : 0,
        type: 'LOW_BATTERY',
        message: `Xe ${v.code} sắp hết pin (${newBattery}%).`,
      });
    }

    updates.push({
      vehicle_id: v.id.toString(),
      hub_id: v.current_hub_id?.toString() ?? null,
      status: 'IN_USE',
      battery_pct: newBattery,
    });
  }

  private async handleBatteryDepleted(v: vehicles, updates: TelemetryUpdate[]) {
    try {
      await this.vehiclesService.transitionStatus(undefined, v.id, 'MAINTENANCE', v.version, {
        battery_pct: 0,
      });
      this.eventsGateway.emitOperatorAlert({
        hubId: v.current_hub_id ? Number(v.current_hub_id) : 0,
        type: 'BATTERY_DEPLETED',
        message: `Xe ${v.code} đã cạn pin (0%) khi đang sử dụng và chuyển sang MAINTENANCE.`,
      });
      updates.push({
        vehicle_id: v.id.toString(),
        hub_id: v.current_hub_id?.toString() ?? null,
        status: 'MAINTENANCE',
        battery_pct: 0,
      });
    } catch (err) {
      if (!(err instanceof ConflictException)) throw err;
    }
  }

  /** 2. Xử lý xe đang sạc (CHARGING) -> Tăng pin & tự ngắt khi đầy 100% */
  private async processChargingVehicles(updates: TelemetryUpdate[]) {
    const chargingVehicles = await this.prisma.vehicles.findMany({
      where: { status: 'CHARGING' },
      include: {
        parking_slots: {
          include: { charging_points: true },
        },
      },
    });

    for (const v of chargingVehicles) {
      await this.chargeVehicleBattery(v, updates);
    }
  }

  private async chargeVehicleBattery(v: ChargingVehicleWithCharger, updates: TelemetryUpdate[]) {
    const charger = v.parking_slots?.charging_points;
    const powerKw = charger ? Number(charger.power_kw) : DEFAULT_CHARGER_POWER_KW;
    const factor = v.vehicle_type === 'E_MOTO' ? 0.8 : 1.5;
    const gain = Math.max(1, Math.round(powerKw * factor * this.speedMultiplier));
    const newBattery = Math.min(100, v.battery_pct + gain);

    if (newBattery < 100) {
      const res = await this.prisma.vehicles.updateMany({
        where: { id: v.id, status: 'CHARGING' },
        data: { battery_pct: newBattery },
      });
      if (res.count > 0) {
        updates.push({
          vehicle_id: v.id.toString(),
          hub_id: v.current_hub_id?.toString() ?? null,
          status: 'CHARGING',
          battery_pct: newBattery,
        });
      }
      return;
    }

    await this.completeVehicleCharging(v, updates);
  }

  private async completeVehicleCharging(v: ChargingVehicleWithCharger, updates: TelemetryUpdate[]) {
    const charger = v.parking_slots?.charging_points;

    try {
      await this.prisma.$transaction(async (tx) => {
        await this.vehiclesService.transitionStatus(tx, v.id, 'AVAILABLE', v.version, {
          battery_pct: 100,
        });
        if (charger && charger.status === 'CHARGING') {
          await this.slotsService.transitionChargerStatus(tx, charger.id, 'AVAILABLE', charger.version);
        }
      });

      if (v.current_hub_id) {
        await this.hubsService.broadcastHubState(v.current_hub_id);
        this.eventsGateway.emitChargingCompleted({
          vehicle_id: v.id.toString(),
          charger_id: charger ? charger.id.toString() : '',
          hub_id: v.current_hub_id.toString(),
          battery_pct: 100,
        });
      }

      updates.push({
        vehicle_id: v.id.toString(),
        hub_id: v.current_hub_id?.toString() ?? null,
        status: 'AVAILABLE',
        battery_pct: 100,
      });
    } catch (err) {
      if (!(err instanceof ConflictException)) throw err;
    }
  }

  /** 3. Chế độ sinh lỗi trụ sạc ngẫu nhiên (0.5% mỗi tick nếu bật) */
  private async maybeInjectRandomFault() {
    if (!this.randomFaultEnabled || Math.random() >= RANDOM_FAULT_PROBABILITY) return;

    const candidates = await this.prisma.charging_points.findMany({
      where: { status: { in: ['AVAILABLE', 'CHARGING'] } },
      take: 20,
    });
    if (candidates.length === 0) return;

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    await this.injectChargerFault({
      charger_id: picked.id.toString(),
      reason: 'RANDOM_IOT_FAULT',
    });
  }

  async injectBattery(dto: InjectBatteryDto) {
    const vehicleId = BigInt(dto.vehicle_id);
    const vehicle = await this.prisma.vehicles.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new NotFoundException('Không tìm thấy phương tiện.');

    const updated = await this.prisma.vehicles.update({
      where: { id: vehicleId },
      data: { battery_pct: dto.battery_pct },
    });

    if (dto.battery_pct <= LOW_BATTERY_THRESHOLD) {
      this.eventsGateway.emitOperatorAlert({
        hubId: vehicle.current_hub_id ? Number(vehicle.current_hub_id) : 0,
        type: dto.battery_pct === 0 ? 'BATTERY_DEPLETED' : 'LOW_BATTERY',
        message: `[Injected] Xe ${vehicle.code} đang ở mức pin ${dto.battery_pct}%.`,
      });
    }

    this.eventsGateway.emitTelemetry({
      timestamp: new Date().toISOString(),
      tick: this.totalTicks,
      updates: [
        {
          vehicle_id: updated.id.toString(),
          hub_id: updated.current_hub_id?.toString() ?? null,
          status: updated.status,
          battery_pct: updated.battery_pct,
        },
      ],
    });

    return updated;
  }

  async injectChargerFault(dto: InjectFaultDto) {
    const chargerId = BigInt(dto.charger_id);
    const charger = await this.prisma.charging_points.findUnique({
      where: { id: chargerId },
    });
    if (!charger) throw new NotFoundException('Không tìm thấy trụ sạc.');

    const reason = dto.reason || 'OVER_VOLTAGE';

    const updatedCharger = await this.prisma.$transaction(async (tx) => {
      const faulted = await this.slotsService.transitionChargerStatus(
        tx,
        chargerId,
        'FAULT',
        charger.version,
      );

      // Nếu có xe đang sạc tại slot của trụ này -> dừng sạc an toàn (CHARGING -> AVAILABLE)
      const chargingVehicle = await tx.vehicles.findFirst({
        where: {
          current_slot_id: charger.parking_slot_id,
          status: 'CHARGING',
        },
      });

      if (chargingVehicle) {
        await this.vehiclesService.transitionStatus(
          tx,
          chargingVehicle.id,
          'AVAILABLE',
          chargingVehicle.version,
        );
      }

      return faulted;
    });

    await this.hubsService.broadcastHubState(charger.hub_id);
    this.eventsGateway.emitOperatorAlert({
      hubId: Number(charger.hub_id),
      type: 'CHARGER_FAULT',
      message: `Trụ sạc #${charger.id} gặp sự cố (${reason}) và đã chuyển sang FAULT.`,
    });

    return {
      charger: updatedCharger,
      reason,
    };
  }
}