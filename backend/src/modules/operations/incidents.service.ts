import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { incident_severity, incident_status, incident_target_type, Prisma } from '@prisma/client';
import { TX_OPTIONS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { HubsService } from '../hub-fleet/hubs.service';
import { SlotsService } from '../hub-fleet/slots.service';
import { VehiclesService } from '../hub-fleet/vehicles.service';
import { CreateIncidentDto, IncidentSeverityDto } from './dto/create-incident.dto';
import { UpdateIncidentStatusDto } from './dto/update-incident-status.dto';

@Injectable()
export class IncidentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vehiclesService: VehiclesService,
    private readonly slotsService: SlotsService,
    private readonly hubsService: HubsService,
  ) {}

  private async isolateTargetDevice(
    tx: Prisma.TransactionClient,
    targetType: incident_target_type,
    targetId: bigint,
  ) {
    if (targetType === 'VEHICLE') {
      await this.vehiclesService.transitionStatus(tx, targetId, 'MAINTENANCE');
      return;
    }

    if (targetType === 'CHARGING_POINT') {
      await tx.charging_points.update({
        where: { id: targetId },
        data: { status: 'FAULT', version: { increment: 1 } },
      });
      return;
    }

    if (targetType === 'PARKING_SLOT') {
      const slot = await tx.parking_slots.findUnique({ where: { id: targetId } });
      if (slot && slot.status !== 'MAINTENANCE') {
        await this.slotsService.transitionSlotStatus(tx, slot.id, 'MAINTENANCE', slot.version);
      }
    }
  }

  private async restoreTargetDevice(
    tx: Prisma.TransactionClient,
    targetType: incident_target_type,
    targetId: bigint,
  ) {
    if (targetType === 'VEHICLE') {
      const v = await tx.vehicles.findUnique({ where: { id: targetId } });
      if (v && v.status === 'MAINTENANCE') {
        await this.vehiclesService.transitionStatus(tx, v.id, 'AVAILABLE', v.version);
      }
      return;
    }

    if (targetType === 'CHARGING_POINT') {
      const cp = await tx.charging_points.findUnique({ where: { id: targetId } });
      if (cp && (cp.status === 'FAULT' || cp.status === 'MAINTENANCE')) {
        await tx.charging_points.update({
          where: { id: cp.id },
          data: { status: 'AVAILABLE', version: { increment: 1 } },
        });
      }
      return;
    }

    if (targetType === 'PARKING_SLOT') {
      const slot = await tx.parking_slots.findUnique({ where: { id: targetId } });
      if (slot && slot.status === 'MAINTENANCE') {
        await this.slotsService.transitionSlotStatus(tx, slot.id, 'AVAILABLE', slot.version);
      }
    }
  }

  async create(userId: bigint, dto: CreateIncidentDto) {
    const hubId = BigInt(dto.hub_id);
    const targetId = BigInt(dto.target_id);
    const severity = dto.severity ?? IncidentSeverityDto.MEDIUM;

    // Chống báo cáo trùng khi thiết bị đã có sự cố đang mở
    const existingOpen = await this.prisma.incidents.findFirst({
      where: {
        target_type: dto.target_type,
        target_id: targetId,
        status: { in: ['OPEN', 'IN_PROGRESS'] },
      },
    });
    if (existingOpen) {
      throw new BadRequestException(`Thiết bị này đã có sự cố #${existingOpen.id} đang được xử lý.`);
    }

    const incident = await this.prisma.$transaction(async (tx) => {
      const created = await tx.incidents.create({
        data: {
          reported_by: userId,
          hub_id: hubId,
          target_type: dto.target_type,
          target_id: targetId,
          severity,
          description: dto.description,
          status: 'OPEN',
        },
      });

      if (severity === IncidentSeverityDto.HIGH) {
        await this.isolateTargetDevice(tx, dto.target_type, targetId);
      }

      return created;
    }, TX_OPTIONS);

    await this.hubsService.broadcastHubState(hubId);
    return incident;
  }

  async findAll(filters: { hubId?: bigint; status?: incident_status; severity?: incident_severity }) {
    return this.prisma.incidents.findMany({
      where: {
        ...(filters.hubId && { hub_id: filters.hubId }),
        ...(filters.status && { status: filters.status }),
        ...(filters.severity && { severity: filters.severity }),
      },
      include: { hubs: true, users: { select: { id: true, full_name: true, phone: true, role: true } } },
      orderBy: { created_at: 'desc' },
    });
  }

  async findMine(userId: bigint) {
    return this.prisma.incidents.findMany({
      where: { reported_by: userId },
      include: { hubs: true },
      orderBy: { created_at: 'desc' },
    });
  }

  async updateStatus(incidentId: bigint, dto: UpdateIncidentStatusDto) {
    const incident = await this.prisma.incidents.findUnique({ where: { id: incidentId } });
    if (!incident) throw new NotFoundException('Không tìm thấy sự cố.');

    const shouldRestore = dto.status === 'RESOLVED' && (dto.restore_target ?? true);

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.incidents.update({
        where: { id: incidentId },
        data: {
          status: dto.status,
          ...(dto.status === 'RESOLVED' && { resolved_at: new Date() }),
        },
      });

      if (shouldRestore) {
        await this.restoreTargetDevice(tx, incident.target_type, incident.target_id);
      }

      return next;
    }, TX_OPTIONS);

    await this.hubsService.broadcastHubState(incident.hub_id);
    return updated;
  }
}