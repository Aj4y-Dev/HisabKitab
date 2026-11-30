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
import { ResourceType } from '../enums';

/**
 * One row per (plan, resource) — the cap for that resource under that
 * plan. `limit` NULL means unlimited (checked explicitly in
 * EntitlementService, never treated as 0).
 */
@Entity('plan_entitlements')
@Unique(['planId', 'resource'])
export class PlanEntitlement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'plan_id', type: 'uuid' })
  planId!: string;

  @ManyToOne(() => Plan, (plan) => plan.entitlements, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'plan_id' })
  plan!: Plan;

  @Column({ type: 'enum', enum: ResourceType })
  resource!: ResourceType;

  @Column({ type: 'int', nullable: true })
  limit!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
