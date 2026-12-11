import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export enum IncidentTargetTypeDto {
  VEHICLE = 'VEHICLE',
  CHARGING_POINT = 'CHARGING_POINT',
  PARKING_SLOT = 'PARKING_SLOT',
}

export enum IncidentSeverityDto {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export class CreateIncidentDto {
  @ApiProperty({ example: '1' })
  @IsString()
  hub_id: string;

  @ApiProperty({ enum: IncidentTargetTypeDto, example: IncidentTargetTypeDto.VEHICLE })
  @IsEnum(IncidentTargetTypeDto)
  target_type: IncidentTargetTypeDto;

  @ApiProperty({ example: '1' })
  @IsString()
  target_id: string;

  @ApiPropertyOptional({ enum: IncidentSeverityDto, default: IncidentSeverityDto.MEDIUM })
  @IsOptional()
  @IsEnum(IncidentSeverityDto)
  severity?: IncidentSeverityDto;

  @ApiProperty({ example: 'Phanh sau xe bị kẹt, không thể di chuyển an toàn.' })
  @IsString()
  @MinLength(5)
  description: string;
}