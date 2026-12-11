import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { incident_severity, incident_status } from '@prisma/client';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CreateIncidentDto } from './dto/create-incident.dto';
import { UpdateIncidentStatusDto } from './dto/update-incident-status.dto';
import { IncidentsService } from './incidents.service';

@ApiTags('Incidents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidentsService: IncidentsService) {}

  @Post()
  create(@CurrentUserId() userId: bigint, @Body() dto: CreateIncidentDto) {
    return this.incidentsService.create(userId, dto);
  }

  @Get('me')
  findMine(@CurrentUserId() userId: bigint) {
    return this.incidentsService.findMine(userId);
  }

  @Get()
  @Roles('OPERATOR')
  findAll(
    @Query('hub_id') hubId?: string,
    @Query('status') status?: incident_status,
    @Query('severity') severity?: incident_severity,
  ) {
    return this.incidentsService.findAll({
      hubId: hubId ? BigInt(hubId) : undefined,
      status,
      severity,
    });
  }

  @Patch(':id/status')
  @Roles('OPERATOR')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateIncidentStatusDto) {
    return this.incidentsService.updateStatus(BigInt(id), dto);
  }
}