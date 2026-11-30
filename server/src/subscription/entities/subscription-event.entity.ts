import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Subscription } from './subscription.entity';

export enum SubscriptionEventType {
  TRIAL_STARTED = 'TRIAL_STARTED',
  PLAN_CHANGED = 'PLAN_CHANGED',
  CANCELLED = 'CANCELLED',
  REACTIVATED = 'REACTIVATED',
  EXPIRED = 'EXPIRED',
}

/**
 * Append-style history of everything that's happened to a subscription —
 * separate from audit_logs (which is about who-did-what-to-what-business/
 * family) since a subscription has no single workspace to attach to and
 * this needs plan-specific fields (fromPlanId/toPlanId) audit_logs
 * doesn't have.
 */
@Entity('subscription_events')
@Index(['subscriptionId', 'createdAt'])
export class SubscriptionEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscriptionId!: string;

  @ManyToOne(() => Subscription, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subscription_id' })
  subscription!: Subscription;

  // Denormalized for querying "every event for this account" without a
  // join — same pattern as audit_logs.actorId. Nullable so Phase 7's
  // purgeDeletedAccounts job can anonymize it (explicit UPDATE, no FK
  // here to drive it automatically) while keeping the event history.
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId!: string | null;

  @Column({ name: 'event_type', type: 'enum', enum: SubscriptionEventType })
  eventType!: SubscriptionEventType;

  @Column({ name: 'from_plan_id', type: 'uuid', nullable: true })
  fromPlanId!: string | null;

  @Column({ name: 'to_plan_id', type: 'uuid', nullable: true })
  toPlanId!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
