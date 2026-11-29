import { Injectable, Inject } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import type { ConfigType } from '@nestjs/config';
import adminJwtConfiguration from 'src/config/admin-jwt.config';

interface AdminRefreshJwtPayload {
  sub: string;
}

@Injectable()
export class AdminRefreshTokenStrategy extends PassportStrategy(
  Strategy,
  'admin-jwt-refresh',
) {
  constructor(
    @Inject(adminJwtConfiguration.KEY)
    config: ConfigType<typeof adminJwtConfiguration>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => req.cookies?.admin_refresh_token,
      ]),
      secretOrKey: config.refreshSecret,
      ignoreExpiration: false,
      passReqToCallback: true,
      algorithms: ['HS256'],
      audience: config.audience,
      issuer: config.issuer,
    });
  }

  validate(req: Request, payload: AdminRefreshJwtPayload) {
    return {
      id: payload.sub,
      refreshToken: req.cookies?.admin_refresh_token as string,
    };
  }
}
