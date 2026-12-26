import { Module } from '@nestjs/common';
import { HubFleetModule } from '../hub-fleet/hub-fleet.module';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';
import { BillingModule } from '../billing/billing.module';
import { ChargingModule } from '../charging/charging.module';

@Module({
  imports: [HubFleetModule, BillingModule, ChargingModule],
  controllers: [ReservationsController, TripsController],
  providers: [ReservationsService, TripsService],
  exports: [ReservationsService, TripsService],
})
export class BookingTripModule {}