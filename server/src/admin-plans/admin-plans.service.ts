import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Plan } from 'src/plans/entities/plan.entity';
import { PlanEntitlement } from 'src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from 'src/plans/entities/plan-feature.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@Injectable()
export class AdminPlansService {
  constructor(
    @InjectRepository(Plan)
    private readonly planRepo: Repository<Plan>,
    @InjectRepository(PlanEntitlement)
    private readonly entitlementRepo: Repository<PlanEntitlement>,
    @InjectRepository(PlanFeature)
    private readonly featureRepo: Repository<PlanFeature>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
  ) {}

  async findAll(): Promise<Plan[]> {
    return this.planRepo.find({
      relations: { entitlements: true },
      order: { priceMonthly: 'ASC' },
    });
  }

  async findOne(id: string) {
    const plan = await this.planRepo.findOne({
      where: { id },
      relations: { entitlements: true },
    });
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }
    const features = await this.featureRepo.find({ where: { planId: id } });
    return { ...plan, features };
  }

  async create(dto: CreatePlanDto): Promise<Plan> {
    const existing = await this.planRepo.findOne({
      where: { type: dto.type },
    });
    if (existing) {
      throw new ConflictException(
        `A plan of type '${dto.type}' already exists`,
      );
    }

    const plan = await this.planRepo.save(
      this.planRepo.create({
        type: dto.type,
        name: dto.name,
        priceMonthly: dto.priceMonthly,
        priceYearly: dto.priceYearly,
        isActive: true,
      }),
    );

    for (const e of dto.entitlements ?? []) {
      await this.entitlementRepo.save(
        this.entitlementRepo.create({
          planId: plan.id,
          resource: e.resource,
          limit: e.unlimited ? null : (e.limit ?? null),
        }),
      );
    }
    for (const f of dto.features ?? []) {
      await this.featureRepo.save(
        this.featureRepo.create({
          planId: plan.id,
          feature: f.feature,
          enabled: f.enabled,
        }),
      );
    }

    return plan;
  }

  async update(id: string, dto: UpdatePlanDto): Promise<Plan> {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    if (dto.name !== undefined) plan.name = dto.name;
    if (dto.priceMonthly !== undefined) plan.priceMonthly = dto.priceMonthly;
    if (dto.priceYearly !== undefined) plan.priceYearly = dto.priceYearly;
    await this.planRepo.save(plan);

    for (const e of dto.entitlements ?? []) {
      const existing = await this.entitlementRepo.findOne({
        where: { planId: id, resource: e.resource },
      });
      const limit = e.unlimited ? null : (e.limit ?? null);
      if (existing) {
        existing.limit = limit;
        await this.entitlementRepo.save(existing);
      } else {
        await this.entitlementRepo.save(
          this.entitlementRepo.create({
            planId: id,
            resource: e.resource,
            limit,
          }),
        );
      }
    }
    for (const f of dto.features ?? []) {
      const existing = await this.featureRepo.findOne({
        where: { planId: id, feature: f.feature },
      });
      if (existing) {
        existing.enabled = f.enabled;
        await this.featureRepo.save(existing);
      } else {
        await this.featureRepo.save(
          this.featureRepo.create({
            planId: id,
            feature: f.feature,
            enabled: f.enabled,
          }),
        );
      }
    }

    return this.planRepo.findOneOrFail({ where: { id } });
  }

  /**
   * Soft "retire" — isActive: false just stops it from being offered
   * for a NEW checkout/signup; it never touches accounts already on
   * it (same philosophy as every other plan-expiry/downgrade path in
   * this codebase — existing access is never silently taken away).
   * Refuses outright if any subscription currently references it —
   * deactivating isn't meant to orphan active subscribers; move them
   * first (admin subscriptions override) if that's really the intent.
   */
  async deactivate(id: string): Promise<Plan> {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    const inUse = await this.subscriptionRepo.count({
      where: { planId: id },
    });
    if (inUse > 0) {
      throw new BadRequestException(
        `Cannot deactivate — ${inUse} subscription(s) currently use this plan`,
      );
    }

    plan.isActive = false;
    return this.planRepo.save(plan);
  }
}
