import { Body, Controller, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SlotsService } from './slots.service';
import { CreateSlotsBulkDto } from './dto/create-slots-bulk.dto';
import { CreateChargerDto } from './dto/create-charger.dto';
import { TransitionStatusDto } from './dto/transition-status.dto';

@ApiTags('Slots & Chargers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class SlotsController {
  constructor(private readonly slotsService: SlotsService) {}

  @Post('hubs/:hubId/slots/bulk')
  @Roles('OPERATOR')
  createSlotsBulk(@Param('hubId') hubId: string, @Body() dto: CreateSlotsBulkDto) {
    return this.slotsService.createSlotsBulk(BigInt(hubId), dto);
  }

  @Post('hubs/:hubId/chargers')
  @Roles('OPERATOR')
  createCharger(@Param('hubId') hubId: string, @Body() dto: CreateChargerDto) {
    return this.slotsService.createCharger(BigInt(hubId), dto);
  }

  @Patch('slots/:id/status')
  @Roles('OPERATOR')
  transitionSlotStatus(@Param('id') id: string, @Body() dto: TransitionStatusDto) {
    return this.slotsService.transitionSlotStatus(undefined, BigInt(id), dto.target_status, dto.expected_version);
  }

  @Patch('chargers/:id/status')
  @Roles('OPERATOR')
  transitionChargerStatus(@Param('id') id: string, @Body() dto: TransitionStatusDto) {
    return this.slotsService.transitionChargerStatus(undefined, BigInt(id), dto.target_status, dto.expected_version);
  }
}