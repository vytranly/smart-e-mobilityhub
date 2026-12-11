import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtPayloadUser } from '../../common/decorators/current-user.decorator';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') || 'vnu_hcm_super_secret_key',
    });
  }

  async validate(payload: { sub: string; phone: string; role: 'STUDENT' | 'OPERATOR' }): Promise<JwtPayloadUser> {
    return {
      id: BigInt(payload.sub),
      phone: payload.phone,
      role: payload.role,
    };
  }
}