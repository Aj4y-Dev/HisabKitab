import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { Staff } from 'src/staff/entities/staff.entity';
import { BusinessAccessService } from './business-access.service';

/**
 * Applied to controllers nested under `staff/:staffId/...` (e.g.
 * permissions) instead of `businesses/:businessId/...` — there's no
 * businessId in the URL here, so BusinessAccessGuard can't key off it
 * directly. This resolves :staffId to the business it belongs to first,
 * then runs the same ownership check via BusinessAccessService.
 *
 * On success, stashes `request.businessRole`/`request.staffId` the same
 * way BusinessAccessGuard does, so @RequireBusinessRole(...)/
 * @RequiresPermission(...) work unchanged on routes guarded by either.
 */
@Injectable()
export class StaffAccessGuard implements CanActivate {
  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    private readonly businessAccessService: BusinessAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const staffId = request.params?.staffId as string | undefined;
    const user = request.user;

    if (!staffId) {
      return true;
    }

    if (!user?.id) {
      throw new ForbiddenException('Not authenticated');
    }

    const staff = await this.staffRepo.findOne({ where: { id: staffId } });

    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }

    // Note: this is the CALLER's own staffId (if they're staff themselves,
    // e.g. an ADMIN managing another staff member's permissions) — not
    // necessarily the :staffId route param, which names the staff member
    // being acted ON.
    const { role, staffId: callerStaffId } =
      await this.businessAccessService.assertAccess(staff.businessId, user.id);
    request.businessRole = role;
    request.staffId = callerStaffId;
    return true;
  }
}
