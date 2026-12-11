import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export enum VehicleTypeEnum {
  E_BIKE = 'E_BIKE',
  E_MOTO = 'E_MOTO',
}

export class CreatePrivateVehicleDto {
  @ApiProperty({ example: '59MD1-12345' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ enum: VehicleTypeEnum, example: VehicleTypeEnum.E_MOTO })
  @IsEnum(VehicleTypeEnum)
  vehicle_type: VehicleTypeEnum;

  @ApiProperty({ example: 80 })
  @IsInt()
  @Min(0)
  @Max(100)
  battery_pct: number;
}

export class UpdatePrivateVehicleDto {
  @ApiPropertyOptional({ enum: VehicleTypeEnum })
  @IsOptional()
  @IsEnum(VehicleTypeEnum)
  vehicle_type?: VehicleTypeEnum;

  @ApiPropertyOptional({ example: 65 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  battery_pct?: number;
}