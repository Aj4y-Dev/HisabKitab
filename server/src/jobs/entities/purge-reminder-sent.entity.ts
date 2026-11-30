import { Entity, PrimaryColumn, CreateDateColumn } from 'typeorm';

/**
 * One row per account the 7-day-before-purge reminder has been sent
 * for — the primary key is the real dedup guard (a re-run, or an
 * overlapping manual run, can't send it twice). Deliberately holds
 * only the account id, nothing else — no email, no name.
 */
@Entity('purge_reminders_sent')
export class PurgeReminderSent {
  @PrimaryColumn({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @CreateDateColumn({ name: 'sent_at', type: 'timestamptz' })
  sentAt!: Date;
}
