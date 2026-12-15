import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';
import { Business } from 'src/businesses/entities/business.entity';
import { User } from 'src/auth/entities/auth.entity';
import { Permission } from 'src/permissions/entities/permission.entity';
export enum StaffStatus {
  INVITED = 'INVITED', // record created, no linked account yet
  ACTIVE = 'ACTIVE',
  // backend-gaps.md #34: a declined invite, distinct from one never
  // acted on (still INVITED) — see src/invite/invite.service.ts.
  DECLINED = 'DECLINED',
  INACTIVE = 'INACTIVE',
  REMOVED = 'REMOVED',
}

@Entity('staff')
export class Staff {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, (business) => business.staff, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId!: string | null;

  @ManyToOne(() => User, (user) => user.staffMemberships, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'account_id' })
  account!: User | null;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  phone!: string;

  @Column({ type: 'varchar', nullable: true })
  email!: string;

  @Column({ type: 'varchar', nullable: true })
  role!: string;

  @Column({
    type: 'varchar',
    default: StaffStatus.INVITED,
  })
  status!: StaffStatus;

  @OneToMany(() => Permission, (permission) => permission.staff)
  permissions!: Permission[];

  // Single-use, hashed at rest — same convention as PlatformAdmin's invite
  // token (admin-auth/entities/platform-admin.entity.ts). Set by
  // StaffService.invite/resendInvite. Never cleared on accept/decline
  // (backend-gaps.md #34) — re-resolving the same link afterward must
  // still report state: "accepted"/"declined", not look identical to
  // an unknown token; `status` (not a null hash) is what actually
  // prevents a second accept. See src/invite/invite.service.ts.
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

  @CreateDateColumn({ name: 'joined_at', type: 'timestamptz' })
  joinedAt!: Date;
}
