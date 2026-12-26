import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { charger_status, Prisma, slot_status } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StateMachineService } from './state-machine.service';
import { HubsService } from './hubs.service';
import { CreateSlotsBulkDto } from './dto/create-slots-bulk.dto';
import { CreateChargerDto } from './dto/create-charger.dto';

@Injectable()
export class SlotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fsm: StateMachineService,
    private readonly hubsService: HubsService,
  ) {}

  async createSlotsBulk(hubId: bigint, dto: CreateSlotsBulkDto) {
    const hub = await this.prisma.hubs.findUnique({ where: { id: hubId } });
    if (!hub) throw new NotFoundException('Không tìm thấy Hub.');
    if (dto.charger_slot_count > dto.count) {
      throw new BadRequestException('Số chỗ có trụ sạc không được lớn hơn tổng số chỗ đỗ.');
    }

    const existingCount = await this.prisma.parking_slots.count({ where: { hub_id: hubId } });
    if (existingCount + dto.count > hub.max_parking_capacity) {
      throw new BadRequestException(
        `Vượt quá sức chứa tối đa của Hub (${hub.max_parking_capacity} chỗ). Hiện có ${existingCount} chỗ.`,
      );
    }

    const data = Array.from({ length: dto.count }, (_, i) => ({
      hub_id: hubId,
      slot_code: `${dto.prefix}${String(i + 1).padStart(2, '0')}`,
      has_charger: i < dto.charger_slot_count,
    }));

    const result = await this.prisma.parking_slots.createMany({
      data,
      skipDuplicates: true,
    });

    await this.hubsService.broadcastHubState(hubId);
    return { created_count: result.count };
  }

  async createCharger(hubId: bigint, dto: CreateChargerDto) {
    const slotId = BigInt(dto.parking_slot_id);
    const slot = await this.prisma.parking_slots.findUnique({ where: { id: slotId } });

    if (!slot || slot.hub_id !== hubId) {
      throw new NotFoundException('Không tìm thấy chỗ đỗ thuộc Hub này.');
    }
    if (!slot.has_charger) {
      throw new BadRequestException('Chỗ đỗ này không được cấu hình có trụ sạc (has_charger = false).');
    }

    const existing = await this.prisma.charging_points.findUnique({ where: { parking_slot_id: slotId } });
    if (existing) {
      throw new ConflictException('Chỗ đỗ này đã được gắn trụ sạc.');
    }

    const charger = await this.prisma.charging_points.create({
      data: {
        hub_id: hubId,
        parking_slot_id: slotId,
        power_kw: dto.power_kw,
      },
    });

    await this.hubsService.broadcastHubState(hubId);
    return charger;
  }

  async transitionSlotStatus(
    tx: Prisma.TransactionClient | undefined,
    slotId: bigint,
    targetStatus: string,
    expectedVersion?: number,
  ) {
    const db = tx || this.prisma;
    const slot = await db.parking_slots.findUnique({
      where: { id: slotId },
      include: { charging_points: true },
    });
    if (!slot) throw new NotFoundException('Không tìm thấy chỗ đỗ.');

    if (targetStatus === 'AVAILABLE' && slot.charging_points?.status === 'CHARGING') {
      throw new BadRequestException('Không thể chuyển ô đỗ về Trống khi trụ sạc tại ô này đang sạc.');
    }

    this.fsm.assertTransition('PARKING_SLOT', slot.status, targetStatus);

    const isForceMaintenance = expectedVersion === undefined && targetStatus === 'MAINTENANCE';
    if (expectedVersion === undefined && !isForceMaintenance) {
      throw new BadRequestException('Thiếu expected_version để thực hiện Optimistic Locking.');
    }

    const updated = await db.parking_slots.updateMany({
      where: {
        id: slotId,
        status: slot.status,
        ...(expectedVersion !== undefined && { version: expectedVersion }),
      },
      data: {
        status: targetStatus as slot_status,
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      throw new ConflictException('Chỗ đỗ đã bị thay đổi bởi giao dịch khác, vui lòng thử lại.');
    }

    const fresh = await db.parking_slots.findUnique({ where: { id: slotId } });
    if (!tx) await this.hubsService.broadcastHubState(slot.hub_id);
    return fresh;
  }

  async transitionChargerStatus(
    tx: Prisma.TransactionClient | undefined,
    chargerId: bigint,
    targetStatus: string,
    expectedVersion?: number,
  ) {
    const db = tx || this.prisma;
    const charger = await db.charging_points.findUnique({ where: { id: chargerId } });
    if (!charger) throw new NotFoundException('Không tìm thấy trụ sạc.');

    this.fsm.assertTransition('CHARGING_POINT', charger.status, targetStatus);

    const isForceFaultOrMaint =
      expectedVersion === undefined &&
      (targetStatus === 'MAINTENANCE' || targetStatus === 'FAULT') &&
      charger.status !== 'CHARGING';

    if (expectedVersion === undefined && !isForceFaultOrMaint) {
      throw new BadRequestException('Thiếu expected_version để thực hiện Optimistic Locking.');
    }

    const updated = await db.charging_points.updateMany({
      where: {
        id: chargerId,
        status: charger.status,
        ...(expectedVersion !== undefined && { version: expectedVersion }),
      },
      data: {
        status: targetStatus as charger_status, 
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      throw new ConflictException('Trụ sạc đã bị thay đổi bởi giao dịch khác, vui lòng thử lại.');
    }

    // Đồng bộ trạng thái ô đỗ gắn với trụ sạc để tránh lệch (ô Trống nhưng trụ Đang sạc)
    if (targetStatus === 'CHARGING') {
      await db.parking_slots.updateMany({
        where: { id: charger.parking_slot_id, status: { in: ['AVAILABLE', 'RESERVED'] } },
        data: { status: 'OCCUPIED', version: { increment: 1 } },
      });
    } else if (charger.status === 'CHARGING' && targetStatus === 'AVAILABLE') {
      await db.parking_slots.updateMany({
        where: { id: charger.parking_slot_id, status: 'OCCUPIED' },
        data: { status: 'AVAILABLE', version: { increment: 1 } },
      });
    }

    const fresh = await db.charging_points.findUnique({ where: { id: chargerId } });
    if (!tx) await this.hubsService.broadcastHubState(charger.hub_id);
    return fresh;
  }
}