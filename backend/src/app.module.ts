import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './common/prisma/prisma.module';
import { WebsocketModule } from './common/websocket/websocket.module';
import { AuthModule } from './modules/auth/auth.module';
import { HubFleetModule } from './modules/hub-fleet/hub-fleet.module';
import { IotSimulatorModule } from './modules/iot-simulator/iot-simulator.module';
import { BookingTripModule } from './modules/booking/booking-trip.module';
import { ChargingModule } from './modules/charging/charging.module';
import { OperationsModule } from './modules/operations/operations.module';
import { BillingModule } from './modules/billing/billing.module';
import { SimulationModule } from './modules/simulation/simulation.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    WebsocketModule,
    AuthModule,
    HubFleetModule,
    IotSimulatorModule,
    BookingTripModule,
    ChargingModule,
    OperationsModule,
    BillingModule,
    SimulationModule,
    AnalyticsModule,
  ],
})
export class AppModule {}