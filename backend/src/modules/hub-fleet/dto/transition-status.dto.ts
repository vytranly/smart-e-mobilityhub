import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { vehicle_status } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

export class TransitionStatusDto {
  @ApiProperty({ enum: vehicle_status, example: vehicle_status.AVAILABLE })
  @IsEnum(vehicle_status)
  target_status: vehicle_status;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  expected_version?: number;
}