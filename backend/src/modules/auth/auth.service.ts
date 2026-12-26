import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { users } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateOperatorDto } from './dto/create-operator.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyRegisterDto } from './dto/verify-register.dto';

interface OtpRecord {
  otp: string;
  expiresAt: number;
  attempts: number;
}

interface PendingRegisterRecord extends OtpRecord {
  payload: RegisterDto;
}

const OTP_TTL_MS = 5 * 60 * 1000; // 5 phút
const MAX_OTP_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly resetOtpStore = new Map<string, OtpRecord>();
  private readonly registerOtpStore = new Map<string, PendingRegisterRecord>();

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

    const password_hash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.users.create({
      data: {
        phone: dto.phone,
        password_hash,
        full_name: dto.full_name,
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

  /** Bước 1 đăng ký: Kiểm tra SĐT trùng và sinh OTP 6 số (hiệu lực 5 phút) */
  async initRegister(dto: RegisterDto) {
    const existingPhone = await this.prisma.users.findUnique({ where: { phone: dto.phone } });
    if (existingPhone) {
      throw new ConflictException('Số điện thoại đã được đăng ký.');
    }

    const otp = randomInt(100000, 1000000).toString();
    this.registerOtpStore.set(dto.phone, {
      otp,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
      payload: dto,
    });

    this.logger.log(`[SIMULATED OTP] Register cho ${dto.phone}: ${otp} (hết hạn sau 5 phút)`);

    return {
      message: 'Mã OTP xác thực đăng ký đã được gửi (hiệu lực 5 phút).',
      expires_in_seconds: OTP_TTL_MS / 1000,
      ...(process.env.NODE_ENV !== 'production' && { dev_otp: otp }),
    };
  }

  /** Bước 2 đăng ký: Xác thực OTP và tạo tài khoản STUDENT */
  async verifyRegister(dto: VerifyRegisterDto) {
    const record = this.registerOtpStore.get(dto.phone);
    if (!record) {
      throw new BadRequestException('Bạn chưa yêu cầu đăng ký hoặc mã OTP đã được sử dụng.');
    }

    if (Date.now() > record.expiresAt) {
      this.registerOtpStore.delete(dto.phone);
      throw new BadRequestException('Mã OTP đã hết hạn. Vui lòng đăng ký lại.');
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      this.registerOtpStore.delete(dto.phone);
      throw new BadRequestException('Bạn đã nhập sai OTP quá 5 lần. Vui lòng đăng ký lại.');
    }

    if (record.otp !== dto.otp) {
      record.attempts += 1;
      throw new BadRequestException(
        `Mã OTP không chính xác (còn ${MAX_OTP_ATTEMPTS - record.attempts} lần thử).`,
      );
    }

    const result = await this.register(record.payload);
    this.registerOtpStore.delete(dto.phone);
    return result;
  }

  /** Danh sách tài khoản vận hành hiện có (chỉ OPERATOR được xem) */
  async listOperators() {
    return this.prisma.users.findMany({
      where: { role: 'OPERATOR' },
      select: {
        id: true,
        full_name: true,
        phone: true,
        email: true,
        created_at: true,
      },
      orderBy: { created_at: 'desc' },
    });
  }

  /** Tạo tài khoản OPERATOR nội bộ (chỉ OPERATOR hiện hữu được gọi) */
  async createOperator(dto: CreateOperatorDto) {
    const existing = await this.prisma.users.findUnique({ where: { phone: dto.phone } });
    if (existing) {
      throw new ConflictException('Số điện thoại đã được đăng ký.');
    }

    const password_hash = await bcrypt.hash(dto.password, 10);

    const operator = await this.prisma.users.create({
      data: {
        phone: dto.phone,
        password_hash,
        full_name: dto.full_name,
        email: dto.email ?? null,
        role: 'OPERATOR',
        wallet_balance: 0,
        green_points: 0,
      },
    });

    return this.sanitizeUser(operator);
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

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.users.findUnique({
      where: { phone: dto.phone },
      select: { id: true, phone: true },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản với số điện thoại này.');
    }

    const otp = randomInt(100000, 1000000).toString();
    this.resetOtpStore.set(dto.phone, {
      otp,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
    });

    this.logger.log(`[SIMULATED OTP] Reset password cho ${dto.phone}: ${otp} (hết hạn sau 5 phút)`);

    return {
      message: 'Mã OTP đã được gửi đến số điện thoại của bạn (hiệu lực 5 phút).',
      expires_in_seconds: OTP_TTL_MS / 1000,
      ...(process.env.NODE_ENV !== 'production' && { dev_otp: otp }),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const record = this.resetOtpStore.get(dto.phone);
    if (!record) {
      throw new BadRequestException('Bạn chưa yêu cầu mã OTP hoặc mã đã được sử dụng.');
    }

    if (Date.now() > record.expiresAt) {
      this.resetOtpStore.delete(dto.phone);
      throw new BadRequestException('Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.');
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      this.resetOtpStore.delete(dto.phone);
      throw new BadRequestException('Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới.');
    }

    if (record.otp !== dto.otp) {
      record.attempts += 1;
      throw new BadRequestException(
        `Mã OTP không chính xác (còn ${MAX_OTP_ATTEMPTS - record.attempts} lần thử).`,
      );
    }

    const passwordHash = await bcrypt.hash(dto.new_password, 10);

    await this.prisma.users.update({
      where: { phone: dto.phone },
      data: { password_hash: passwordHash },
    });

    this.resetOtpStore.delete(dto.phone);

    return { message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' };
  }
}