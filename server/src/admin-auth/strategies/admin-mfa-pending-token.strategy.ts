import { Injectable, Inject } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { ConfigType } from '@nestjs/config';
import adminJwtConfiguration from 'src/config/admin-jwt.config';
import { AdminUser } from '../types/admin-user.type';

interface AdminMfaPendingJwtPayload {
  sub: string;
  email: string;
  roleId: string;
  iss: string;
  aud: string;
}

// Separate strategy/audience from 'admin-jwt-access' — a pending (step 1
// of login) token is signed with aud: 'admin-mfa-pending' and a real
// session token is signed with aud: 'hisabkitab-admin'. Each strategy's
// audience check rejects the other token type outright at signature
// verification, before any handler runs. Only setup-mfa/verify-mfa use
// AdminMfaPendingGuard (built on this strategy) — every other admin
// route uses AdminJwtGuard, which can never accept a pending token.
@Injectable()
export class AdminMfaPendingTokenStrategy extends PassportStrategy(
  Strategy,
  'admin-jwt-mfa-pending',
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
      audience: config.pendingAudience,
      issuer: config.issuer,
    });
  }

  validate(payload: AdminMfaPendingJwtPayload): AdminUser {
    return {
      id: payload.sub,
      email: payload.email,
      roleId: payload.roleId,
      stage: 'pending',
    };
  }
}
