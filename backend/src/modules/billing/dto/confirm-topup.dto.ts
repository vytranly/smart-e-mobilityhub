import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumberString } from 'class-validator';

export class ConfirmTopupDto {
  @ApiProperty({ example: '12', description: 'ID giao dịch PENDING trả về từ bước /topup/init' })
  @IsNumberString({}, { message: 'transaction_id phải là chuỗi số hợp lệ.' })
  @IsNotEmpty()
  transaction_id: string;
}