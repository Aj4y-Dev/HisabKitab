import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { PlanEntitlement } from 'src/plans/entities/plan-entitlement.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { ResourceType } from 'src/plans/enums';

export interface UsageVsLimit {
  resource: ResourceType;
  limit: number | null;
  used: number;
}

/**
 * All five resources are account-total, not per-business — a plan's
 * "5 staff" means 5 staff across every business the account owns, not 5
 * per shop. Keeps this service and the GET /subscription/me summary
 * consistent: one usage number per resource per account.
 */
@Injectable()
export class EntitlementService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(PlanEntitlement)
    private readonly entitlementRepo: Repository<PlanEntitlement>,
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
  ) {}

  async countUsage(accountId: string, resource: ResourceType): Promise<number> {
    switch (resource) {
      case ResourceType.BUSINESS:
        return this.businessRepo.count({ where: { accountId } });
      case ResourceType.FAMILY:
        return this.familyRepo.count({ where: { accountId } });
      case ResourceType.STAFF:
        return this.staffRepo
          .createQueryBuilder('staff')
          .innerJoin('staff.business', 'business')
          .where('business.account_id = :accountId', { accountId })
          .getCount();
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

  /** The entitlement row (limit) for this account's current plan + resource. */
  private async getLimit(
    accountId: string,
    resource: ResourceType,
  ): Promise<{ limit: number | null; subscription: Subscription }> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { accountId },
      order: { createdAt: 'DESC' },
    });

    if (!subscription) {
      // Every account gets a trial subscription on signup completion
      // (see AuthService.setPassword) — reaching here means that never
      // happened (e.g. a pre-existing account from before this phase).
      // Fail closed rather than silently allowing unlimited usage.
      throw new ForbiddenException({
        message: 'No active subscription found for this account.',
        code: 'NO_SUBSCRIPTION',
      });
    }

    const entitlement = await this.entitlementRepo.findOne({
      where: { planId: subscription.planId, resource },
    });

    return { limit: entitlement?.limit ?? null, subscription };
  }

  /** Throws PLAN_LIMIT_REACHED if the account is already at (or over) its limit. */
  async assertWithinLimit(
    accountId: string,
    resource: ResourceType,
  ): Promise<void> {
    const { limit } = await this.getLimit(accountId, resource);

    if (limit === null) {
      return; // unlimited
    }

    const used = await this.countUsage(accountId, resource);

    if (used >= limit) {
      throw new ForbiddenException({
        message: `You've reached your plan's limit for ${resource} (${limit}). Upgrade your plan to add more.`,
        code: 'PLAN_LIMIT_REACHED',
        resource,
        limit,
        used,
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
}
