import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { IAuthModuleOptions } from '@nestjs/passport';

@Injectable()
export class AdminRefreshGuard extends AuthGuard('admin-jwt-refresh') {
  getAuthenticateOptions(_context: ExecutionContext): IAuthModuleOptions {
    return { property: 'adminRefreshUser' };
  }
}
