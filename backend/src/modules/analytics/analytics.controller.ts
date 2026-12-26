import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AnalyticsService, HeatmapMetric } from './analytics.service';
import { ForecastService } from './forecast.service';

@ApiTags('Demand Analytics & Forecasting')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OPERATOR')
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly forecastService: ForecastService,
  ) {}

  @Get('heatmap')
  getHeatmap(
    @Query('metric') metric?: HeatmapMetric,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const validMetric: HeatmapMetric =
      metric === 'arrivals' || metric === 'charging' ? metric : 'departures';
    return this.analyticsService.getHeatmap({
      metric: validMetric,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
  }

  @Get('forecasts')
  getForecasts(@Query('hub_id') hubId?: string, @Query('hours') hours?: string) {
    return this.forecastService.getForecasts({
      hubId: hubId ? BigInt(hubId) : undefined,
      hours: hours ? Number(hours) : 24,
    });
  }

  @Post('forecasts/generate')
  generateForecasts(@Query('hours') hours?: string) {
    return this.forecastService.generateForecasts(hours ? Number(hours) : 24);
  }

  @Get('summary')
  getSummary(@Query('days') days?: string) {
    const parsedDays = days ? Math.min(Math.max(1, Number(days)), 90) : 7;
    return this.analyticsService.getSummary(parsedDays);
  }
}
