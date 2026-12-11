import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { transaction_ref_type } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { BillingService } from './billing.service';
import { RedeemPointsDto } from './dto/redeem-points.dto';
import { TopupWalletDto } from './dto/topup-wallet.dto';

type AuthUser = { userId?: string; id?: string; sub?: string; role: string };

@ApiTags('Billing & Wallet')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  private getUserId(user: AuthUser): bigint {
    return BigInt(user.userId ?? user.id ?? user.sub ?? '0');
  }

  @Get('wallet')
  getWallet(@CurrentUser() user: AuthUser) {
    return this.billingService.getWalletSummary(this.getUserId(user));
  }

  @Post('topup')
  topup(@CurrentUser() user: AuthUser, @Body() dto: TopupWalletDto) {
    return this.billingService.topup(this.getUserId(user), dto.amount);
  }

  @Post('redeem')
  redeem(@CurrentUser() user: AuthUser, @Body() dto: RedeemPointsDto) {
    return this.billingService.redeemPoints(this.getUserId(user), dto.points);
  }

  @Get('transactions')
  getTransactions(@CurrentUser() user: AuthUser, @Query('type') type?: transaction_ref_type) {
    return this.billingService.getTransactions(this.getUserId(user), type);
  }
}