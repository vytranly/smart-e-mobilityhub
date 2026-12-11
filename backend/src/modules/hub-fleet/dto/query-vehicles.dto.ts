import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { VehicleTypeEnum } from '../../auth/dto/private-vehicle.dto';

export class QueryVehiclesDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  hub_id?: string;

  @ApiPropertyOptional({ enum: ['AVAILABLE', 'RESERVED', 'IN_USE', 'CHARGING', 'MAINTENANCE'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ enum: VehicleTypeEnum })
  @IsOptional()
  @IsEnum(VehicleTypeEnum)
  vehicle_type?: VehicleTypeEnum;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  min_battery_pct?: number;
}