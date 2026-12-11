import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export enum HubTypeEnum {
  METRO = 'METRO',
  DORM = 'DORM',
  CAMPUS = 'CAMPUS',
  SERVICE = 'SERVICE',
}

export enum HubStatusEnum {
  ACTIVE = 'ACTIVE',
  MAINTENANCE = 'MAINTENANCE',
  CLOSED = 'CLOSED',
}

export class CreateHubDto {
  @ApiProperty({ example: 'Hub KTX Khu A' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ enum: HubTypeEnum, example: HubTypeEnum.DORM })
  @IsEnum(HubTypeEnum)
  hub_type: HubTypeEnum;

  @ApiProperty({ example: 10.878123 })
  @IsNumber()
  latitude: number;

  @ApiProperty({ example: 106.806456 })
  @IsNumber()
  longitude: number;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(1)
  max_parking_capacity: number;

  @ApiPropertyOptional({ example: 85 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  warning_threshold_pct?: number;
}