import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum WorkspaceType {
  BUSINESS = 'BUSINESS',
  FAMILY = 'FAMILY',
}

export enum AuditAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  LOGIN = 'LOGIN',
  LOGIN_FAILED = 'LOGIN_FAILED',
  LOGIN_NEW_DEVICE = 'LOGIN_NEW_DEVICE',
  LOGOUT = 'LOGOUT',
  PERMISSION_CHANGE = 'PERMISSION_CHANGE',
  EXPORT = 'EXPORT',
  PASSWORD_CHANGE = 'PASSWORD_CHANGE',
  PASSWORD_RESET = 'PASSWORD_RESET',
  SESSION_REVOKED = 'SESSION_REVOKED',
  EMAIL_CHANGE = 'EMAIL_CHANGE',
  ACCOUNT_DELETED = 'ACCOUNT_DELETED',
  // No tenant 2FA feature exists yet (only platform admins have MFA) —
  // kept here so AuthService has somewhere to log it the moment one
  // ships, instead of needing another migration just for this.
  TWO_FA_CHANGE = 'TWO_FA_CHANGE',
}

@Entity('audit_logs')
@Index(['workspaceType', 'workspaceId', 'createdAt'])
@Index(['actorId', 'createdAt'])
@Index(['entityType', 'entityId'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Nullable as of Phase 2 — account-level security events (login,
  // password change/reset, session revoked) have no single workspace
  // to attach to (a user can own zero, one, or many
  // businesses/families). Every pre-existing CREATE/UPDATE/DELETE/
  // EXPORT/PERMISSION_CHANGE entry still always sets both.
  @Column({ name: 'workspace_type', type: 'varchar', nullable: true })
  workspaceType!: WorkspaceType | null;

  @Column({ name: 'workspace_id', type: 'uuid', nullable: true })
  workspaceId!: string | null;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: string | null;

  @Column({ type: 'varchar' })
  action!: string;

  @Column({ name: 'entity_type', type: 'varchar', nullable: true })
  entityType!: string | null;

  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entityId!: string | null;

  @Column({ name: 'ip_address', type: 'varchar', nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'device_info', type: 'varchar', nullable: true })
  deviceInfo!: string | null;

  // Mirrors AdminAuditLog's before/after (admin-audit/entities/
  // admin-audit-log.entity.ts) — optional, populated by services that
  // call AuditLogService.log() with a before/after snapshot (e.g.
  // StaffService's permission-change routes) rather than by every
  // caller. Still redacted the same way sensitive admin snapshots are
  // (src/common/utils/redact.util.ts) wherever a caller might pass
  // through a field that shouldn't be persisted.
  @Column({ type: 'jsonb', nullable: true })
  before!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  after!: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
