import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtPayloadUser } from '../../common/decorators/current-user.decorator';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUiConfigDto } from './dto/update-ui-config.dto';
import { CreatePrivateVehicleDto, UpdatePrivateVehicleDto } from './dto/private-vehicle.dto';

@ApiTags('Users & Personal Vehicles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users/me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: JwtPayloadUser) {
    return this.usersService.getMe(user.id);
  }

  @Patch()
  updateProfile(@CurrentUser() user: JwtPayloadUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Patch('ui-config')
  updateUiConfig(@CurrentUser() user: JwtPayloadUser, @Body() dto: UpdateUiConfigDto) {
    return this.usersService.updateUiConfig(user.id, dto);
  }

  @Get('vehicles')
  @Roles('STUDENT')
  getMyVehicles(@CurrentUser() user: JwtPayloadUser) {
    return this.usersService.getMyVehicles(user.id);
  }

  @Post('vehicles')
  @Roles('STUDENT')
  createPrivateVehicle(@CurrentUser() user: JwtPayloadUser, @Body() dto: CreatePrivateVehicleDto) {
    return this.usersService.createPrivateVehicle(user.id, dto);
  }

  @Patch('vehicles/:id')
  @Roles('STUDENT')
  updatePrivateVehicle(
    @CurrentUser() user: JwtPayloadUser,
    @Param('id') id: string,
    @Body() dto: UpdatePrivateVehicleDto,
  ) {
    return this.usersService.updatePrivateVehicle(user.id, BigInt(id), dto);
  }

  @Delete('vehicles/:id')
  @Roles('STUDENT')
  deletePrivateVehicle(@CurrentUser() user: JwtPayloadUser, @Param('id') id: string) {
    return this.usersService.deletePrivateVehicle(user.id, BigInt(id));
  }
}
