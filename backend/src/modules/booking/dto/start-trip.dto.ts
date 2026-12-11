import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class StartTripDto {
  @ApiPropertyOptional({ example: '1', description: 'ID đơn đặt chỗ đang ACTIVE (nếu đã đặt trước)' })
  @IsOptional()
  @IsString()
  reservation_id?: string;

  @ApiPropertyOptional({ example: '1', description: 'ID xe (bắt buộc nếu mở khóa trực tiếp không qua đặt trước)' })
  @IsOptional()
  @IsString()
  vehicle_id?: string;

  @ApiPropertyOptional({ example: 1, description: 'Version hiện tại của xe (bắt buộc nếu mở khóa trực tiếp)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  expected_version?: number;
}