import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class InjectFaultDto {
  @ApiProperty({ example: '1', description: 'ID của trụ sạc cần giả lập sự cố' })
  @IsString()
  @IsNotEmpty()
  charger_id: string;

  @ApiPropertyOptional({ example: 'OVER_VOLTAGE', description: 'Mã nguyên nhân sự cố' })
  @IsOptional()
  @IsString()
  reason?: string;
}