import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class RunSimulationDto {
  @ApiProperty({ example: 'Cao điểm sáng Ga Metro - Thiếu xe & Hỏng 2 trụ sạc' })
  @IsString()
  @IsNotEmpty()
  scenario_name: string;

  @ApiProperty({ example: '1', description: 'ID của Hub chịu tác động chính' })
  @IsString()
  @IsNotEmpty()
  target_hub_id: string;

  @ApiPropertyOptional({ example: 15, description: 'Số lượng xe đổ về thêm (gây đầy bãi)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  extra_arrivals?: number;

  @ApiPropertyOptional({ example: 20, description: 'Nhu cầu thuê xe tăng đột biến (gây thiếu xe)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  extra_departures?: number;

  @ApiPropertyOptional({ example: 8, description: 'Nhu cầu sạc phát sinh thêm' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  extra_charge_requests?: number;

  @ApiPropertyOptional({ example: 2, description: 'Số trụ sạc bị hỏng thêm tại Hub' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  faulty_chargers_count?: number;

  @ApiPropertyOptional({ example: false, description: 'Giả lập tình huống Hub hết sạch chỗ đỗ' })
  @IsOptional()
  @IsBoolean()
  force_hub_full?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Lưu kịch bản vào lịch sử (mặc định true)' })
  @IsOptional()
  @IsBoolean()
  save_scenario?: boolean;
}