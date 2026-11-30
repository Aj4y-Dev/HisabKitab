import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Unique,
} from 'typeorm';

/**
 * One row per (subscription, daysBeforeExpiry) reminder actually sent —
 * the unique constraint is the real dedup guard (belt-and-suspenders
 * under the job's own advisory lock, which already prevents two
 * concurrent runs from both sending the same reminder).
 */
@Entity('trial_reminders_sent')
@Unique(['subscriptionId', 'daysBeforeExpiry'])
export class TrialReminderSent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscriptionId!: string;

  @Column({ name: 'days_before_expiry', type: 'int' })
  daysBeforeExpiry!: number;

  @CreateDateColumn({ name: 'sent_at', type: 'timestamptz' })
  sentAt!: Date;
}
