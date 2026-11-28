import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Staff, StaffStatus } from 'src/staff/entities/staff.entity';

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
   * Returns 'OWNER' or the staff member's role string if the user has
   * access to the business; throws NotFoundException if the business
   * doesn't exist, or ForbiddenException if the user has no relationship
   * to it.
   */
  async assertAccess(businessId: string, userId: string): Promise<string> {
    const business = await this.businessRepo.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    if (business.accountId === userId) {
      return 'OWNER';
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

    return staff.role ?? 'STAFF';
  }
}
