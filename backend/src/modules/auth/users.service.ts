import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUiConfigDto } from './dto/update-ui-config.dto';
import { CreatePrivateVehicleDto, UpdatePrivateVehicleDto } from './dto/private-vehicle.dto';
import { Prisma, users } from '@prisma/client';
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private sanitizeUser(user: users) {
    const { password_hash, ...safeUser } = user;
    return safeUser;
  }

  async getMe(userId: bigint) {
    const user = await this.prisma.users.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản.');
    return this.sanitizeUser(user);
  }

  async updateProfile(userId: bigint, dto: UpdateProfileDto) {
    const user = await this.prisma.users.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản.');

    const updateData: Prisma.usersUpdateInput = {};
    if (dto.full_name !== undefined) updateData.full_name = dto.full_name;
    if (dto.email !== undefined) updateData.email = dto.email;

    if (dto.new_password) {
      if (!dto.current_password) {
        throw new BadRequestException('Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu.');
      }
      const isMatch = await bcrypt.compare(dto.current_password, user.password_hash);
      if (!isMatch) {
        throw new BadRequestException('Mật khẩu hiện tại không chính xác.');
      }
      updateData.password_hash = await bcrypt.hash(dto.new_password, 10);
    }

    const updated = await this.prisma.users.update({
      where: { id: userId },
      data: updateData,
    });

    return this.sanitizeUser(updated);
  }

  async updateUiConfig(userId: bigint, dto: UpdateUiConfigDto) {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { ui_config: true },
    });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản.');

    const currentConfig = (user.ui_config as Record<string, unknown>) || {};
    const mergedConfig = { ...currentConfig, ...dto };

    const updated = await this.prisma.users.update({
      where: { id: userId },
      data: { ui_config: mergedConfig as Prisma.InputJsonValue },
      select: { ui_config: true },
    });

    return updated;
  }

  // --- QUẢN LÝ XE ĐIỆN CÁ NHÂN (STUDENT ONLY) ---

  async getMyVehicles(userId: bigint) {
    return this.prisma.vehicles.findMany({
      where: { owner_id: userId, ownership_type: 'PRIVATE' },
      orderBy: { id: 'desc' },
    });
  }

  async createPrivateVehicle(userId: bigint, dto: CreatePrivateVehicleDto) {
    const existing = await this.prisma.vehicles.findUnique({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException('Mã xe / Biển số này đã tồn tại trong hệ thống.');
    }

    return this.prisma.vehicles.create({
      data: {
        code: dto.code,
        vehicle_type: dto.vehicle_type,
        ownership_type: 'PRIVATE',
        owner_id: userId,
        battery_pct: dto.battery_pct,
        status: 'AVAILABLE',
      },
    });
  }

  async updatePrivateVehicle(userId: bigint, vehicleId: bigint, dto: UpdatePrivateVehicleDto) {
    const vehicle = await this.prisma.vehicles.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new NotFoundException('Không tìm thấy xe.');
    if (vehicle.owner_id !== userId) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa xe này.');
    }

    return this.prisma.vehicles.update({
      where: { id: vehicleId },
      data: {
        ...(dto.vehicle_type !== undefined && { vehicle_type: dto.vehicle_type }),
        ...(dto.battery_pct !== undefined && { battery_pct: dto.battery_pct }),
      },
    });
  }

  async deletePrivateVehicle(userId: bigint, vehicleId: bigint) {
    const vehicle = await this.prisma.vehicles.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new NotFoundException('Không tìm thấy xe.');
    if (vehicle.owner_id !== userId) {
      throw new ForbiddenException('Bạn không có quyền xóa xe này.');
    }
    if (['CHARGING', 'RESERVED', 'IN_USE'].includes(vehicle.status) || vehicle.current_slot_id !== null) {
      throw new BadRequestException(
        'Không thể xóa xe đang sử dụng, giữ chỗ, đang sạc hoặc đang đỗ tại bãi.',
      );
    }

    await this.prisma.vehicles.delete({ where: { id: vehicleId } });
    return { deleted: true };
  }
}