import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { transaction_ref_type } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AuthUser, requireUserId } from '../../common/utils/auth.util';
import { BillingService } from './billing.service';
import { ConfirmTopupDto } from './dto/confirm-topup.dto';
import { RedeemPointsDto } from './dto/redeem-points.dto';
import { TopupWalletDto } from './dto/topup-wallet.dto';

@ApiTags('Billing & Wallet')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('wallet')
  getWallet(@CurrentUser() user: AuthUser) {
    return this.billingService.getWalletSummary(requireUserId(user));
  }

  @Post('topup/init')
  initTopup(@CurrentUser() user: AuthUser, @Body() dto: TopupWalletDto) {
    return this.billingService.initTopup(requireUserId(user), dto.amount);
  }

  @Post('topup/confirm')
  confirmTopup(@CurrentUser() user: AuthUser, @Body() dto: ConfirmTopupDto) {
    return this.billingService.confirmTopup(requireUserId(user), BigInt(dto.transaction_id));
  }
  
  @Post('redeem')
  redeem(@CurrentUser() user: AuthUser, @Body() dto: RedeemPointsDto) {
    return this.billingService.redeemPoints(requireUserId(user), dto.points);
  }

  @Get('transactions')
  getTransactions(@CurrentUser() user: AuthUser, @Query('type') type?: transaction_ref_type) {
    return this.billingService.getTransactions(requireUserId(user), type);
  }
}