import * as crypto from 'crypto';

export function generateForgetToken(): string {
  return crypto.randomBytes(32).toString('hex');
}
