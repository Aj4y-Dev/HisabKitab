import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Plan } from 'src/plans/entities/plan.entity';
import { PlanEntitlement } from 'src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from 'src/plans/entities/plan-feature.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { AdminPlansController } from './admin-plans.controller';
import { AdminPlansService } from './admin-plans.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Plan,
      PlanEntitlement,
      PlanFeature,
      Subscription,
    ]),
  ],
  controllers: [AdminPlansController],
  providers: [AdminPlansService],
})
export class AdminPlansModule {}
