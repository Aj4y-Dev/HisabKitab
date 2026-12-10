import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Plan } from './entities/plan.entity';
import { PlanType } from 'src/subscription/enums';
import { ResourceType } from './enums';
import { PlanFeature } from './entities/plan-feature.entity';
import { PublicPlanDto } from './dto/public-plan.dto';

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(Plan)
    private readonly planRepo: Repository<Plan>,
    @InjectRepository(PlanFeature)
    private readonly planFeatureRepo: Repository<PlanFeature>,
  ) {}

  async findByType(type: PlanType): Promise<Plan> {
    const plan = await this.planRepo.findOne({ where: { type } });
    if (!plan) {
      throw new NotFoundException(
        `Plan '${type}' not seeded — run pnpm run seed:plans`,
      );
    }
    return plan;
  }

  async findById(id: string): Promise<Plan> {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException(`Plan '${id}' not found`);
    }
    return plan;
  }

  async findAllActive(): Promise<Plan[]> {
    return this.planRepo.find({
      where: { isActive: true },
      relations: { entitlements: true },
    });
  }

  /** GET /plans (public, no auth) — backend-gaps.md #1. */
  async getPublicPlans(): Promise<PublicPlanDto[]> {
    const plans = await this.findAllActive();
    const features = plans.length
      ? await this.planFeatureRepo.find({
          where: { planId: In(plans.map((p) => p.id)) },
        })
      : [];
    const enabledFeaturesByPlan = new Map<string, string[]>();
    for (const feature of features) {
      if (!feature.enabled) continue;
      const list = enabledFeaturesByPlan.get(feature.planId) ?? [];
      list.push(feature.feature);
      enabledFeaturesByPlan.set(feature.planId, list);
    }

    const limitFor = (plan: Plan, resource: ResourceType): number => {
      const entitlement = plan.entitlements.find((e) => e.resource === resource);
      const limit = entitlement?.limit ?? null;
      return limit === null ? -1 : limit;
    };

    // Sorted by priceMonthly so the pricing page renders cheapest-first
    // without needing its own sort.
    return [...plans]
      .sort((a, b) => Number(a.priceMonthly) - Number(b.priceMonthly))
      .map((plan) => ({
        id: plan.id,
        name: plan.name,
        slug: plan.type,
        priceMonthly: Number(plan.priceMonthly),
        priceYearly: Number(plan.priceYearly),
        entitlements: {
          maxBusinesses: limitFor(plan, ResourceType.BUSINESS),
          maxStaffPerBusiness: limitFor(plan, ResourceType.STAFF),
          maxProductsPerBusiness: limitFor(plan, ResourceType.PRODUCT),
          maxInvoicesPerMonth: limitFor(plan, ResourceType.INVOICE_MONTHLY),
        },
        features: enabledFeaturesByPlan.get(plan.id) ?? [],
      }));
  }
}
