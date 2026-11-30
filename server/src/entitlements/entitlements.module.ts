import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { PlanEntitlement } from 'src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from 'src/plans/entities/plan-feature.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { EntitlementService } from './entitlement.service';
import { EntitlementGuard } from './entitlement.guard';
import { FeatureGuard } from './feature.guard';
import { PlansModule } from 'src/plans/plans.module';

// @Global() for the same reason as AccessControlModule (see that
// module's own long comment on why every provider that's a constructor
// dependency of an exported provider must itself be exported too,
// including re-exporting TypeOrmModule) — EntitlementGuard is applied
// across 5+ feature modules (businesses, families, staff, product,
// invoice), and repeating this import/export list in each of them would
// just be the same mistake waiting to happen again.
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Subscription,
      PlanEntitlement,
      PlanFeature,
      Business,
      Family,
      Staff,
      Product,
      Invoice,
      SavingsGoal,
    ]),
    PlansModule,
  ],
  providers: [EntitlementService, EntitlementGuard, FeatureGuard],
  exports: [TypeOrmModule, EntitlementService, EntitlementGuard, FeatureGuard],
})
export class EntitlementsModule {}
