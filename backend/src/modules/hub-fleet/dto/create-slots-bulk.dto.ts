import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';

export class CreateSlotsBulkDto {
  @ApiProperty({ example: 'A', description: 'Tiền tố mã chỗ đỗ (VD: A -> A01, A02...)' })
  @IsString()
  @IsNotEmpty()
  prefix: string;

  @ApiProperty({ example: 10, description: 'Tổng số chỗ đỗ cần tạo' })
  @IsInt()
  @Min(1)
  @Max(200)
  count: number;

  @ApiProperty({ example: 4, description: 'Số chỗ đỗ đầu tiên có gắn trụ sạc (has_charger = true)' })
  @IsInt()
  @Min(0)
  charger_slot_count: number;
}