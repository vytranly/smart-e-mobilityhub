import { Module } from '@nestjs/common';
import { StateMachineService } from './state-machine.service';
import { HubsController } from './hubs.controller';
import { HubsService } from './hubs.service';
import { SlotsController } from './slots.controller';
import { SlotsService } from './slots.service';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
  controllers: [HubsController, SlotsController, VehiclesController],
  providers: [StateMachineService, HubsService, SlotsService, VehiclesService],
  exports: [StateMachineService, HubsService, SlotsService, VehiclesService],
})
export class HubFleetModule {}