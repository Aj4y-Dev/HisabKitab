import { Injectable, Inject } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import type { ConfigType } from '@nestjs/config';
import jwtConfiguration from 'src/config/jwt.config';

interface JwtPayload {
  sub: string;
  iss: string;
  aud: string;
}

@Injectable()
export class RefreshTokenStrategy extends PassportStrategy(
  Strategy,
  'jwt-refresh',
) {
  constructor(
    @Inject(jwtConfiguration.KEY)
    config: ConfigType<typeof jwtConfiguration>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => req.cookies?.refreshToken,
      ]),
      secretOrKey: config.refreshSecret,
      ignoreExpiration: false,
      passReqToCallback: true,
      algorithms: ['HS256'],
    });
  }

  validate(req: Request, payload: JwtPayload) {
    return {
      userId: payload.sub,
      refreshToken: req.cookies.refreshToken,
    };
  }
}
