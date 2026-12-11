import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsString } from 'class-validator';

export class CreateRedistributionDto {
  @ApiProperty({ example: '1' })
  @IsString()
  from_hub_id: string;

  @ApiProperty({ example: '2' })
  @IsString()
  to_hub_id: string;

  @ApiProperty({ example: ['1', '2'], type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  vehicle_ids: string[];
}