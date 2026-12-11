import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: '0912345678' })
  @Matches(/^(0|\+84)\d{9}$/, { message: 'Số điện thoại không đúng định dạng Việt Nam.' })
  phone: string;

  @ApiProperty({ example: 'Password123' })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự.' })
  password: string;

  @ApiProperty({ example: 'Nguyễn Văn A' })
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @ApiProperty({ example: '2210001' })
  @IsString()
  @IsNotEmpty()
  student_id: string;

  @ApiPropertyOptional({ example: 'vana@hcmut.edu.vn' })
  @IsOptional()
  @IsEmail({}, { message: 'Email không hợp lệ.' })
  email?: string;
}