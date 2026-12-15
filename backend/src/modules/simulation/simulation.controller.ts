import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RunSimulationDto } from './dto/run-simulation.dto';
import { SimulationService } from './simulation.service';

@ApiTags('What-if Simulation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR')
@Controller('simulation')
export class SimulationController {
  constructor(private readonly simulationService: SimulationService) {}

  @Post('run')
  run(@CurrentUserId() userId: bigint, @Body() dto: RunSimulationDto) {
    return this.simulationService.runSimulation(userId, dto);
  }

  @Get('scenarios')
  findAll() {
    return this.simulationService.findAll();
  }

  @Get('scenarios/:id')
  findOne(@Param('id') id: string) {
    return this.simulationService.findOne(BigInt(id));
  }

  @Delete('scenarios/:id')
  remove(@Param('id') id: string) {
    return this.simulationService.remove(BigInt(id));
  }
}