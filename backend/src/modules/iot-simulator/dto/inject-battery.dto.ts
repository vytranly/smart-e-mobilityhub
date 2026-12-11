import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';

export class InjectBatteryDto {
  @ApiProperty({ example: '1', description: 'ID của phương tiện cần ép mức pin' })
  @IsString()
  @IsNotEmpty()
  vehicle_id: string;

  @ApiProperty({ example: 12, description: 'Mức pin mục tiêu (0 - 100)' })
  @IsInt()
  @Min(0)
  @Max(100)
  battery_pct: number;
}