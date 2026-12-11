import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { OperationsService } from './operations.service';

@ApiTags('Operations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR')
@Controller('operations')
export class OperationsController {
  constructor(private readonly operationsService: OperationsService) {}

  @Get('dashboard')
  getDashboard() {
    return this.operationsService.getDashboard();
  }

  @Get('hubs/:hubId/telemetry')
  getHubTelemetry(@Param('hubId') hubId: string, @Query('limit') limit?: string) {
    return this.operationsService.getHubTelemetry(BigInt(hubId), limit ? Number(limit) : 24);
  }

  @Post('telemetry/snapshot')
  triggerSnapshot() {
    return this.operationsService.recordTelemetrySnapshot();
  }
}