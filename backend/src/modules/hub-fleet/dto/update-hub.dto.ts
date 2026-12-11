import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { HubStatusEnum, HubTypeEnum } from './create-hub.dto';

export class UpdateHubDto {
  @ApiPropertyOptional({ example: 'Hub KTX Khu A (Mở rộng)' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: HubTypeEnum })
  @IsOptional()
  @IsEnum(HubTypeEnum)
  hub_type?: HubTypeEnum;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  max_parking_capacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  warning_threshold_pct?: number;

  @ApiPropertyOptional({ enum: HubStatusEnum })
  @IsOptional()
  @IsEnum(HubStatusEnum)
  status?: HubStatusEnum;
}