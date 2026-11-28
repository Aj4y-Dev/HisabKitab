import type { Request } from 'express';
import type { AuthUser } from './auth-user.type';

export interface AuthRequest extends Request {
  user: AuthUser & {
    refreshToken: string;
  };
}
