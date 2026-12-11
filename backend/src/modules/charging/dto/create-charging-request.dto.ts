import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateChargingRequestDto {
  @ApiProperty({ example: '1' })
  @IsString()
  hub_id: string;

  @ApiProperty({ example: '1' })
  @IsString()
  vehicle_id: string;

  @ApiPropertyOptional({ example: 90, minimum: 50, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(100)
  target_battery_pct?: number;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  is_vip?: boolean;
}