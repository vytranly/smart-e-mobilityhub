import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ChargingDispatcherService } from './charging-dispatcher.service';
import { ChargingService } from './charging.service';
import { CreateChargingRequestDto } from './dto/create-charging-request.dto';

type AuthUser = { userId?: string; id?: string; sub?: string; role: string };

@ApiTags('Smart Charging')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('charging')
export class ChargingController {
  constructor(
    private readonly chargingService: ChargingService,
    private readonly dispatcherService: ChargingDispatcherService,
  ) {}

  private getUserId(user: AuthUser): bigint {
    return BigInt(user.userId ?? user.id ?? user.sub ?? '0');
  }

  @Post('requests')
  createRequest(@CurrentUser() user: AuthUser, @Body() dto: CreateChargingRequestDto) {
    return this.chargingService.createRequest(this.getUserId(user), dto, user.role);
  }

  @Get('hubs/:hubId/queue')
  getHubQueue(@Param('hubId') hubId: string) {
    return this.chargingService.getHubQueue(BigInt(hubId));
  }

  @Get('me')
  getMySessions(@CurrentUser() user: AuthUser) {
    return this.chargingService.getMySessions(this.getUserId(user));
  }

  @Patch('requests/:id/cancel')
  cancelRequest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.chargingService.cancelOrStop(this.getUserId(user), user.role, BigInt(id));
  }

  @Post('hubs/:hubId/dispatch')
  @Roles('OPERATOR')
  dispatchNow(@Param('hubId') hubId: string) {
    return this.dispatcherService.processHub(BigInt(hubId));
  }
}