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
import { PlatformAdmin } from './platform-admin.entity';

@Entity('admin_sessions')
@Index(['adminId', 'revokedAt'])
export class AdminSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'admin_id', type: 'uuid' })
  adminId!: string;

  @ManyToOne(() => PlatformAdmin, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'admin_id' })
  admin!: PlatformAdmin;

  @ApiHideProperty()
  @Column({ name: 'hashed_refresh_token', type: 'varchar', select: false })
  hashedRefreshToken!: string;

  @Column({ name: 'ip_address', type: 'varchar', nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'varchar', nullable: true })
  userAgent!: string | null;

  @Column({ type: 'varchar', nullable: true })
  device!: string | null;

  // timestamptz, not timestamp — this gets compared against Date.now()
  // for the idle-timeout check in AdminAuthService.refresh(). A plain
  // `timestamp` column stores whatever the session's effective
  // timezone offset happens to be with no zone marker, which on this
  // Neon instance turned out to be off from true UTC by several hours —
  // silently breaking that comparison (every session would look far
  // more idle than it really is). timestamptz is always stored and
  // read back as true UTC regardless of session timezone settings.
  @Column({ name: 'last_active_at', type: 'timestamptz' })
  lastActiveAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
