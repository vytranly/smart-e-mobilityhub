import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';

export enum ReservationTypeEnum {
  RENTAL = 'RENTAL',
  PRIVATE_PARKING = 'PRIVATE_PARKING',
}

export class CreateReservationDto {
  @ApiProperty({ enum: ReservationTypeEnum, example: ReservationTypeEnum.RENTAL })
  @IsEnum(ReservationTypeEnum)
  reservation_type: ReservationTypeEnum;

  @ApiProperty({ example: '1', description: 'ID Hub thực hiện đặt chỗ' })
  @IsString()
  hub_id: string;

  @ApiPropertyOptional({ example: '1', description: 'Bắt buộc nếu reservation_type = RENTAL' })
  @IsOptional()
  @IsString()
  vehicle_id?: string;

  @ApiPropertyOptional({ example: '1', description: 'Bắt buộc nếu reservation_type = PRIVATE_PARKING' })
  @IsOptional()
  @IsString()
  parking_slot_id?: string;

  @ApiProperty({ example: 1, description: 'Version hiện tại của xe hoặc chỗ đỗ (Optimistic Locking)' })
  @IsInt()
  @Min(1)
  expected_version: number;
}