import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import type { AuditableRequest } from 'src/admin-audit/types/auditable-request.type';
import { User } from 'src/auth/entities/auth.entity';
import { AccountSession } from 'src/auth/entities/account-session.entity';
import {
  Business,
  BusinessStatus,
} from 'src/businesses/entities/business.entity';
import { Family, FamilyStatus } from 'src/families/entities/family.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { SubscriptionEvent } from 'src/subscription/entities/subscription-event.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { AuthService } from 'src/auth/auth.service';
import { EntitlementService } from 'src/entitlements/entitlement.service';
import { NotificationsService } from 'src/notifications/notifications.service';
import {
  SYSTEM_ACTOR_ID,
  SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
} from 'src/common/constants/system-actor.const';
import { getAccountPurgeDays } from 'src/jobs/account-purge.config';
import { suspendOwnedWorkspacesAndNotify } from 'src/common/utils/suspend-owned-workspaces.util';
import {
  AdminAccountQueryDto,
  AdminAccountStatusFilter,
} from './dto/admin-account-query.dto';
import { paginate } from 'src/common/pagination/paginated-result.interface';

/**
 * The account's point-in-time status, computed rather than stored — a
 * deleted account is always also suspended at the DB level (see
 * softDelete), so deletedAt must be checked first. Mirrors
 * AdminAccountStatusFilter's own values so a before/after audit
 * snapshot's `status` is directly comparable to the `?status=` list
 * filter.
 */
function accountStatus(
  user: Pick<User, 'suspendedAt' | 'deletedAt'>,
): AdminAccountStatusFilter {
  if (user.deletedAt) {
    return AdminAccountStatusFilter.DELETED;
  }
  if (user.suspendedAt) {
    return AdminAccountStatusFilter.SUSPENDED;
  }
  return AdminAccountStatusFilter.ACTIVE;
}

/**
 * Deliberately NOT the full User row — an audit before/after diff only
 * needs the fields this module's mutations actually change, and keeping
 * email/phone/fullName out of it is the "redacted" half of "load the
 * entity before the action, redacted" (gap: admin audit before was
 * always null). redactSensitive() in AdminAuditService.log() still runs
 * on top of this as a second, generic layer.
 */
function accountAuditSnapshot(user: User): Record<string, unknown> {
  return {
    id: user.id,
    status: accountStatus(user),
    suspendedReason: user.suspendedReason,
    deletedReason: user.deletedReason,
  };
}

