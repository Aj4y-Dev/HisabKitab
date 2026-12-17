import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Business, BusinessStatus } from './entities/business.entity';
import { Staff, StaffStatus } from 'src/staff/entities/staff.entity';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { throwWorkspaceSuspended } from 'src/common/access-control/workspace-suspended.util';

export type BusinessWithMyRole = Business & { myRole: string };

@Injectable()
export class BusinessService {
  constructor(
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
  ) {}

  async create(accountId: string, dto: CreateBusinessDto): Promise<Business> {
    const business = this.businessRepo.create({
      ...dto,
      accountId,
    });
    return this.businessRepo.save(business);
  }

  /**
   * backend-gaps.md #39: the owned list plus every business the caller
   * is an ACTIVE staff member of — previously only owned businesses
   * were ever returned, so a staff member had no way to see a business
   * they work at in their own "my workspaces" list. `myRole` mirrors
   * BusinessAccessGuard's own `request.businessRole` convention
   * exactly ('OWNER', or the staff member's own role string).
   */
  async findAll(accountId: string): Promise<BusinessWithMyRole[]> {
    const owned = await this.businessRepo.find({
      where: { accountId },
      order: { createdAt: 'DESC' },
    });
    const ownedIds = new Set(owned.map((b) => b.id));

    const staffRows = await this.staffRepo.find({
      where: { accountId, status: StaffStatus.ACTIVE },
    });
    const staffBusinessIds = [
      ...new Set(staffRows.map((s) => s.businessId)),
    ].filter((id) => !ownedIds.has(id));
    const roleByBusinessId = new Map(
      staffRows.map((s) => [s.businessId, s.role ?? 'STAFF']),
    );
    const staffBusinesses = staffBusinessIds.length
      ? await this.businessRepo.find({ where: { id: In(staffBusinessIds) } })
      : [];

    const rows: BusinessWithMyRole[] = [
      ...owned.map((b) => ({ ...b, myRole: 'OWNER' })),
      ...staffBusinesses.map((b) => ({
        ...b,
        myRole: roleByBusinessId.get(b.id) ?? 'STAFF',
      })),
    ];
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return rows;
  }

  async findOne(id: string, accountId: string): Promise<Business> {
    const business = await this.businessRepo.findOne({
      where: { id, accountId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Phase 2 account status guard. This was initially only added to
    // BusinessAccessService (which guards businesses/:businessId/...
    // sub-resources) — this top-level businesses/:id CRUD controller
    // turned out to have its own separate findOne() that bypassed it
    // entirely, confirmed by a live suspend-then-GET smoke test
    // returning 200 with the full business body. Fixed here too.
    if (business.status === BusinessStatus.SUSPENDED) {
      throwWorkspaceSuspended('business');
    }

    return business;
  }

  async update(
    id: string,
    accountId: string,
    dto: UpdateBusinessDto,
  ): Promise<Business> {
    const business = await this.findOne(id, accountId);
    Object.assign(business, dto);
    return this.businessRepo.save(business);
  }

  async remove(id: string, accountId: string): Promise<void> {
    const business = await this.findOne(id, accountId);
    await this.businessRepo.remove(business);
  }

  async updateStatus(
    id: string,
    accountId: string,
    status: BusinessStatus,
  ): Promise<Business> {
    const business = await this.findOne(id, accountId);
    business.status = status;
    return this.businessRepo.save(business);
  }

  /**
   * backend-gaps.md #39: self-service "leave this business" for a
   * non-owner. `businessRole`/`staffId` are exactly what
   * BusinessAccessGuard already resolved and stashed on the request
   * for this same :id — reused rather than re-queried, same
   * convention `@RequireBusinessRole`-style checks follow. The owner
   * can never leave their own business (there's no transfer-ownership
   * feature to hand it to someone else first; delete the business
   * instead). Removing the Staff row is the same hard delete
   * StaffService.remove() already does for an owner-initiated removal
   * — "leave" is just the self-service trigger for the identical
   * action, not a new removal semantic.
   */
  async leave(
    businessId: string,
    businessRole: string,
    staffId: string | null,
  ): Promise<void> {
    if (businessRole === 'OWNER' || !staffId) {
      throw new BadRequestException(
        'The owner cannot leave their own business — delete it instead.',
      );
    }

    await this.staffRepo.delete({ id: staffId, businessId });
  }
}
