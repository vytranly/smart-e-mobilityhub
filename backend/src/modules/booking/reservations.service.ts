import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../common/prisma/prisma.service';
import { HubsService } from '../hub-fleet/hubs.service';
import { SlotsService } from '../hub-fleet/slots.service';
import { VehiclesService } from '../hub-fleet/vehicles.service';
import { CreateReservationDto, ReservationTypeEnum } from './dto/create-reservation.dto';

const RESERVATION_HOLD_MINUTES = 15;

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vehiclesService: VehiclesService,
    private readonly slotsService: SlotsService,
    private readonly hubsService: HubsService,
  ) {}

  async create(userId: bigint, dto: CreateReservationDto) {
    const hubId = BigInt(dto.hub_id);

    const existingActive = await this.prisma.reservations.findFirst({
      where: {
        user_id: userId,
        reservation_type: dto.reservation_type,
        status: 'CONFIRMED',
      },
    });
    if (existingActive) {
      throw new BadRequestException('Bạn đang có một đơn đặt chỗ hoạt động. Vui lòng hoàn tất hoặc hủy trước.');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + RESERVATION_HOLD_MINUTES * 60 * 1000);

    const reservation = await this.prisma.$transaction(async (tx) => {
      if (dto.reservation_type === ReservationTypeEnum.RENTAL) {
        if (!dto.vehicle_id) throw new BadRequestException('Thiếu vehicle_id.');
        const vehicleId = BigInt(dto.vehicle_id);

        const vehicle = await tx.vehicles.findUnique({ where: { id: vehicleId } });
        if (!vehicle || vehicle.ownership_type !== 'SHARED') {
          throw new NotFoundException('Không tìm thấy xe dùng chung.');
        }
        if (vehicle.battery_pct < 15) {
          throw new BadRequestException('Xe có mức pin dưới 15%, không thể đặt.');
        }

        await this.vehiclesService.transitionStatus(tx, vehicleId, 'RESERVED', dto.expected_version);

        return tx.reservations.create({
          data: {
            user_id: userId,
            hub_id: hubId,
            vehicle_id: vehicleId,
            reservation_type: 'RENTAL',
            status: 'CONFIRMED',
            start_time: now,
            expires_at: expiresAt,
          },
        });
      } else {
        if (!dto.parking_slot_id) throw new BadRequestException('Thiếu parking_slot_id.');
        const slotId = BigInt(dto.parking_slot_id);

        const slot = await tx.parking_slots.findUnique({ where: { id: slotId } });
        if (!slot || slot.hub_id !== hubId) {
          throw new BadRequestException('Chỗ đỗ không tồn tại hoặc không thuộc Hub đã chọn.');
        }

        await this.slotsService.transitionSlotStatus(tx, slotId, 'RESERVED', dto.expected_version);

        return tx.reservations.create({
          data: {
            user_id: userId,
            hub_id: hubId,
            parking_slot_id: slotId,
            reservation_type: 'PRIVATE_PARKING',
            status: 'CONFIRMED',
            start_time: now,
            expires_at: expiresAt,
          },
        });
      }
    });

    await this.hubsService.broadcastHubState(hubId);
    return reservation;
  }

  async findMyReservations(userId: bigint) {
    return this.prisma.reservations.findMany({
      where: { user_id: userId },
      include: { hubs: true, vehicles: true, parking_slots: true },
      orderBy: { created_at: 'desc' },
    });
  }

  async cancel(userId: bigint, reservationId: bigint) {
    const reservation = await this.prisma.reservations.findUnique({
      where: { id: reservationId },
    });
    if (!reservation || reservation.user_id !== userId) {
      throw new NotFoundException('Không tìm thấy đơn đặt chỗ.');
    }
    if (reservation.status !== 'CONFIRMED') {
      throw new BadRequestException('Chỉ có thể hủy đơn đặt chỗ đang CONFIRMED.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const cancelled = await tx.reservations.update({
        where: { id: reservationId },
        data: { status: 'CANCELLED' },
      });

      if (reservation.vehicle_id) {
        const v = await tx.vehicles.findUnique({ where: { id: reservation.vehicle_id } });
        if (v && v.status === 'RESERVED') {
          await this.vehiclesService.transitionStatus(tx, v.id, 'AVAILABLE', v.version);
        }
      }

      if (reservation.parking_slot_id) {
        const s = await tx.parking_slots.findUnique({ where: { id: reservation.parking_slot_id } });
        if (s && s.status === 'RESERVED') {
          await this.slotsService.transitionSlotStatus(tx, s.id, 'AVAILABLE', s.version);
        }
      }

      return cancelled;
    });

    await this.hubsService.broadcastHubState(reservation.hub_id);
    return updated;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredReservations() {
    const expiredList = await this.prisma.reservations.findMany({
      where: {
        status: 'CONFIRMED',
        expires_at: { lt: new Date() },
      },
    });

    if (expiredList.length === 0) return;

    const affectedHubIds = new Set<bigint>();

    for (const res of expiredList) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const updated = await tx.reservations.updateMany({
            where: { id: res.id, status: 'CONFIRMED' },
            data: { status: 'EXPIRED' },
          });
          if (updated.count === 0) return;

          if (res.vehicle_id) {
            const v = await tx.vehicles.findUnique({ where: { id: res.vehicle_id } });
            if (v && v.status === 'RESERVED') {
              await this.vehiclesService.transitionStatus(tx, v.id, 'AVAILABLE', v.version);
            }
          }

          if (res.parking_slot_id) {
            const s = await tx.parking_slots.findUnique({ where: { id: res.parking_slot_id } });
            if (s && s.status === 'RESERVED') {
              await this.slotsService.transitionSlotStatus(tx, s.id, 'AVAILABLE', s.version);
            }
          }
        });
        affectedHubIds.add(res.hub_id);
      } catch (err) {
        this.logger.warn(`Bỏ qua giải phóng reservation #${res.id}: ${(err as Error).message}`);
      }
    }

    for (const hubId of affectedHubIds) {
      await this.hubsService.broadcastHubState(hubId);
    }
    this.logger.log(`Đã tự động hủy ${expiredList.length} đơn đặt chỗ quá hạn.`);
  }

  /** Sinh viên xác nhận đã đưa xe cá nhân vào chỗ đỗ (RESERVED -> OCCUPIED) */
  async checkInPrivateParking(userId: bigint, reservationId: bigint) {
    const reservation = await this.prisma.reservations.findUnique({
      where: { id: reservationId },
    });
    if (!reservation || reservation.user_id !== userId) {
      throw new NotFoundException('Không tìm thấy đơn đặt chỗ.');
    }
    if (reservation.reservation_type !== 'PRIVATE_PARKING' || !reservation.parking_slot_id) {
      throw new BadRequestException('Chỉ áp dụng check-in cho đơn đặt chỗ đỗ xe cá nhân.');
    }
    if (reservation.status !== 'CONFIRMED') {
      throw new BadRequestException(`Đơn đang ở trạng thái ${reservation.status}, không thể check-in.`);
    }
    if (reservation.expires_at < new Date()) {
      throw new BadRequestException('Đơn đặt chỗ đã quá thời gian giữ chỗ.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const slot = await tx.parking_slots.findUnique({
        where: { id: reservation.parking_slot_id! },
      });
      if (!slot) throw new NotFoundException('Không tìm thấy chỗ đỗ.');

      await this.slotsService.transitionSlotStatus(tx, slot.id, 'OCCUPIED', slot.version);

      return tx.reservations.update({
        where: { id: reservationId },
        data: { status: 'CHECKED_IN' },
      });
    });

    await this.hubsService.broadcastHubState(reservation.hub_id);
    return updated;
  }

  /** Sinh viên xác nhận rời bãi đỗ xe cá nhân (OCCUPIED -> AVAILABLE) */
  async checkOutPrivateParking(userId: bigint, reservationId: bigint) {
    const reservation = await this.prisma.reservations.findUnique({
      where: { id: reservationId },
    });
    if (!reservation || reservation.user_id !== userId) {
      throw new NotFoundException('Không tìm thấy đơn đặt chỗ.');
    }
    if (reservation.reservation_type !== 'PRIVATE_PARKING' || !reservation.parking_slot_id) {
      throw new BadRequestException('Chỉ áp dụng check-out cho đơn đặt chỗ đỗ xe cá nhân.');
    }
    if (reservation.status !== 'CHECKED_IN') {
      throw new BadRequestException('Chỉ có thể check-out khi đơn đang ở trạng thái CHECKED_IN.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const slot = await tx.parking_slots.findUnique({
        where: { id: reservation.parking_slot_id! },
      });
      if (slot && slot.status === 'OCCUPIED') {
        await this.slotsService.transitionSlotStatus(tx, slot.id, 'AVAILABLE', slot.version);
      }

      // Kết thúc hiệu lực giữ chỗ (dùng EXPIRED để không cần migrate thêm enum DB)
      return tx.reservations.update({
        where: { id: reservationId },
        data: { status: 'EXPIRED', expires_at: new Date() },
      });
    });

    await this.hubsService.broadcastHubState(reservation.hub_id);
    return updated;
  }
}
