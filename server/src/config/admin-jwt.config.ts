import { registerAs } from '@nestjs/config';
import type { StringValue } from 'ms';

// Deliberately separate from config/jwt.config.ts — different secrets,
// different audience, different lifetimes. An admin token must never be
// mintable or verifiable with the tenant config and vice versa.
export default registerAs('adminJwt', () => {
  const accessSecret = process.env.ADMIN_JWT_ACCESS_SECRET;
  const refreshSecret = process.env.ADMIN_JWT_REFRESH_SECRET;
  const accessExpiresIn = (process.env.ADMIN_JWT_ACCESS_EXPIRES_IN ??
    '15m') as StringValue;
  const refreshExpiresIn = (process.env.ADMIN_JWT_REFRESH_EXPIRES_IN ??
    '7d') as StringValue;
  const idleTimeoutMinutes = Number(
    process.env.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES ?? '30',
  );

  if (!accessSecret || !refreshSecret) {
    throw new Error('ADMIN_JWT environment variables are missing.');
  }

  return {
    accessSecret,
    refreshSecret,
    accessExpiresIn,
    refreshExpiresIn,
    idleTimeoutMinutes,
    audience: 'hisabkitab-admin',
    // Separate audience for the pre-MFA "pending" token (step 1 of
    // login). A token minted with this audience fails signature-level
    // verification against the regular 'admin-jwt-access' strategy (its
    // audience check rejects it outright) and vice versa — so a pending
    // token physically cannot be replayed against any route except
    // setup-mfa/verify-mfa (the only routes using the matching
    // 'admin-jwt-mfa-pending' strategy), and a real session token can't
    // be used to skip MFA on those two routes either.
    pendingAudience: 'admin-mfa-pending',
    issuer: 'hisabkitab-admin-api',
  };
});
