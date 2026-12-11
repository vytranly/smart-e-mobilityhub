import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { VehiclesService } from './vehicles.service';
import { CreateSharedVehicleDto } from './dto/create-shared-vehicle.dto';
import { QueryVehiclesDto } from './dto/query-vehicles.dto';
import { TransitionStatusDto } from './dto/transition-status.dto';

@ApiTags('Shared Vehicles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Get()
  findAll(@Query() query: QueryVehiclesDto) {
    return this.vehiclesService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.vehiclesService.findOne(BigInt(id));
  }

  @Post()
  @Roles('OPERATOR')
  createShared(@Body() dto: CreateSharedVehicleDto) {
    return this.vehiclesService.createShared(dto);
  }

  @Patch(':id/status')
  @Roles('OPERATOR')
  transitionStatus(@Param('id') id: string, @Body() dto: TransitionStatusDto) {
    return this.vehiclesService.transitionStatus(undefined, BigInt(id), dto.target_status, dto.expected_version);
  }
}