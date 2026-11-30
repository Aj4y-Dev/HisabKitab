import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  Business,
  BusinessStatus,
} from 'src/businesses/entities/business.entity';
import { Family, FamilyStatus } from 'src/families/entities/family.entity';
import { User } from 'src/auth/entities/auth.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { AdminWorkspaceQueryDto } from './dto/admin-workspace-query.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

export interface OwnerInfo {
  id: string;
  email: string | null;
  fullName: string | null;
  plan: string | null;
}

@Injectable()
export class AdminWorkspacesService {
  constructor(
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
  ) {}

  /** One batched lookup for every owner in a page of results — never N+1. */
  private async ownersByAccountId(
    accountIds: string[],
  ): Promise<Map<string, OwnerInfo>> {
    if (accountIds.length === 0) {
      return new Map();
    }
    const users = await this.userRepo.find({
      where: { id: In(accountIds) },
    });
    const subs = await this.subscriptionRepo.find({
      where: { accountId: In(accountIds) },
      relations: { plan: true },
    });
    const planByAccount = new Map(subs.map((s) => [s.accountId, s.plan.type]));
    return new Map(
      users.map((u) => [
        u.id,
        {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          plan: planByAccount.get(u.id) ?? null,
        },
      ]),
    );
  }

  private async countsByKey<T extends { id: string }>(
    repo: Repository<T>,
    column: string,
    ids: string[],
  ): Promise<Map<string, number>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await repo
      .createQueryBuilder('t')
      .select(`t.${column}`, 'key')
      .addSelect('COUNT(*)', 'cnt')
      .where(`t.${column} IN (:...ids)`, { ids })
      .groupBy(`t.${column}`)
      .getRawMany<{ key: string; cnt: string }>();
    return new Map(rows.map((r) => [r.key, Number(r.cnt)]));
  }

  async listBusinesses(
    query: AdminWorkspaceQueryDto,
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const { page, limit, search, status, from, to } = query;
    const qb = this.businessRepo.createQueryBuilder('business');
    if (search) {
      qb.andWhere('business.name ILIKE :search', { search: `%${search}%` });
    }
    if (status) {
      qb.andWhere('business.status = :status', { status });
    }
    if (from) {
      qb.andWhere('business.createdAt >= :from', { from });
    }
    if (to) {
      qb.andWhere('business.createdAt <= :to', { to });
    }
    qb.orderBy('business.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const ids = rows.map((r) => r.id);
    const accountIds = [...new Set(rows.map((r) => r.accountId))];

    const [owners, staffCounts, productCounts, invoiceCounts] =
      await Promise.all([
        this.ownersByAccountId(accountIds),
        this.countsByKey(this.staffRepo, 'businessId', ids),
        this.countsByKey(this.productRepo, 'businessId', ids),
        this.countsByKey(this.invoiceRepo, 'businessId', ids),
      ]);

    const data = rows.map((b) => ({
      id: b.id,
      name: b.name,
      status: b.status,
      createdAt: b.createdAt,
      owner: owners.get(b.accountId) ?? null,
      counts: {
        staff: staffCounts.get(b.id) ?? 0,
        products: productCounts.get(b.id) ?? 0,
        invoices: invoiceCounts.get(b.id) ?? 0,
      },
    }));
    return paginate(data, total, page, limit);
  }

  async findBusinessDetail(id: string) {
    const business = await this.businessRepo.findOne({ where: { id } });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    const [owners, staffCounts, productCounts, invoiceCounts] =
      await Promise.all([
        this.ownersByAccountId([business.accountId]),
        this.countsByKey(this.staffRepo, 'businessId', [id]),
        this.countsByKey(this.productRepo, 'businessId', [id]),
        this.countsByKey(this.invoiceRepo, 'businessId', [id]),
      ]);

    return {
      id: business.id,
      name: business.name,
      status: business.status,
      industry: business.industry,
      currency: business.currency,
      timezone: business.timezone,
      suspendedAt: business.suspendedAt,
      suspendedReason: business.suspendedReason,
      createdAt: business.createdAt,
      owner: owners.get(business.accountId) ?? null,
      counts: {
        staff: staffCounts.get(id) ?? 0,
        products: productCounts.get(id) ?? 0,
        invoices: invoiceCounts.get(id) ?? 0,
      },
    };
  }

  async listFamilies(
    query: AdminWorkspaceQueryDto,
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const { page, limit, search, status, from, to } = query;
    const qb = this.familyRepo.createQueryBuilder('family');
    if (search) {
      qb.andWhere('family.name ILIKE :search', { search: `%${search}%` });
    }
    if (status) {
      qb.andWhere('family.status = :status', { status });
    }
    if (from) {
      qb.andWhere('family.createdAt >= :from', { from });
    }
    if (to) {
      qb.andWhere('family.createdAt <= :to', { to });
    }
    qb.orderBy('family.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const ids = rows.map((r) => r.id);
    const accountIds = [...new Set(rows.map((r) => r.accountId))];

    const [owners, memberCounts] = await Promise.all([
      this.ownersByAccountId(accountIds),
      ids.length === 0
        ? Promise.resolve(new Map<string, number>())
        : this.familyMemberRepo
            .createQueryBuilder('m')
            .select('m.family_id', 'key')
            .addSelect('COUNT(*)', 'cnt')
            .where('m.family_id IN (:...ids)', { ids })
            .groupBy('m.family_id')
            .getRawMany<{ key: string; cnt: string }>()
            .then((r) => new Map(r.map((row) => [row.key, Number(row.cnt)]))),
    ]);

    const data = rows.map((f) => ({
      id: f.id,
      name: f.name,
      status: f.status,
      createdAt: f.createdAt,
      owner: owners.get(f.accountId) ?? null,
      counts: { members: memberCounts.get(f.id) ?? 0 },
    }));
    return paginate(data, total, page, limit);
  }

  async findFamilyDetail(id: string) {
    const family = await this.familyRepo.findOne({ where: { id } });
    if (!family) {
      throw new NotFoundException('Family not found');
    }
    const [owners, memberCountRows] = await Promise.all([
      this.ownersByAccountId([family.accountId]),
      this.familyMemberRepo.count({ where: { family_id: id } }),
    ]);

    return {
      id: family.id,
      name: family.name,
      status: family.status,
      country: family.country,
      currency: family.currency,
      privacyMode: family.privacyMode,
      suspendedAt: family.suspendedAt,
      suspendedReason: family.suspendedReason,
      createdAt: family.createdAt,
      owner: owners.get(family.accountId) ?? null,
      counts: { members: memberCountRows },
    };
  }

  async suspendBusiness(
    id: string,
    adminId: string,
    reason: string | null,
  ): Promise<Business> {
    const business = await this.businessRepo.findOne({ where: { id } });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    business.status = BusinessStatus.SUSPENDED;
    business.suspendedAt = new Date();
    business.suspendedReason = reason;
    business.suspendedBy = adminId;
    return this.businessRepo.save(business);
  }

  async reactivateBusiness(id: string): Promise<Business> {
    const business = await this.businessRepo.findOne({ where: { id } });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    business.status = BusinessStatus.ACTIVE;
    business.suspendedAt = null;
    business.suspendedReason = null;
    business.suspendedBy = null;
    return this.businessRepo.save(business);
  }

  async suspendFamily(
    id: string,
    adminId: string,
    reason: string | null,
  ): Promise<Family> {
    const family = await this.familyRepo.findOne({ where: { id } });
    if (!family) {
      throw new NotFoundException('Family not found');
    }
    family.status = FamilyStatus.SUSPENDED;
    family.suspendedAt = new Date();
    family.suspendedReason = reason;
    family.suspendedBy = adminId;
    return this.familyRepo.save(family);
  }

  async reactivateFamily(id: string): Promise<Family> {
    const family = await this.familyRepo.findOne({ where: { id } });
    if (!family) {
      throw new NotFoundException('Family not found');
    }
    family.status = FamilyStatus.ACTIVE;
    family.suspendedAt = null;
    family.suspendedReason = null;
    family.suspendedBy = null;
    return this.familyRepo.save(family);
  }
}
