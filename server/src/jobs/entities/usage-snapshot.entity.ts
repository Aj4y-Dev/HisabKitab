import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Unique,
} from 'typeorm';
import { ResourceType } from 'src/plans/enums';

/**
 * One row per (account, resource, day) — lets the admin dashboard chart
 * usage trends over time without re-deriving history from live tables.
 * Unique so a manual re-run of the same day's job upserts instead of
 * duplicating.
 */
@Entity('usage_snapshots')
@Unique(['accountId', 'resource', 'snapshotDate'])
export class UsageSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @Column({ type: 'enum', enum: ResourceType })
  resource!: ResourceType;

  @Column({ type: 'int' })
  used!: number;

  @Column({ type: 'int', nullable: true })
  limit!: number | null;

  @Column({ name: 'snapshot_date', type: 'date' })
  snapshotDate!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
