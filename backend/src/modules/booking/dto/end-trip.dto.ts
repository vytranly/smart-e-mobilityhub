import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
export class EndTripDto {
  @ApiProperty({ example: '1', description: 'ID Hub trả xe' })
  @IsString()
  end_hub_id: string;

  @ApiPropertyOptional({ example: '2', description: 'ID chỗ đỗ trả xe (phải thuộc end_hub_id và đang AVAILABLE)' })
  @IsOptional()
  @IsString()
  end_slot_id?: string;

  @ApiPropertyOptional({ example: 2.5, description: 'Quãng đường đi được (km) - mặc định tự ước tính theo thời gian' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  distance_km?: number;

  @ApiPropertyOptional({ example: 50, description: 'Số Điểm Xanh muốn dùng để trừ trực tiếp vào tiền chuyến đi' })
  @IsOptional()
  @IsInt()
  @Min(0)
  points_to_use?: number;
}