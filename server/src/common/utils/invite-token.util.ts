import * as crypto from 'crypto';

export const INVITE_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function generateInviteToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashInviteToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function buildInviteAcceptUrl(rawToken: string): string {
  return `${process.env.FRONTEND_URL}/invite/${rawToken}`;
}
