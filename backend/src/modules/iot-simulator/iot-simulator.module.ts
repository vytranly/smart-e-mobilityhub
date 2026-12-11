import { Module } from '@nestjs/common';
import { HubFleetModule } from '../hub-fleet/hub-fleet.module';
import { IotSimulatorController } from './iot-simulator.controller';
import { IotSimulatorService } from './iot-simulator.service';

@Module({
  imports: [HubFleetModule],
  controllers: [IotSimulatorController],
  providers: [IotSimulatorService],
  exports: [IotSimulatorService],
})
export class IotSimulatorModule {}