import { Injectable, Inject } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { ConfigType } from '@nestjs/config';
import adminJwtConfiguration from 'src/config/admin-jwt.config';
import { AdminUser } from '../types/admin-user.type';

interface AdminJwtPayload {
  sub: string;
  email: string;
  roleId: string;
  stage: 'pending' | 'authenticated';
  sid?: string;
  iss: string;
  aud: string;
}

// Entirely separate passport strategy/secret/audience from the tenant
// 'jwt-access' strategy — a tenant token fails here on signature alone
// (different secret), and the explicit `audience` check below is a second,
// independent line of defense in case secrets were ever misconfigured to
// match.
@Injectable()
export class AdminAccessTokenStrategy extends PassportStrategy(
  Strategy,
  'admin-jwt-access',
) {
  constructor(
    @Inject(adminJwtConfiguration.KEY)
    config: ConfigType<typeof adminJwtConfiguration>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.accessSecret,
      algorithms: ['HS256'],
      audience: config.audience,
      issuer: config.issuer,
    });
  }

  validate(payload: AdminJwtPayload): AdminUser {
    return {
      id: payload.sub,
      email: payload.email,
      roleId: payload.roleId,
      stage: payload.stage,
      sid: payload.sid,
    };
  }
}
