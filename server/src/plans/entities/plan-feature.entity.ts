import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Unique,
} from 'typeorm';
import { Plan } from './plan.entity';
import { FeatureKey } from '../enums';

/**
 * One row per (plan, feature) — separate from PlanEntitlement since
 * these are on/off gates, not counts. A missing row for a given
 * (plan, feature) pair is treated as disabled (fail closed) — see
 * EntitlementService.assertHasFeature.
 */
@Entity('plan_features')
@Unique(['planId', 'feature'])
export class PlanFeature {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'plan_id', type: 'uuid' })
  planId!: string;

  @ManyToOne(() => Plan, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'plan_id' })
  plan!: Plan;

  @Column({ type: 'enum', enum: FeatureKey })
  feature!: FeatureKey;

  @Column({ type: 'boolean', default: false })
  enabled!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
