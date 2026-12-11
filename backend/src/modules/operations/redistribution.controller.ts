import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { order_status } from '@prisma/client';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CreateRedistributionDto } from './dto/create-redistribution.dto';
import { RedistributionService } from './redistribution.service';

@ApiTags('Operations - Redistribution')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR')
@Controller('operations/redistributions')
export class RedistributionController {
  constructor(private readonly redistributionService: RedistributionService) {}

  @Post()
  create(@CurrentUserId() userId: bigint, @Body() dto: CreateRedistributionDto) {
    return this.redistributionService.create(userId, dto);
  }

  @Get()
  findAll(@Query('status') status?: order_status) {
    return this.redistributionService.findAll(status);
  }

  @Patch(':id/start')
  start(@Param('id') id: string) {
    return this.redistributionService.start(BigInt(id));
  }

  @Patch(':id/complete')
  complete(@Param('id') id: string) {
    return this.redistributionService.complete(BigInt(id));
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.redistributionService.cancel(BigInt(id));
  }
}