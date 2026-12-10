import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { PlanEntitlement } from 'src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from 'src/plans/entities/plan-feature.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { ResourceType, FeatureKey } from 'src/plans/enums';
import { PlansService } from 'src/plans/plans.service';
import { PlanType } from 'src/subscription/enums';

export interface UsageVsLimit {
  resource: ResourceType;
  limit: number | null;
  used: number;
}

/**
 * BUSINESS/FAMILY/PRODUCT/INVOICE_MONTHLY are account-total (summed
 * across every business/family the account owns). STAFF is the one
 * exception — per Phase 3's decision, it's checked per BUSINESS: "5
 * staff" means 5 staff at that one shop, not 5 total across every shop
 * the account owns. Every method below takes an optional `businessId`
 * that only STAFF actually uses; the others ignore it.
 */
@Injectable()
export class EntitlementService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(PlanEntitlement)
    private readonly entitlementRepo: Repository<PlanEntitlement>,
    @InjectRepository(PlanFeature)
    private readonly featureRepo: Repository<PlanFeature>,
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    private readonly plansService: PlansService,
  ) {}

  async countUsage(
    accountId: string,
    resource: ResourceType,
    businessId?: string,
  ): Promise<number> {
    switch (resource) {
      case ResourceType.BUSINESS:
        return this.businessRepo.count({ where: { accountId } });
      case ResourceType.FAMILY:
        return this.familyRepo.count({ where: { accountId } });
      case ResourceType.STAFF:
        if (businessId) {
          return this.staffRepo.count({ where: { businessId } });
        }
        // No specific business in context (e.g. the account-level
        // GET /subscription/me summary) — report the busiest single
        // business, since that's the number that would actually trigger
        // a 403 on any of them. 0 if the account owns no businesses.
        return this.maxStaffAcrossBusinesses(accountId);
      case ResourceType.PRODUCT:
        return this.productRepo
          .createQueryBuilder('product')
          .innerJoin('product.business', 'business')
          .where('business.account_id = :accountId', { accountId })
          .getCount();
      case ResourceType.INVOICE_MONTHLY: {
        const now = new Date();
        const startOfMonth = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
        );
        return this.invoiceRepo
          .createQueryBuilder('invoice')
          .innerJoin('invoice.business', 'business')
          .where('business.account_id = :accountId', { accountId })
          .andWhere('invoice.created_at >= :startOfMonth', { startOfMonth })
          .getCount();
      }
    }
  }

  private async maxStaffAcrossBusinesses(accountId: string): Promise<number> {
    const row = await this.staffRepo
      .createQueryBuilder('staff')
      .innerJoin('staff.business', 'business')
      .where('business.account_id = :accountId', { accountId })
      .select('staff.business_id', 'businessId')
      .addSelect('COUNT(*)', 'cnt')
      .groupBy('staff.business_id')
      .orderBy('cnt', 'DESC')
      .limit(1)
      .getRawOne<{ cnt: string }>();
    return row ? Number(row.cnt) : 0;
  }

  /**
   * The plan that actually applies right now — NOT necessarily
   * subscription.planId. An expired subscription (expiresAt in the
   * past) falls back to Free immediately, computed live on every check,
   * not by a scheduled job flipping planId in the DB. Existing data is
   * never touched by this — it only affects what NEW creates/features
   * are allowed going forward (see assertWithinLimit/assertHasFeature).
   */
  private async getEffectivePlan(
    accountId: string,
  ): Promise<{ planId: string; expired: boolean; subscription: Subscription }> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { accountId },
      order: { createdAt: 'DESC' },
    });

    if (!subscription) {
      // Every account gets a trial subscription on signup completion
      // (see AuthService.setPassword) — reaching here means that never
      // happened. Fail closed rather than silently allowing unlimited
      // usage; scripts/backfill-subscriptions.ts fixes any pre-existing
      // account missing one.
      throw new ForbiddenException({
        message: 'No active subscription found for this account.',
        code: 'NO_SUBSCRIPTION',
      });
    }

    const expired = subscription.expiresAt.getTime() < Date.now();
    if (!expired) {
      return { planId: subscription.planId, expired: false, subscription };
    }

    // A scheduled downgrade (Phase 4 payment fix #6) takes effect right
    // here, the instant the paid-for period actually ends — the
    // account chose this plan, so it's the real effective plan, not an
    // expiry fallback (hence expired: false below). Computed live, same
    // as the Free fallback below it — nothing writes pendingPlanId back
    // into planId yet; a future Phase 7 job can do that for real.
    if (subscription.pendingPlanId) {
      return {
        planId: subscription.pendingPlanId,
        expired: false,
        subscription,
      };
    }

    const freePlan = await this.plansService.findByType(PlanType.FREE);
    return { planId: freePlan.id, expired: true, subscription };
  }

  /** The entitlement row (limit) for this account's EFFECTIVE plan + resource. */
  private async getLimit(
    accountId: string,
    resource: ResourceType,
  ): Promise<{
    limit: number | null;
    subscription: Subscription;
    expired: boolean;
  }> {
    const { planId, expired, subscription } =
      await this.getEffectivePlan(accountId);

    const entitlement = await this.entitlementRepo.findOne({
      where: { planId, resource },
    });

    return { limit: entitlement?.limit ?? null, subscription, expired };
  }

  /** Throws FEATURE_NOT_IN_PLAN if the account's effective plan doesn't have this feature. */
  async assertHasFeature(
    accountId: string,
    feature: FeatureKey,
  ): Promise<void> {
    const { planId, expired } = await this.getEffectivePlan(accountId);

    const planFeature = await this.featureRepo.findOne({
      where: { planId, feature },
    });

    // A missing row is treated the same as an explicit enabled:false —
    // fail closed rather than silently allowing an unseeded feature.
    if (!planFeature?.enabled) {
      throw new ForbiddenException({
        message: expired
          ? `Your plan has expired and the Free plan doesn't include this feature. Renew or upgrade to use it.`
          : `This feature isn't included in your current plan.`,
        code: 'FEATURE_NOT_IN_PLAN',
        feature,
        planExpired: expired,
      });
    }
  }

  /** Throws PLAN_LIMIT_REACHED if the account is already at (or over) its limit. */
  async assertWithinLimit(
    accountId: string,
    resource: ResourceType,
    businessId?: string,
  ): Promise<void> {
    const { limit, expired } = await this.getLimit(accountId, resource);

    if (limit === null) {
      return; // unlimited
    }

    const used = await this.countUsage(accountId, resource, businessId);

    if (used >= limit) {
      throw new ForbiddenException({
        message: expired
          ? `Your plan has expired and you're now on the Free plan's limit for ${resource} (${limit}). Renew or upgrade to add more.`
          : `You've reached your plan's limit for ${resource} (${limit}). Upgrade your plan to add more.`,
        code: 'PLAN_LIMIT_REACHED',
        resource,
        limit,
        used,
        planExpired: expired,
      });
    }
  }

  /** Usage vs. limit for every resource — backs GET /subscription/me. */
  async getUsageSummary(accountId: string): Promise<UsageVsLimit[]> {
    const summaries: UsageVsLimit[] = [];
    for (const resource of Object.values(ResourceType)) {
      const { limit } = await this.getLimit(accountId, resource);
      const used = await this.countUsage(accountId, resource);
      summaries.push({ resource, limit, used });
    }
    return summaries;
  }

  /**
   * Every FeatureKey -> whether the account's EFFECTIVE plan has it,
   * for GET /subscription/me (backend-gaps.md #17) — lets the UI show/
   * hide a feature proactively instead of only discovering a lock by
   * trying the action and catching the resulting 403 FEATURE_NOT_IN_PLAN.
   */
  async getFeatures(accountId: string): Promise<Record<FeatureKey, boolean>> {
    const { planId } = await this.getEffectivePlan(accountId);
    const rows = await this.featureRepo.find({ where: { planId } });
    const enabledByFeature = new Map(rows.map((row) => [row.feature, row.enabled]));

    const features = {} as Record<FeatureKey, boolean>;
    for (const key of Object.values(FeatureKey)) {
      features[key] = enabledByFeature.get(key) ?? false;
    }
    return features;
  }

  /** Whether the account's EFFECTIVE (post-expiry-fallback) plan is expired. */
  async isPlanExpired(accountId: string): Promise<boolean> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { accountId },
      order: { createdAt: 'DESC' },
    });
    if (!subscription) return false;
    return subscription.expiresAt.getTime() < Date.now();
  }
}
