import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Business,
  BusinessStatus,
} from 'src/businesses/entities/business.entity';
import { Staff, StaffStatus } from 'src/staff/entities/staff.entity';
import { throwWorkspaceSuspended } from './workspace-suspended.util';

/**
 * Shared ownership check used by every guard in this module.
 * BusinessAccessGuard calls this with a :businessId route param directly;
 * StaffAccessGuard resolves :staffId to its businessId first, then calls
 * the same check — so there's exactly one place that defines "does this
 * user have access to this business".
 */
@Injectable()
export class BusinessAccessService {
  constructor(
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
  ) {}

  /**
   * Returns the caller's role ('OWNER' or the staff member's role string)
   * plus their staffId (null for the OWNER) if the user has access to the
   * business; throws NotFoundException if the business doesn't exist, or
   * ForbiddenException if the user has no relationship to it. staffId is
   * what PermissionGuard uses to look up granted Permission rows.
   */
  async assertAccess(
    businessId: string,
    userId: string,
  ): Promise<{ role: string; staffId: string | null }> {
    const business = await this.businessRepo.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Phase 2 account status guard: a suspended business is locked out
    // for every caller — owner and staff alike. Checked here (not a
    // separate guard) because this is the one place every
    // businesses/:businessId route already loads the Business row;
    // see BusinessAccessGuard's own comment for the full list of what
    // routes through here. Message is deliberately generic — see
    // throwWorkspaceSuspended's own comment for why.
    if (business.status === BusinessStatus.SUSPENDED) {
      throwWorkspaceSuspended('business');
    }

    if (business.accountId === userId) {
      return { role: 'OWNER', staffId: null };
    }

    const staff = await this.staffRepo.findOne({
      where: {
        businessId,
        accountId: userId,
        status: StaffStatus.ACTIVE,
      },
    });

    if (!staff) {
      throw new ForbiddenException('You do not have access to this business');
    }

    return { role: staff.role ?? 'STAFF', staffId: staff.id };
  }
}
