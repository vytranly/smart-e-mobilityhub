import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { IncentivesController } from './incentives.controller';
import { IncentivesService } from './incentives.service';

@Module({
  controllers: [BillingController, IncentivesController],
  providers: [BillingService, IncentivesService],
  exports: [BillingService, IncentivesService],
})
export class BillingModule {}