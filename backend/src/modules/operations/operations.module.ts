import { Module } from '@nestjs/common';
import { HubFleetModule } from '../hub-fleet/hub-fleet.module';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { RedistributionController } from './redistribution.controller';
import { RedistributionService } from './redistribution.service';

@Module({
  imports: [HubFleetModule],
  controllers: [OperationsController, RedistributionController, IncidentsController],
  providers: [OperationsService, RedistributionService, IncidentsService],
  exports: [OperationsService, IncidentsService],
})
export class OperationsModule {}