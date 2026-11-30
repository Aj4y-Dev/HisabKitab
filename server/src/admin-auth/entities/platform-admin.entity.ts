import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';
import { AdminRole } from 'src/admin-rbac/entities/admin-role.entity';

// Admin identity is entirely separate from the tenant `users` table — a
// platform admin is never a customer account and vice versa. See
// scripts/migrate-legacy-admins.ts for the one-time move of
// users.isSuperadmin/isModerator rows into this table.
@Entity('platform_admins')
export class PlatformAdmin {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar' })
  email!: string;

  // Null until accept-invite sets it — an admin created via the invite
  // flow (see AdminManagementService.inviteAdmin) has no password at
  // all until they use their invite token. AdminAuthService.login
  // refuses a null passwordHash the same way it refuses a wrong one.
  @ApiHideProperty()
  @Column({
    name: 'password_hash',
    type: 'varchar',
    nullable: true,
    select: false,
  })
  passwordHash!: string | null;

  // Single-use, hashed at rest (sha256, same convention as the tenant
  // side's User.passwordResetToken) — set by inviteAdmin/resendInvite,
  // cleared the moment accept-invite succeeds. A hash with no matching
  // row, or one past inviteTokenExpires, is indistinguishable from "no
  // such invite" to the caller — no enumeration signal either way.
  @ApiHideProperty()
  @Index({ unique: true })
  @Column({
    name: 'invite_token_hash',
    type: 'varchar',
    nullable: true,
    select: false,
  })
  inviteTokenHash!: string | null;

  @ApiHideProperty()
  @Column({
    name: 'invite_token_expires',
    type: 'timestamptz',
    nullable: true,
    select: false,
  })
  inviteTokenExpires!: Date | null;

  @Column({ name: 'full_name', type: 'varchar' })
  fullName!: string;

  @Column({ name: 'role_id', type: 'uuid' })
  roleId!: string;

  @ManyToOne(() => AdminRole, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'role_id' })
  role!: AdminRole;

  // TOTP seed, AES-256-GCM encrypted (see common/crypto/secret-box.util) —
  // never decrypted anywhere except the MFA-verify step itself.
  @ApiHideProperty()
  @Column({
    name: 'mfa_secret',
    type: 'varchar',
    nullable: true,
    select: false,
  })
  mfaSecret!: string | null;

  @Column({ name: 'mfa_enabled', type: 'boolean', default: false })
  mfaEnabled!: boolean;

  // Shared counter for both wrong-password and wrong-MFA-code attempts —
  // 5 failures of either kind locks the account for 15 minutes. One
  // counter rather than two: a login attempt is only "complete" once
  // both steps succeed, so treating every failed step the same way is
  // simpler and just as safe as tracking them separately.
  @Column({ name: 'failed_login_attempts', type: 'int', default: 0 })
  failedLoginAttempts!: number;

  // timestamptz — compared against `new Date()` for the lockout check
  // in AdminAuthService. Plain `timestamp` columns on this Neon instance
  // store/read with an unexpected offset from true UTC (confirmed:
  // `now()::timestamp` vs `now()` differ by several hours despite the
  // session reporting TimeZone=GMT) — timestamptz avoids that entirely.
  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null;

  // RFC 6238 time-step (floor(unixSeconds / 30)) of the last TOTP code
  // this admin successfully used. A verify-mfa attempt whose current
  // step is <= this is refused even if the code is otherwise valid —
  // blocks replay of a captured/shoulder-surfed code within its ~30s
  // validity window (or a slightly-stale one from clock drift).
  @Column({ name: 'last_used_totp_step', type: 'bigint', nullable: true })
  lastUsedTotpStep!: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
