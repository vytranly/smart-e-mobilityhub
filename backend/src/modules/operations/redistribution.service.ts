import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { order_status } from '@prisma/client';
import { TX_OPTIONS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EventsGateway } from '../../common/websocket/events.gateway';
import { HubsService } from '../hub-fleet/hubs.service';
import { SlotsService } from '../hub-fleet/slots.service';
import { VehiclesService } from '../hub-fleet/vehicles.service';
import { CreateRedistributionDto } from './dto/create-redistribution.dto';

const ORDER_ITEMS_INCLUDE = {
  redistribution_items: { include: { vehicles: true } },
} as const;

@Injectable()
export class RedistributionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vehiclesService: VehiclesService,
    private readonly slotsService: SlotsService,
    private readonly hubsService: HubsService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  private async findOrderOrThrow(
    orderId: bigint,
    allowedStatuses: order_status[],
    invalidStatusMessage: string,
  ) {
    const order = await this.prisma.redistribution_orders.findUnique({
      where: { id: orderId },
      include: ORDER_ITEMS_INCLUDE,
    });
    if (!order) throw new NotFoundException('Không tìm thấy lệnh điều chuyển.');
    if (!allowedStatuses.includes(order.status)) {
      throw new BadRequestException(invalidStatusMessage);
    }
    return order;
  }

  async create(operatorId: bigint, dto: CreateRedistributionDto) {
    const fromHubId = BigInt(dto.from_hub_id);
    const toHubId = BigInt(dto.to_hub_id);
    if (fromHubId === toHubId) {
      throw new BadRequestException('Hub nguồn và Hub đích không được trùng nhau.');
    }

    const vehicleIds = Array.from(new Set(dto.vehicle_ids)).map((id) => BigInt(id));

    const [fromHub, toHub, vehicles] = await Promise.all([
      this.prisma.hubs.findUnique({ where: { id: fromHubId } }),
      this.prisma.hubs.findUnique({ where: { id: toHubId } }),
      this.prisma.vehicles.findMany({ where: { id: { in: vehicleIds } } }),
    ]);

    if (!fromHub || !toHub) throw new NotFoundException('Không tìm thấy Hub nguồn hoặc Hub đích.');
    if (vehicles.length !== vehicleIds.length) {
      throw new NotFoundException('Một số phương tiện không tồn tại.');
    }

    for (const v of vehicles) {
      if (v.ownership_type !== 'SHARED') {
        throw new BadRequestException(`Xe #${v.id} không phải xe dùng chung (SHARED).`);
      }
      if (v.current_hub_id !== fromHubId) {
        throw new BadRequestException(`Xe #${v.id} không nằm tại Hub nguồn #${fromHubId}.`);
      }
      if (v.status !== 'AVAILABLE') {
        throw new BadRequestException(`Xe #${v.id} đang ở trạng thái ${v.status}, không thể điều chuyển.`);
      }
    }

    return this.prisma.redistribution_orders.create({
      data: {
        operator_id: operatorId,
        from_hub_id: fromHubId,
        to_hub_id: toHubId,
        status: 'PENDING',
        redistribution_items: {
          create: vehicleIds.map((vid) => ({ vehicle_id: vid })),
        },
      },
      include: ORDER_ITEMS_INCLUDE,
    });
  }

  async findAll(status?: order_status) {
    return this.prisma.redistribution_orders.findMany({
      where: status ? { status } : undefined,
      include: {
        hubs_redistribution_orders_from_hub_idTohubs: true,
        hubs_redistribution_orders_to_hub_idTohubs: true,
        ...ORDER_ITEMS_INCLUDE,
      },
      orderBy: { created_at: 'desc' },
    });
  }

  async start(orderId: bigint) {
    const order = await this.findOrderOrThrow(
      orderId,
      ['PENDING'],
      'Chỉ có thể bắt đầu lệnh đang ở trạng thái PENDING.',
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const vehicles = await tx.vehicles.findMany({
        where: { id: { in: order.redistribution_items.map((i) => i.vehicle_id) } },
      });
      const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

      for (const item of order.redistribution_items) {
        const v = vehicleMap.get(item.vehicle_id);
        if (!v || v.status !== 'AVAILABLE') {
          throw new BadRequestException(`Xe #${item.vehicle_id} không còn ở trạng thái AVAILABLE.`);
        }

        // Khóa xe sang MAINTENANCE bằng Optimistic Locking
        await this.vehiclesService.transitionStatus(tx, v.id, 'MAINTENANCE', v.version);

        if (v.current_slot_id) {
          const slot = await tx.parking_slots.findUnique({ where: { id: v.current_slot_id } });
          if (slot && slot.status === 'OCCUPIED') {
            await this.slotsService.transitionSlotStatus(tx, slot.id, 'AVAILABLE', slot.version);
          }
          await tx.vehicles.update({ where: { id: v.id }, data: { current_slot_id: null } });
        }
      }

      return tx.redistribution_orders.update({
        where: { id: orderId },
        data: { status: 'IN_PROGRESS' },
        include: ORDER_ITEMS_INCLUDE,
      });
    }, TX_OPTIONS);

    await this.hubsService.broadcastHubState(order.from_hub_id);
    this.eventsGateway.emitRedistributionUpdated({
      order_id: updated.id.toString(),
      from_hub_id: order.from_hub_id.toString(),
      to_hub_id: order.to_hub_id.toString(),
      status: updated.status,
    });
    return updated;
  }

  async complete(orderId: bigint) {
    const order = await this.findOrderOrThrow(
      orderId,
      ['IN_PROGRESS'],
      'Chỉ có thể hoàn tất lệnh đang ở trạng thái IN_PROGRESS.',
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const vehicles = await tx.vehicles.findMany({
        where: { id: { in: order.redistribution_items.map((i) => i.vehicle_id) } },
      });

      for (const v of vehicles) {
        if (v.status === 'MAINTENANCE') {
          await this.vehiclesService.transitionStatus(tx, v.id, 'AVAILABLE', v.version);
        }

        await tx.vehicles.update({
          where: { id: v.id },
          data: {
            current_hub_id: order.to_hub_id,
            current_slot_id: null,
          },
        });
      }

      return tx.redistribution_orders.update({
        where: { id: orderId },
        data: { status: 'COMPLETED', completed_at: new Date() },
        include: ORDER_ITEMS_INCLUDE,
      });
    }, TX_OPTIONS);

    await Promise.all([
      this.hubsService.broadcastHubState(order.from_hub_id),
      this.hubsService.broadcastHubState(order.to_hub_id),
    ]);
    this.eventsGateway.emitRedistributionUpdated({
      order_id: updated.id.toString(),
      from_hub_id: order.from_hub_id.toString(),
      to_hub_id: order.to_hub_id.toString(),
      status: updated.status,
    });
    return updated;
  }

  async cancel(orderId: bigint) {
    const order = await this.findOrderOrThrow(
      orderId,
      ['PENDING', 'IN_PROGRESS'],
      'Lệnh đã hoàn tất hoặc đã bị hủy.',
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      if (order.status === 'IN_PROGRESS') {
        const vehicles = await tx.vehicles.findMany({
          where: { id: { in: order.redistribution_items.map((i) => i.vehicle_id) } },
        });
        for (const v of vehicles) {
          if (v.status === 'MAINTENANCE') {
            await this.vehiclesService.transitionStatus(tx, v.id, 'AVAILABLE', v.version);
          }
        }
      }

      return tx.redistribution_orders.update({
        where: { id: orderId },
        data: { status: 'CANCELLED' },
      });
    }, TX_OPTIONS);

    await this.hubsService.broadcastHubState(order.from_hub_id);
    this.eventsGateway.emitRedistributionUpdated({
      order_id: updated.id.toString(),
      from_hub_id: order.from_hub_id.toString(),
      to_hub_id: order.to_hub_id.toString(),
      status: updated.status,
    });
    return updated;
  }
}