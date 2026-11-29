import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';
import { User } from './auth.entity';

/**
 * Phase 2: replaces the single users.hashedRefreshToken column with
 * proper multi-session support — a user can be logged in on several
 * devices at once, each with its own revocable session, instead of a
 * new login silently invalidating every other one.
 *
 * users.hashedRefreshToken is left in place (deprecated, unused by
 * AuthService as of this phase) rather than dropped — same policy
 * already applied to isSuperadmin/isModerator; a drop migration needs
 * separate approval.
 *
 * This is a breaking change for anyone with an existing session at
 * deploy time: their old refresh token cookie matches nothing here, so
 * their next /auth/refresh cleanly 401s instead of ever being honored.
 * No real users yet, so acceptable.
 */
@Entity('account_sessions')
@Index(['userId', 'revokedAt'])
export class AccountSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @ApiHideProperty()
  @Column({ name: 'hashed_refresh_token', type: 'varchar', select: false })
  hashedRefreshToken!: string;

  @Column({ name: 'ip_address', type: 'varchar', nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'varchar', nullable: true })
  userAgent!: string | null;

  // Parsed "Browser on OS (device)" string — also what Addition C's
  // "new device login" check compares against this user's session
  // history (see TenantSecurityEventsService).
  @Column({ type: 'varchar', nullable: true })
  device!: string | null;

  @Column({ name: 'last_active_at', type: 'timestamptz' })
  lastActiveAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