@Injectable()
export class AdminAccountsService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(AccountSession)
    private readonly sessionRepo: Repository<AccountSession>,
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionEvent)
    private readonly eventRepo: Repository<SubscriptionEvent>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
    private readonly authService: AuthService,
    private readonly entitlementService: EntitlementService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /** One grouped count query — never N+1 across a page/account's rows. */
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

  /**
   * Suspending an account must take effect immediately, not just on the
   * next token refresh — revoking every active session here is what lets
   * AccountStatusGuard's ~30s cache window (rather than the access
   * token's full expiry) be the actual upper bound before this account
   * is locked out everywhere.
   */
  async suspendAccount(
    id: string,
    adminId: string,
    reason: string,
    req?: AuditableRequest,
  ): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }
    if (req) {
      req.auditBefore = accountAuditSnapshot(user);
    }

    user.suspendedAt = new Date();
    user.suspendedReason = reason;
    user.suspendedBy = adminId;
    await this.userRepo.save(user);

    await this.sessionRepo.update(
      { userId: id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    if (req) {
      req.auditAfter = accountAuditSnapshot(user);
    }
    return user;
  }

  async reactivateAccount(id: string, req?: AuditableRequest): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }
    if (req) {
      req.auditBefore = accountAuditSnapshot(user);
    }

    user.suspendedAt = null;
    user.suspendedReason = null;
    user.suspendedBy = null;
    const saved = await this.userRepo.save(user);

    if (req) {
      req.auditAfter = accountAuditSnapshot(saved);
    }
    return saved;
  }

  async findAll(query: AdminAccountQueryDto) {
    const { page, limit, search, from, to, status, plan } = query;
    const qb = this.userRepo.createQueryBuilder('user');

    if (status === AdminAccountStatusFilter.DELETED) {
      qb.andWhere('user.deletedAt IS NOT NULL');
    } else if (status === AdminAccountStatusFilter.SUSPENDED) {
      qb.andWhere('user.deletedAt IS NULL').andWhere(
        'user.suspendedAt IS NOT NULL',
      );
    } else if (status === AdminAccountStatusFilter.ACTIVE) {
      qb.andWhere('user.deletedAt IS NULL').andWhere(
        'user.suspendedAt IS NULL',
      );
    } else {
      // Default: never show soft-deleted accounts unless explicitly
      // asked for via status=deleted.
      qb.andWhere('user.deletedAt IS NULL');
    }

    if (search) {
      qb.andWhere(
        '(user.email ILIKE :search OR user.phone ILIKE :search OR user.fullName ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (from) {
      qb.andWhere('user.createdAt >= :from', { from });
    }
    if (to) {
      qb.andWhere('user.createdAt <= :to', { to });
    }
    if (plan) {
      qb.innerJoin(Subscription, 'sub', 'sub.accountId = user.id').innerJoin(
        'sub.plan',
        'plan',
        'plan.type = :plan',
        { plan },
      );
    }

    qb.orderBy('user.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const data = rows.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      isActive: u.isActive,
      registrationStatus: u.registrationStatus,
      suspendedAt: u.suspendedAt,
      deletedAt: u.deletedAt,
      lastLoginAt: u.lastLoginAt ?? null,
      createdAt: u.createdAt,
    }));
    return paginate(data, total, page, limit);
  }

  async findOne(id: string) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }

    // Counts only — never the underlying financial records (invoices,
    // khata entries, customers, family income/expense/loans). See the
    // dedicated privacy-rule scan test in
    // test/admin-privacy-rule.e2e-spec.ts.
    const businessRows = await this.businessRepo.find({
      where: { accountId: id },
    });
    const businessIds = businessRows.map((b) => b.id);
    const staffCounts = await this.countsByKey(
      this.staffRepo,
      'businessId',
      businessIds,
    );
    const productCounts = await this.countsByKey(
      this.productRepo,
      'businessId',
      businessIds,
    );
    const businesses = businessRows.map((b) => ({
      id: b.id,
      name: b.name,
      status: b.status,
      staffCount: staffCounts.get(b.id) ?? 0,
      productCount: productCounts.get(b.id) ?? 0,
    }));

    const families = await this.familyRepo.find({ where: { accountId: id } });

    const subscription = await this.subscriptionRepo.findOne({
      where: { accountId: id },
      order: { createdAt: 'DESC' },
      relations: { plan: true },
    });

    const subscriptionEvents = subscription
      ? await this.eventRepo.find({
          where: { subscriptionId: subscription.id },
          order: { createdAt: 'DESC' },
          take: 20,
        })
      : [];

    const usage = await this.entitlementService.getUsageSummary(id);

    const sessions = await this.sessionRepo.find({
      where: { userId: id, revokedAt: IsNull() },
      order: { lastActiveAt: 'DESC' },
    });

    const recentSecurityEvents = await this.auditLogRepo.find({
      where: { actorId: id },
      order: { createdAt: 'DESC' },
      take: 20,
    });

    return {
      profile: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        isVerified: user.isVerified,
        isActive: user.isActive,
        registrationStatus: user.registrationStatus,
        suspendedAt: user.suspendedAt,
        suspendedReason: user.suspendedReason,
        deletedAt: user.deletedAt,
        deletedReason: user.deletedReason,
        lastLoginAt: user.lastLoginAt ?? null,
        createdAt: user.createdAt,
      },
      businesses,
      families: families.map((f) => ({
        id: f.id,
        name: f.name,
        status: f.status,
      })),
      subscription: subscription
        ? {
            id: subscription.id,
            plan: {
              id: subscription.plan.id,
              type: subscription.plan.type,
              name: subscription.plan.name,
            },
            status: subscription.status,
            billingCycle: subscription.billingCycle,
            startsAt: subscription.startsAt,
            expiresAt: subscription.expiresAt,
            pendingPlanId: subscription.pendingPlanId,
          }
        : null,
      subscriptionEvents,
      usage,
      sessions: sessions.map((s) => ({
        id: s.id,
        device: s.device,
        ipAddress: s.ipAddress,
        lastActiveAt: s.lastActiveAt,
        createdAt: s.createdAt,
      })),
      recentSecurityEvents: recentSecurityEvents.map((e) => ({
        action: e.action,
        ipAddress: e.ipAddress,
        deviceInfo: e.deviceInfo,
        createdAt: e.createdAt,
      })),
    };
  }

  async forceLogout(id: string): Promise<{ revoked: number }> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }
    const result = await this.sessionRepo.update(
      { userId: id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    return { revoked: result.affected ?? 0 };
  }

  async sendPasswordReset(id: string): Promise<{ message: string }> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user || !user.email) {
      throw new NotFoundException('Account not found');
    }
    return this.authService.forgetPassword({ identifier: user.email });
  }

  async resendVerification(id: string): Promise<{ message: string }> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user || !user.email) {
      throw new NotFoundException('Account not found');
    }
    if (user.isVerified) {
      throw new BadRequestException('Account is already verified.');
    }
    return this.authService.resendCode({ identifier: user.email });
  }

  /**
   * Soft-delete locks the account out exactly like a non-existent one
   * (see AccountStatusService.assertActive / AuthService.login) while
   * keeping every row intact — restore is a straight reversal, nothing
   * else to reconstruct. Revokes sessions immediately for the same
   * ~30s-cutover reason as suspend.
   *
   * Also immediately suspends every business/family this account owns
   * (suspendedBy = SYSTEM_ACTOR_ID, reason = ACCOUNT_DELETED) — staff
   * and family members get the full purge-grace-period warning rather
   * than the workspace silently disappearing the moment it's
   * eventually purged. Only workspaces suspended with this exact
   * system marker are reactivated by restore (see restoreAccount) —
   * one an admin separately suspended for an unrelated reason stays
   * suspended.
   */
  async softDelete(
    id: string,
    adminId: string,
    reason: string | undefined,
    req?: AuditableRequest,
  ): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }
    if (user.deletedAt) {
      throw new BadRequestException('Account is already deleted');
    }
    if (req) {
      req.auditBefore = accountAuditSnapshot(user);
    }

    const now = new Date();
    const purgeDate = new Date(
      now.getTime() + getAccountPurgeDays() * 24 * 60 * 60 * 1000,
    );

    user.deletedAt = now;
    user.deletedReason = reason ?? null;
    user.deletedBy = adminId;
    await this.userRepo.save(user);

    await this.sessionRepo.update(
      { userId: id, revokedAt: IsNull() },
      { revokedAt: now },
    );

    await suspendOwnedWorkspacesAndNotify(
      this.workspaceSuspendDeps(),
      id,
      purgeDate,
    );

    if (req) {
      req.auditAfter = accountAuditSnapshot(user);
    }
    return user;
  }

  /** Groups the repos/service suspendOwnedWorkspacesAndNotify needs — this class and AuthService.deleteOwnAccount both call the same shared util. */
  private workspaceSuspendDeps() {
    return {
      businessRepo: this.businessRepo,
      familyRepo: this.familyRepo,
      staffRepo: this.staffRepo,
      familyMemberRepo: this.familyMemberRepo,
      userRepo: this.userRepo,
      notificationsService: this.notificationsService,
    };
  }

  /** Re-sends the same notice as soft-delete, without re-suspending anything — used by the 7-day-before-purge reminder. */
  async sendPurgeReminderNotifications(
    accountId: string,
    purgeDate: Date,
  ): Promise<void> {
    await suspendOwnedWorkspacesAndNotify(
      this.workspaceSuspendDeps(),
      accountId,
      purgeDate,
      true,
    );
  }

  async restoreAccount(id: string, req?: AuditableRequest): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }
    if (!user.deletedAt) {
      throw new BadRequestException('Account is not deleted');
    }
    if (req) {
      req.auditBefore = accountAuditSnapshot(user);
    }

    user.deletedAt = null;
    user.deletedReason = null;
    user.deletedBy = null;
    await this.userRepo.save(user);

    // Only reactivate workspaces suspended by THIS system marker — an
    // admin's own, separate suspension of the same business/family
    // (for an unrelated reason) must survive the restore untouched.
    await this.businessRepo
      .createQueryBuilder()
      .update(Business)
      .set({
        status: BusinessStatus.ACTIVE,
        suspendedAt: null,
        suspendedReason: null,
        suspendedBy: null,
      })
      .where('account_id = :id', { id })
      .andWhere('suspended_reason = :reason', {
        reason: SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
      })
      .andWhere('suspended_by = :sysId', { sysId: SYSTEM_ACTOR_ID })
      .execute();

    await this.familyRepo
      .createQueryBuilder()
      .update(Family)
      .set({
        status: FamilyStatus.ACTIVE,
        suspendedAt: null,
        suspendedReason: null,
        suspendedBy: null,
      })
      .where('account_id = :id', { id })
      .andWhere('suspended_reason = :reason', {
        reason: SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
      })
      .andWhere('suspended_by = :sysId', { sysId: SYSTEM_ACTOR_ID })
      .execute();

    if (req) {
      req.auditAfter = accountAuditSnapshot(user);
    }
    return user;
  }
}
