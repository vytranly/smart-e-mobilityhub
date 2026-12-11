import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class TransitionStatusDto {
  @ApiProperty({ example: 'MAINTENANCE' })
  @IsString()
  @IsNotEmpty()
  target_status: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Bắt buộc cho các chuyển đổi thông thường để khóa Optimistic Locking. Có thể bỏ trống khi Operator cưỡng chế sang MAINTENANCE/FAULT.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  expected_version?: number;
}