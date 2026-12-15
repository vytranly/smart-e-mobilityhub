import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { ReservationsService } from './reservations.service';

@ApiTags('Reservations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  create(@CurrentUserId() userId: bigint, @Body() dto: CreateReservationDto) {
    return this.reservationsService.create(userId, dto);
  }

  @Get('me')
  findMine(@CurrentUserId() userId: bigint) {
    return this.reservationsService.findMyReservations(userId);
  }

  @Patch(':id/cancel')
  cancel(@CurrentUserId() userId: bigint, @Param('id') id: string) {
    return this.reservationsService.cancel(userId, BigInt(id));
  }
  @Patch(':id/check-in')
  checkIn(@CurrentUserId() userId: bigint, @Param('id') id: string) {
    return this.reservationsService.checkInPrivateParking(userId, BigInt(id));
  }

  @Patch(':id/check-out')
  checkOut(@CurrentUserId() userId: bigint, @Param('id') id: string) {
    return this.reservationsService.checkOutPrivateParking(userId, BigInt(id));
  }
}
