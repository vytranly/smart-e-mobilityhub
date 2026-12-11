import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

export class TopupWalletDto {
  @ApiProperty({ example: 100000, minimum: 10000, maximum: 5000000 })
  @IsNumber()
  @Min(10000)
  @Max(5000000)
  amount: number;
}