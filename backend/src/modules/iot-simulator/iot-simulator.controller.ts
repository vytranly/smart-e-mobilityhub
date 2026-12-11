import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { IotSimulatorService } from './iot-simulator.service';
import { UpdateSimulatorConfigDto } from './dto/update-simulator-config.dto';
import { InjectBatteryDto } from './dto/inject-battery.dto';
import { InjectFaultDto } from './dto/inject-fault.dto';

@ApiTags('IoT Simulator')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR')
@Controller('simulator')
export class IotSimulatorController {
  constructor(private readonly simulatorService: IotSimulatorService) {}

  @Get('status')
  getStatus() {
    return this.simulatorService.getStatus();
  }

  @Patch('config')
  updateConfig(@Body() dto: UpdateSimulatorConfigDto) {
    return this.simulatorService.updateConfig(dto);
  }

  @Post('tick')
  forceTick() {
    return this.simulatorService.runTick();
  }

  @Post('inject/battery')
  injectBattery(@Body() dto: InjectBatteryDto) {
    return this.simulatorService.injectBattery(dto);
  }

  @Post('inject/charger-fault')
  injectChargerFault(@Body() dto: InjectFaultDto) {
    return this.simulatorService.injectChargerFault(dto);
  }
}