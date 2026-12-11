import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, vehicle_status } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StateMachineService } from './state-machine.service';
import { HubsService } from './hubs.service';
import { CreateSharedVehicleDto } from './dto/create-shared-vehicle.dto';
import { QueryVehiclesDto } from './dto/query-vehicles.dto';

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fsm: StateMachineService,
    private readonly hubsService: HubsService,
  ) {}

  async findAll(query: QueryVehiclesDto) {
    return this.prisma.vehicles.findMany({
      where: {
        ownership_type: 'SHARED',
        ...(query.hub_id && { current_hub_id: BigInt(query.hub_id) }),
        ...(query.status && { status: query.status as vehicle_status }),
        ...(query.vehicle_type && { vehicle_type: query.vehicle_type }),
        ...(query.min_battery_pct !== undefined && { battery_pct: { gte: query.min_battery_pct } }),
      },
      orderBy: { battery_pct: 'desc' },
    });
  }

  async findOne(vehicleId: bigint) {
    const vehicle = await this.prisma.vehicles.findUnique({
      where: { id: vehicleId },
      include: { hubs: true, parking_slots: true },
    });
    if (!vehicle) throw new NotFoundException('Không tìm thấy phương tiện.');
    return vehicle;
  }

  async createShared(dto: CreateSharedVehicleDto) {
    const existing = await this.prisma.vehicles.findUnique({ where: { code: dto.code } });
    if (existing) throw new ConflictException('Mã xe đã tồn tại.');

    const hubId = dto.current_hub_id ? BigInt(dto.current_hub_id) : null;
    const slotId = dto.current_slot_id ? BigInt(dto.current_slot_id) : null;

    if (slotId && !hubId) {
      throw new BadRequestException('Phải cung cấp current_hub_id khi gán current_slot_id.');
    }

    const vehicle = await this.prisma.vehicles.create({
      data: {
        code: dto.code,
        vehicle_type: dto.vehicle_type,
        ownership_type: 'SHARED',
        owner_id: null,
        current_hub_id: hubId,
        current_slot_id: slotId,
        battery_pct: dto.battery_pct ?? 100,
        status: 'AVAILABLE',
      },
    });

    if (hubId) await this.hubsService.broadcastHubState(hubId);
    return vehicle;
  }

  async transitionStatus(
    tx: Prisma.TransactionClient | undefined,
    vehicleId: bigint,
    targetStatus: string,
    expectedVersion?: number,
    extraData?: Prisma.vehiclesUpdateManyMutationInput,
  ) {
    const db = tx || this.prisma;
    const vehicle = await db.vehicles.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new NotFoundException('Không tìm thấy phương tiện.');

    this.fsm.assertTransition('VEHICLE', vehicle.status, targetStatus);

    const isForceMaintenance = expectedVersion === undefined && targetStatus === 'MAINTENANCE';
    if (expectedVersion === undefined && !isForceMaintenance) {
      throw new BadRequestException('Thiếu expected_version để thực hiện Optimistic Locking.');
    }

    const updated = await db.vehicles.updateMany({
      where: {
        id: vehicleId,
        status: vehicle.status,
        ...(expectedVersion !== undefined && { version: expectedVersion }),
      },
      data: {
        ...extraData,
        status: targetStatus as vehicle_status,
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      throw new ConflictException('Phương tiện đã bị thay đổi bởi giao dịch khác, vui lòng thử lại.');
    }

    const fresh = await db.vehicles.findUnique({ where: { id: vehicleId } });
    if (!tx && fresh?.current_hub_id) {
      await this.hubsService.broadcastHubState(fresh.current_hub_id);
    }
    return fresh;
  }
}