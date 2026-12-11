import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';

export enum IncidentStatusDto {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
}

export class UpdateIncidentStatusDto {
  @ApiProperty({ enum: IncidentStatusDto, example: IncidentStatusDto.RESOLVED })
  @IsEnum(IncidentStatusDto)
  status: IncidentStatusDto;

  @ApiPropertyOptional({
    example: true,
    description: 'Tự động khôi phục thiết bị từ MAINTENANCE/FAULT về AVAILABLE khi RESOLVED',
  })
  @IsOptional()
  @IsBoolean()
  restore_target?: boolean;
}