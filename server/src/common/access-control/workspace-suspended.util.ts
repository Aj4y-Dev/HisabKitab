import { ForbiddenException } from '@nestjs/common';

/**
 * Previously, BusinessAccessService/BusinessService leaked the admin's
 * internal suspension reason straight into the 403 body (e.g. "This
 * business has been suspended: suspected fraud, see ticket #4821") — an
 * internal note meant for other admins, shown verbatim to the suspended
 * tenant. This is the one place every suspension check (business, family,
 * account) throws from now on: a generic public message plus a stable
 * `code` the frontend can branch on, with the real reason staying behind
 * the admin API.
 */
export function throwWorkspaceSuspended(kind: 'business' | 'family'): never {
  throw new ForbiddenException({
    message: `This ${kind} is suspended. Contact support.`,
    code: 'WORKSPACE_SUSPENDED',
  });
}
