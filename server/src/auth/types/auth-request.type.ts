import type { Request } from 'express';

export interface AuthRequest extends Request {
  user: {
    userId: string;
    refreshToken: string;
  };
}
