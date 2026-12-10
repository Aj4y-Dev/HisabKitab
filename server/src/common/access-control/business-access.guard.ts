import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { BusinessAccessService } from './business-access.service';

/**
 * Applied to every controller nested under `businesses/:businessId/...`.
 * Confirms the authenticated caller either owns the business (Business
 * .accountId === user.id) or is an ACTIVE staff member of it, before the
 * route handler runs. A businessId that doesn't exist, or that the caller
 * has no relationship to, never reaches the handler — the id param in the
 * URL can no longer be used to read/write another tenant's data.
 *
 * On success, stashes `request.businessRole` ('OWNER' or the staff role)
 * so downstream role checks (e.g. OWNER/ADMIN-only endpoints) don't need to
 * re-query Business/Staff. The actual Business/Staff lookup lives in
 * BusinessAccessService, which StaffAccessGuard also uses for routes
 * nested under staff/:staffId instead of businesses/:businessId.
 */
@Injectable()
export class BusinessAccessGuard implements CanActivate {
  constructor(private readonly businessAccessService: BusinessAccessService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    // Named route params are always strings in Express — the array variant
    // only applies to wildcard segments, which this guard never sees.
    const businessId = request.params?.businessId as string | undefined;
    const user = request.user;

    if (!businessId) {
      // This guard is only ever applied to businesses/:businessId routes —
      // if it's missing, the route is misconfigured, not unauthorized.
      return true;
    }

    if (!user?.id) {
      throw new ForbiddenException('Not authenticated');
    }

    const { role, staffId } = await this.businessAccessService.assertAccess(
      businessId,
      user.id,
    );
    request.businessRole = role;
    request.staffId = staffId;
    return true;
  }
}
