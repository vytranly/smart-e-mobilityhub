import { Module } from '@nestjs/common';
import { HubFleetModule } from '../hub-fleet/hub-fleet.module';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';
import { BillingModule } from '../billing/billing.module';
@Module({
  imports: [HubFleetModule, BillingModule],
  controllers: [ReservationsController, TripsController],
  providers: [ReservationsService, TripsService],
  exports: [ReservationsService, TripsService],
})
export class BookingTripModule {}