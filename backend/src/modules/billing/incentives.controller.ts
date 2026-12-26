import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CreateIncentiveRuleDto } from './dto/create-incentive-rule.dto';
import { UpdateIncentiveRuleDto } from './dto/update-incentive-rule.dto';
import { IncentivesService } from './incentives.service';

@ApiTags('Green Incentives')
@Controller('incentives')
export class IncentivesController {
  constructor(private readonly incentivesService: IncentivesService) {}

  @Get('rules')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  findAll(@Query('active') active?: string) {
    return this.incentivesService.findAll(active === 'true');
  }

  @Post('rules')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OPERATOR')
  create(@Body() dto: CreateIncentiveRuleDto) {
    return this.incentivesService.create(dto);
  }

  @Patch('rules/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OPERATOR')
  update(@Param('id') id: string, @Body() dto: UpdateIncentiveRuleDto) {
    return this.incentivesService.update(BigInt(id), dto);
  }

  /** Public: cho phép khách và sinh viên xem ưu đãi tại Hub trên trang khám phá */
  @Get('hubs/:hubId/preview')
  previewHub(@Param('hubId') hubId: string) {
    return this.incentivesService.previewHubReturnIncentive(BigInt(hubId));
  }
}