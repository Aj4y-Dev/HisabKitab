import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { User } from 'src/auth/entities/auth.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { Plan } from 'src/plans/entities/plan.entity';
import { BillingCycle } from 'src/subscription/enums';
import { PaymentGateway, PaymentStatus } from '../enums';

/**
 * One row per checkout attempt — not per subscription period. A renewal
 * or a retry after a FAILED/EXPIRED attempt creates a new row with a new
 * orderId, never reuses one. amount/currency are always the server-
 * computed plan price at checkout time, never client-supplied (see
 * PaymentsService.checkout) — this is the one source of truth for "what
 * did this account actually pay for."
 */
@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Nullable — see Subscription.accountId's comment; kept for
  // accounting (orderId/gatewayTxnId/amount/currency/plan/dates) after
  // the owning account is hard-purged, with the link anonymized via
  // ON DELETE SET NULL rather than cascading the row away.
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId!: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'account_id' })
  account!: User | null;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscriptionId!: string;

  @ManyToOne(() => Subscription, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'subscription_id' })
  subscription!: Subscription;

  @Column({ name: 'plan_id', type: 'uuid' })
  planId!: string;

  @ManyToOne(() => Plan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan!: Plan;

  @Column({ name: 'billing_cycle', type: 'enum', enum: BillingCycle })
  billingCycle!: BillingCycle;

  @Column({ type: 'enum', enum: PaymentGateway })
  gateway!: PaymentGateway;

  // Our own id, generated at checkout time — this is what we put in the
  // gateway's success/failure redirect URLs and look the payment up by
  // on callback. Never derived from anything the gateway sends us.
  @Index({ unique: true })
  @Column({ name: 'order_id', type: 'varchar' })
  orderId!: string;

  // Populated once the gateway confirms the transaction (eSewa's ref_id /
  // Khalti's pidx) — null until then, so not unique-constrained against
  // null-vs-null collisions (Postgres treats NULLs as distinct under a
  // unique index, which is exactly the behavior wanted here).
  @Index({ unique: true })
  @Column({ name: 'gateway_txn_id', type: 'varchar', nullable: true })
  gatewayTxnId!: string | null;

  // Always NPR rupees. Every comparison against a gateway's own amount
  // happens in integer paisa, never here — see src/payments/money.ts.
  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount!: number;

  @Column({ type: 'varchar', default: 'NPR' })
  currency!: string;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status!: PaymentStatus;

  // The gateway's raw verification response — kept for audit/dispute
  // resolution, never serialized back to any API response (every
  // controller/service in this module builds its own response DTO by
  // hand rather than returning the entity directly — see
  // PaymentsService/AdminPaymentsService).
  @Column({ name: 'raw_verification_response', type: 'jsonb', nullable: true })
  rawVerificationResponse!: Record<string, unknown> | null;

  @Column({ name: 'refund_reason', type: 'varchar', nullable: true })
  refundReason!: string | null;

  @Column({ name: 'refunded_at', type: 'timestamptz', nullable: true })
  refundedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt!: Date | null;
}
