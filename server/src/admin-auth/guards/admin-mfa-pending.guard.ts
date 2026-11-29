import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { IAuthModuleOptions } from '@nestjs/passport';

// Applied only to setup-mfa and verify-mfa. Built on the
// 'admin-jwt-mfa-pending' strategy, whose audience check means a fully
// authenticated session token is rejected here just as reliably as a
// missing token — the two guard/strategy pairs (this one and
// AdminJwtGuard) are mutually exclusive by construction, not by a
// runtime metadata check either of them could forget.
@Injectable()
export class AdminMfaPendingGuard extends AuthGuard('admin-jwt-mfa-pending') {
  getAuthenticateOptions(_context: ExecutionContext): IAuthModuleOptions {
    return { property: 'adminUser' };
  }
}
