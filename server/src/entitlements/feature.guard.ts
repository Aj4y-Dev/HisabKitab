import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { EntitlementService } from './entitlement.service';
import { REQUIRES_FEATURE_KEY } from './requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';

/**
 * Same resolve-the-workspace-owner pattern as EntitlementGuard, extended
 * to also resolve :familyId and :goalId (goal-contribution has no
 * familyId in its own URL — mirrors GoalAccessGuard's own lookup).
 * Checked against the OWNER's plan, never the caller's — a family
 * member using a feature counts against the family owner's
 * subscription.
 */
@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlementService: EntitlementService,
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(SavingsGoal)
    private readonly savingsGoalRepo: Repository<SavingsGoal>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Merged, not overridden — a method-level requirement (e.g. REPORTS
    // on one summary endpoint) adds to, rather than replaces, a
    // class-level one (e.g. FAMILY_MODULE on the whole controller).
    const features = this.reflector
      .getAllAndMerge<FeatureKey[][]>(REQUIRES_FEATURE_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
      .flat();

    if (features.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const businessId = request.params?.businessId as string | undefined;
    const familyId = request.params?.familyId as string | undefined;
    const goalId = request.params?.goalId as string | undefined;

    let accountId: string | undefined;

    if (businessId) {
      const business = await this.businessRepo.findOne({
        where: { id: businessId },
      });
      // Missing/suspended business is BusinessAccessGuard's concern —
      // let the handler 404 naturally rather than duplicating that check.
      if (!business) return true;
      accountId = business.accountId;
    } else if (familyId) {
      const family = await this.familyRepo.findOne({
        where: { id: familyId },
      });
      if (!family) return true;
      accountId = family.accountId;
    } else if (goalId) {
      const goal = await this.savingsGoalRepo.findOne({
        where: { id: goalId },
        relations: { family: true },
      });
      if (!goal) return true;
      accountId = goal.family.accountId;
    } else {
      accountId = request.user?.id;
    }

    if (!accountId) {
      return true;
    }

    for (const feature of features) {
      await this.entitlementService.assertHasFeature(accountId, feature);
    }
    return true;
  }
}
