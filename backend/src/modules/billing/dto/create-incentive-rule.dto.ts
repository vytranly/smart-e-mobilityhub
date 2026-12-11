import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsNumber, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';

export enum IncentiveRuleTypeDto {
  RETURN_LOW_HUB = 'RETURN_LOW_HUB',
  OFF_PEAK_CHARGE = 'OFF_PEAK_CHARGE',
}

export class CreateIncentiveRuleDto {
  @ApiProperty({ example: 'Thưởng trả xe về Hub thiếu xe (< 30%)' })
  @IsString()
  rule_name: string;

  @ApiProperty({ enum: IncentiveRuleTypeDto, example: IncentiveRuleTypeDto.RETURN_LOW_HUB })
  @IsEnum(IncentiveRuleTypeDto)
  rule_type: IncentiveRuleTypeDto;

  @ApiProperty({
    example: { max_occupancy_pct: 30 },
    description: 'RETURN_LOW_HUB: { max_occupancy_pct, max_available_vehicles } | OFF_PEAK_CHARGE: { start_hour, end_hour }',
  })
  @IsObject()
  condition_json: Record<string, unknown>;

  @ApiPropertyOptional({ example: 15, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  reward_points?: number;

  @ApiPropertyOptional({ example: 20, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  discount_pct?: number;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}