import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EventsGateway } from '../../common/websocket/events.gateway';
import { CreateHubDto } from './dto/create-hub.dto';
import { UpdateHubDto } from './dto/update-hub.dto';

@Injectable()
export class HubsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async computeHubSummary(hubId: bigint) {
    const hub = await this.prisma.hubs.findUnique({ where: { id: hubId } });
    if (!hub) throw new NotFoundException('Không tìm thấy Hub.');

    const [slotGroups, availableVehicles, availableChargers] = await Promise.all([
      this.prisma.parking_slots.groupBy({
        by: ['status'],
        where: { hub_id: hubId },
        _count: { _all: true },
      }),
      this.prisma.vehicles.count({
        where: { current_hub_id: hubId, ownership_type: 'SHARED', status: 'AVAILABLE' },
      }),
      this.prisma.charging_points.count({
        where: { hub_id: hubId, status: 'AVAILABLE' },
      }),
    ]);

    let totalSlots = 0;
    let availableSlots = 0;
    let usedSlots = 0;

    for (const g of slotGroups) {
      totalSlots += g._count._all;
      if (g.status === 'AVAILABLE') availableSlots += g._count._all;
      if (g.status === 'OCCUPIED' || g.status === 'RESERVED') usedSlots += g._count._all;
    }

    const occupancy_pct = totalSlots > 0 ? Number(((usedSlots / totalSlots) * 100).toFixed(2)) : 0;
    const is_overloaded = occupancy_pct >= hub.warning_threshold_pct;

    return {
      ...hub,
      stats: {
        total_slots: totalSlots,
        available_slots: availableSlots,
        available_vehicles: availableVehicles,
        available_chargers: availableChargers,
        occupancy_pct,
        is_overloaded,
      },
    };
  }

  async findAll() {
    const hubs = await this.prisma.hubs.findMany({ orderBy: { id: 'asc' } });
    return Promise.all(hubs.map((h) => this.computeHubSummary(h.id)));
  }

  async findOne(hubId: bigint) {
    const summary = await this.computeHubSummary(hubId);
    const [parking_slots, vehicles] = await Promise.all([
      this.prisma.parking_slots.findMany({
        where: { hub_id: hubId },
        include: { charging_points: true },
        orderBy: { slot_code: 'asc' },
      }),
      this.prisma.vehicles.findMany({
        where: { current_hub_id: hubId },
        orderBy: { battery_pct: 'desc' },
      }),
    ]);

    return {
      ...summary,
      parking_slots,
      vehicles,
    };
  }

  async create(dto: CreateHubDto) {
    return this.prisma.hubs.create({
      data: {
        name: dto.name,
        hub_type: dto.hub_type,
        latitude: dto.latitude,
        longitude: dto.longitude,
        max_parking_capacity: dto.max_parking_capacity,
        warning_threshold_pct: dto.warning_threshold_pct ?? 85,
      },
    });
  }

  async update(hubId: bigint, dto: UpdateHubDto) {
    const hub = await this.prisma.hubs.findUnique({ where: { id: hubId } });
    if (!hub) throw new NotFoundException('Không tìm thấy Hub.');

    const updated = await this.prisma.hubs.update({
      where: { id: hubId },
      data: dto,
    });

    await this.broadcastHubState(hubId);
    return updated;
  }

  async broadcastHubState(hubId: bigint) {
    const summary = await this.computeHubSummary(hubId);
    this.eventsGateway.emitHubUpdate(Number(hubId), summary.stats);

    if (summary.stats.is_overloaded) {
      this.eventsGateway.emitOperatorAlert({
        hubId: Number(hubId),
        type: 'HUB_OVERLOADED',
        message: `Hub "${summary.name}" đạt ${summary.stats.occupancy_pct}% sức chứa (ngưỡng ${summary.warning_threshold_pct}%).`,
      });
    }
  }
}