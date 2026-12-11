import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { TripsService } from './trips.service';
import { StartTripDto } from './dto/start-trip.dto';
import { EndTripDto } from './dto/end-trip.dto';

type AuthUser = { userId?: string; id?: string; sub?: string; phone: string; role: string };

@ApiTags('Trips')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  private getUserId(user: AuthUser): bigint {
    return BigInt(user.userId ?? user.id ?? user.sub ?? '0');
  }

  @Post('start')
  startTrip(@CurrentUser() user: AuthUser, @Body() dto: StartTripDto) {
    return this.tripsService.startTrip(this.getUserId(user), dto);
  }

  @Post(':id/end')
  endTrip(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: EndTripDto) {
    return this.tripsService.endTrip(this.getUserId(user), BigInt(id), dto);
  }

  @Get('me')
  findMine(@CurrentUser() user: AuthUser) {
    return this.tripsService.findMyTrips(this.getUserId(user));
  }
}