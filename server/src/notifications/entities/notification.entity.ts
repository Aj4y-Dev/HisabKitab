import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum NotificationChannel {
  IN_APP = 'IN_APP',
}

/**
 * Minimal notifications table per the approved Phase 1 answer: id,
 * recipient_id, workspace_type, workspace_id, event_type, title, body,
 * channel, read_at, created_at. workspace_type/workspace_id are
 * nullable — most of what creates a row right now (Addition C's
 * security events) is account-level, not workspace-scoped.
 *
 * No fan-out/announcements table yet (deferred — not needed for
 * Addition C, which only ever targets one specific user per row).
 */
@Entity('notifications')
@Index(['recipientId', 'readAt', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'recipient_id', type: 'uuid' })
  recipientId!: string;

  @Column({ name: 'workspace_type', type: 'varchar', nullable: true })
  workspaceType!: string | null;

  @Column({ name: 'workspace_id', type: 'uuid', nullable: true })
  workspaceId!: string | null;

  @Column({ name: 'event_type', type: 'varchar' })
  eventType!: string;

  @Column({ type: 'varchar' })
  title!: string;

  @Column({ type: 'text' })
  body!: string;

  @Column({
    type: 'varchar',
    default: NotificationChannel.IN_APP,
  })
  channel!: NotificationChannel;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
