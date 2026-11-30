// See src/main.ts for why this has to be the very first statement.
process.env.TZ = 'UTC';

import { DataSource } from 'typeorm';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanEntitlement } from '../src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from '../src/plans/entities/plan-feature.entity';
import { ResourceType, FeatureKey } from '../src/plans/enums';
import { PlanType } from '../src/subscription/enums';
import { assertSafeDatabaseTarget } from './lib/db-safety';

/**
 * Seeds the 4 fixed plans and their resource limits. Idempotent — safe
 * to re-run; updates price/limit values on existing rows rather than
 * duplicating them, same category as seed-admin-rbac.ts (reference data,
 * not a schema change, so deliberately not a migration).
 *
 * Run with: pnpm run seed:plans
 */

const PLAN_DEFS: Record<
  PlanType,
  { name: string; priceMonthly: number; priceYearly: number }
> = {
  [PlanType.FREE]: { name: 'Free', priceMonthly: 0, priceYearly: 0 },
  [PlanType.BASIC]: { name: 'Basic', priceMonthly: 999, priceYearly: 9999 },
  [PlanType.PRO]: { name: 'Pro', priceMonthly: 2499, priceYearly: 24999 },
  [PlanType.ENTERPRISE]: {
    name: 'Enterprise',
    priceMonthly: 7999,
    priceYearly: 79999,
  },
};

// null = unlimited.
const LIMITS: Record<PlanType, Record<ResourceType, number | null>> = {
  [PlanType.FREE]: {
    [ResourceType.BUSINESS]: 1,
    [ResourceType.FAMILY]: 1,
    [ResourceType.STAFF]: 2,
    [ResourceType.PRODUCT]: 50,
    [ResourceType.INVOICE_MONTHLY]: 20,
  },
  [PlanType.BASIC]: {
    [ResourceType.BUSINESS]: 1,
    [ResourceType.FAMILY]: 1,
    [ResourceType.STAFF]: 5,
    [ResourceType.PRODUCT]: 200,
    [ResourceType.INVOICE_MONTHLY]: 100,
  },
  [PlanType.PRO]: {
    [ResourceType.BUSINESS]: 3,
    [ResourceType.FAMILY]: 3,
    [ResourceType.STAFF]: 20,
    [ResourceType.PRODUCT]: 2000,
    [ResourceType.INVOICE_MONTHLY]: 1000,
  },
  [PlanType.ENTERPRISE]: {
    [ResourceType.BUSINESS]: null,
    [ResourceType.FAMILY]: null,
    [ResourceType.STAFF]: null,
    [ResourceType.PRODUCT]: null,
    [ResourceType.INVOICE_MONTHLY]: null,
  },
};

// FAMILY_MODULE is on for every plan — nothing before Phase 3 ever
// gated family features by plan, so disabling it for any tier would be
// a product decision nobody's made yet, not just an entitlement-system
// default. REPORTS/EXPORT are deliberately NOT on Free — a natural
// upsell lever, and nothing currently depends on Free having them.
const FEATURES: Record<PlanType, Record<FeatureKey, boolean>> = {
  [PlanType.FREE]: {
    [FeatureKey.FAMILY_MODULE]: true,
    [FeatureKey.REPORTS]: false,
    [FeatureKey.EXPORT]: false,
  },
  [PlanType.BASIC]: {
    [FeatureKey.FAMILY_MODULE]: true,
    [FeatureKey.REPORTS]: true,
    [FeatureKey.EXPORT]: false,
  },
  [PlanType.PRO]: {
    [FeatureKey.FAMILY_MODULE]: true,
    [FeatureKey.REPORTS]: true,
    [FeatureKey.EXPORT]: true,
  },
  [PlanType.ENTERPRISE]: {
    [FeatureKey.FAMILY_MODULE]: true,
    [FeatureKey.REPORTS]: true,
    [FeatureKey.EXPORT]: true,
  },
};

async function main() {
  process.loadEnvFile('.env');
  assertSafeDatabaseTarget(process.env.DATABASE_URL, 'seed-plans');

  const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
    entities: [Plan, PlanEntitlement, PlanFeature],
  });
  await dataSource.initialize();

  const planRepo = dataSource.getRepository(Plan);
  const entitlementRepo = dataSource.getRepository(PlanEntitlement);
  const featureRepo = dataSource.getRepository(PlanFeature);

  for (const type of Object.values(PlanType)) {
    const def = PLAN_DEFS[type];
    let plan = await planRepo.findOne({ where: { type } });
    if (!plan) {
      plan = await planRepo.save(planRepo.create({ type, ...def }));
      console.log(`Created plan ${type}`);
    } else {
      plan.name = def.name;
      plan.priceMonthly = def.priceMonthly;
      plan.priceYearly = def.priceYearly;
      await planRepo.save(plan);
      console.log(`Updated plan ${type}`);
    }

    for (const resource of Object.values(ResourceType)) {
      const limit = LIMITS[type][resource];
      let entitlement = await entitlementRepo.findOne({
        where: { planId: plan.id, resource },
      });
      if (!entitlement) {
        await entitlementRepo.save(
          entitlementRepo.create({ planId: plan.id, resource, limit }),
        );
        console.log(`  ${type}: ${resource} = ${limit ?? 'unlimited'}`);
      } else if (entitlement.limit !== limit) {
        entitlement.limit = limit;
        await entitlementRepo.save(entitlement);
        console.log(`  ${type}: ${resource} updated to ${limit ?? 'unlimited'}`);
      }
    }

    for (const feature of Object.values(FeatureKey)) {
      const enabled = FEATURES[type][feature];
      let planFeature = await featureRepo.findOne({
        where: { planId: plan.id, feature },
      });
      if (!planFeature) {
        await featureRepo.save(
          featureRepo.create({ planId: plan.id, feature, enabled }),
        );
        console.log(`  ${type}: ${feature} = ${enabled}`);
      } else if (planFeature.enabled !== enabled) {
        planFeature.enabled = enabled;
        await featureRepo.save(planFeature);
        console.log(`  ${type}: ${feature} updated to ${enabled}`);
      }
    }
  }

  console.log('Plan seed complete.');
  await dataSource.destroy();
}

main().catch((err) => {
  console.error('Seeding plans failed:', err);
  process.exit(1);
});
