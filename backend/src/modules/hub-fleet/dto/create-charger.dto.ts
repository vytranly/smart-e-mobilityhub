import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString, Min } from 'class-validator';

export class CreateChargerDto {
  @ApiProperty({ example: '1', description: 'ID của parking_slot có has_charger = true' })
  @IsString()
  parking_slot_id: string;

  @ApiProperty({ example: 3.5, description: 'Công suất trụ sạc (kW)' })
  @IsNumber()
  @Min(0.1)
  power_kw: number;
}