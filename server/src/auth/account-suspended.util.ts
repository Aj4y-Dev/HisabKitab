import { ForbiddenException } from '@nestjs/common';

/**
 * Shared by login() and AccountStatusService — same generic-message +
 * stable-code shape as throwWorkspaceSuspended
 * (src/common/access-control/workspace-suspended.util.ts), so the
 * frontend branches on one `code` convention everywhere. The admin's
 * internal suspension reason never reaches this — see User.suspendedReason.
 */
export function throwAccountSuspended(): never {
  throw new ForbiddenException({
    message: 'This account has been suspended. Contact support.',
    code: 'ACCOUNT_SUSPENDED',
  });
}
