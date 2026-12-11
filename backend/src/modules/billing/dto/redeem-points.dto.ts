import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class RedeemPointsDto {
  @ApiProperty({ example: 50, minimum: 50, description: 'Quy đổi: 10 điểm = 1.000 VND (tối thiểu 50 điểm)' })
  @IsInt()
  @Min(50)
  points: number;
}