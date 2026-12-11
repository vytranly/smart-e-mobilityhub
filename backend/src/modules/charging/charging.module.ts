import { Module } from '@nestjs/common';
import { HubFleetModule } from '../hub-fleet/hub-fleet.module';
import { ChargingController } from './charging.controller';
import { ChargingDispatcherService } from './charging-dispatcher.service';
import { ChargingService } from './charging.service';
import { PriorityEngineService } from './priority-engine.service';
import { BillingModule } from '../billing/billing.module';
@Module({
  imports: [HubFleetModule, BillingModule],
  controllers: [ChargingController],
  providers: [PriorityEngineService, ChargingService, ChargingDispatcherService],
  exports: [ChargingService],
})
export class ChargingModule {}