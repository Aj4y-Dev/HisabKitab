import { Injectable, Inject } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { ConfigType } from '@nestjs/config';
import jwtConfiguration from 'src/config/jwt.config';
import { AuthUser } from '../types/auth-user.type';

interface JwtPayload {
  sub: string;
  iss: string;
  aud: string;
  sid?: string;
}

@Injectable()
export class AccessTokenStrategy extends PassportStrategy(
  Strategy,
  'jwt-access',
) {
  constructor(
    @Inject(jwtConfiguration.KEY)
    config: ConfigType<typeof jwtConfiguration>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.accessSecret,
      algorithms: ['HS256'],
      // Explicit defense-in-depth beyond the secrets already differing:
      // reject an admin token outright even if it were ever signed with
      // this same secret by mistake. Tenant tokens are always minted with
      // this exact audience (see AuthService.generateAccessToken).
      audience: 'hisabkitab-client',
    });
  }

  validate(payload: JwtPayload): AuthUser {
    return {
      id: payload.sub,
      sid: payload.sid,
    };
  }
}
