import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { users } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private sanitizeUser(user: users) {
    const { password_hash, ...safeUser } = user;
    return safeUser;
  }

  private signToken(user: { id: bigint; phone: string; role: string }) {
    return this.jwtService.sign({
      sub: user.id.toString(),
      phone: user.phone,
      role: user.role,
    });
  }

  async register(dto: RegisterDto) {
    const existingPhone = await this.prisma.users.findUnique({ where: { phone: dto.phone } });
    if (existingPhone) {
      throw new ConflictException('Số điện thoại đã được đăng ký.');
    }

    const existingStudentId = await this.prisma.users.findUnique({ where: { student_id: dto.student_id } });
    if (existingStudentId) {
      throw new ConflictException('Mã số sinh viên đã tồn tại.');
    }

    const password_hash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.users.create({
      data: {
        phone: dto.phone,
        password_hash,
        full_name: dto.full_name,
        student_id: dto.student_id,
        email: dto.email ?? null,
        role: 'STUDENT',
        wallet_balance: 0,
        green_points: 0,
      },
    });

    return {
      access_token: this.signToken(user),
      user: this.sanitizeUser(user),
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.users.findUnique({ where: { phone: dto.phone } });
    if (!user) {
      throw new UnauthorizedException('Số điện thoại hoặc mật khẩu không chính xác.');
    }

    const isMatch = await bcrypt.compare(dto.password, user.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Số điện thoại hoặc mật khẩu không chính xác.');
    }

    return {
      access_token: this.signToken(user),
      user: this.sanitizeUser(user),
    };
  }
}