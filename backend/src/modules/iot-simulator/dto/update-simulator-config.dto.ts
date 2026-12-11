import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateSimulatorConfigDto {
  @ApiPropertyOptional({ example: true, description: 'Bật/tắt vòng lặp giả lập định kỳ' })
  @IsOptional()
  @IsBoolean()
  is_running?: boolean;

  @ApiPropertyOptional({ example: 5000, description: 'Chu kỳ chạy mỗi tick (ms), từ 1000 đến 60000' })
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(60000)
  tick_interval_ms?: number;

  @ApiPropertyOptional({ example: 5, description: 'Hệ số tăng tốc độ tụt/nạp pin (1 - 20)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  speed_multiplier?: number;

  @ApiPropertyOptional({ example: false, description: 'Bật/tắt chế độ tự sinh lỗi trụ sạc ngẫu nhiên (0.5%/tick)' })
  @IsOptional()
  @IsBoolean()
  random_fault_enabled?: boolean;
}