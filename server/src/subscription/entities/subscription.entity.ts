import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { PlanType, BillingCycle, SubscriptionStatus } from '../enums';
import { User } from 'src/auth/entities/auth.entity';
import { Plan } from 'src/plans/entities/plan.entity';

@Entity('subscriptions')
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Nullable — Phase 7's purgeDeletedAccounts job hard-deletes the User
  // row but keeps this one (billing/accounting history), anonymizing
  // the link via this FK's ON DELETE SET NULL rather than cascading.
  @Index()
  @Column({ nullable: true })
  accountId!: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'accountId' })
  account!: User | null;

  // Phase 3: replaces planType as the source of truth — see the
  // SubscriptionPlanId migration for the backfill. planType itself is
  // left in place (deprecated, unused by the app from this phase on)
  // rather than dropped, same policy as users.hashedRefreshToken/
  // isSuperadmin elsewhere in this codebase — dropping it is a separate,
  // explicitly-approved migration if ever needed.
  @Column({ name: 'plan_id', type: 'uuid' })
  planId!: string;

  @ManyToOne(() => Plan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan!: Plan;

  @Column({ type: 'enum', enum: PlanType, nullable: true })
  planType!: PlanType | null;

  @Column({ type: 'enum', enum: BillingCycle })
  billingCycle!: BillingCycle;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.TRIAL,
  })
  status!: SubscriptionStatus;

  @Column({ type: 'timestamptz' })
  startsAt!: Date;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  // A paid downgrade (new plan cheaper than the current one) never
  // takes the current plan away early — it's recorded here instead and
  // takes effect only once the current period actually ends (checked
  // live in EntitlementService.getEffectivePlan, same "no scheduled job
  // needed yet" pattern as the expiry-to-Free fallback; Phase 7's job
  // can later also commit it for real instead of computing it on every
  // read). planId/billingCycle/expiresAt above are untouched by a
  // downgrade until then — the account keeps what it already paid for.
  @Column({ name: 'pending_plan_id', type: 'uuid', nullable: true })
  pendingPlanId!: string | null;

  @Column({
    name: 'pending_billing_cycle',
    type: 'enum',
    enum: BillingCycle,
    nullable: true,
  })
  pendingBillingCycle!: BillingCycle | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
