import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { VehicleTypeEnum } from '../../auth/dto/private-vehicle.dto';

export class CreateSharedVehicleDto {
  @ApiProperty({ example: 'VNU-BIKE-001' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ enum: VehicleTypeEnum, example: VehicleTypeEnum.E_BIKE })
  @IsEnum(VehicleTypeEnum)
  vehicle_type: VehicleTypeEnum;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  current_hub_id?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  current_slot_id?: string;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  battery_pct?: number;
}