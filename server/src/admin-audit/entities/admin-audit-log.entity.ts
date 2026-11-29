import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

// Append-only by design: no update/delete endpoints exist anywhere in the
// admin API for this table, and src/migrations/*-RevokeAdminAuditLogDml.ts
// additionally revokes UPDATE/DELETE on it at the DB-grant level so even a
// direct DB session (other than the migration/superuser role) can't alter
// history. Every non-GET admin request writes exactly one row here via
// AdminAuditInterceptor.
@Entity('admin_audit_logs')
@Index(['adminId', 'createdAt'])
@Index(['targetType', 'targetId'])
export class AdminAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'admin_id', type: 'uuid', nullable: true })
  adminId!: string | null;

  @Column({ type: 'varchar' })
  action!: string;

  @Column({ name: 'target_type', type: 'varchar', nullable: true })
  targetType!: string | null;

  @Column({ name: 'target_id', type: 'varchar', nullable: true })
  targetId!: string | null;

  // Redacted (see common/utils/redact.util.ts) before being written —
  // never contains password hashes, token hashes, or MFA secrets.
  @Column({ type: 'jsonb', nullable: true })
  before!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  after!: Record<string, unknown> | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @Column({ name: 'ip_address', type: 'varchar', nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'varchar', nullable: true })
  userAgent!: string | null;

  // 'success' | 'failure' — failure covers thrown 4xx/5xx (failed login,
  // failed MFA, lockout, permission denied, validation errors, etc.), so
  // security-relevant rejections are visible here, not just completed
  // actions.
  @Column({ type: 'varchar', nullable: true })
  outcome!: string | null;

  @Column({ name: 'status_code', type: 'int', nullable: true })
  statusCode!: number | null;

  // timestamptz — see platform-admin.entity.ts's comment on the same
  // choice. Confirmed this mattered in practice: a `timestamp`-typed
  // version of this column read back several hours off true UTC on
  // this Neon instance, breaking a `createdAt > someRecentDate`
  // comparison in the admin-route-guards e2e test.
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
