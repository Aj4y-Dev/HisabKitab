import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';
import { RegistrationStatus, TenantType } from '../enums';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ nullable: true, unique: true })
  phone!: string;

  @Index({ unique: true })
  @Column({ nullable: true, unique: true })
  email!: string;

  @Column({ nullable: true })
  fullName!: string;

  @ApiHideProperty()
  @Column({ nullable: true, select: false })
  passwordHash?: string; // stays null until Step 4 (set-password)

  @ApiHideProperty()
  @Column({
    type: 'varchar',
    nullable: true,
    select: false,
  })
  passwordResetToken?: string | null;

  @ApiHideProperty()
  @Column({
    type: 'timestamptz',
    nullable: true,
    select: false,
  })
  passwordResetExpires?: Date | null;

  @Column({ default: false })
  isVerified!: boolean; // your existing field — set true after OTP step

  @Column({
    type: 'enum',
    enum: RegistrationStatus,
    default: RegistrationStatus.PENDING_PLAN,
  })
  registrationStatus!: RegistrationStatus;

  @Column({ type: 'enum', enum: TenantType, nullable: true })
  intendedTenantType?: TenantType; // set at "choose plan" step, Tenant created at Step 4

  @ApiHideProperty()
  @Column({ default: false })
  isSuperadmin!: boolean; // DB-only, never exposed via any endpoint

  @ApiHideProperty()
  @Column({ default: false })
  isModerator!: boolean; // settable only by an internal admin-only endpoint, guarded by isSuperadmin check

  @Column({ default: false })
  isActive!: boolean; // note: this should probably default TRUE, see note below

  // Phase 2.5: account-level suspension, mirroring Business/Family's
  // suspended_at/reason/by exactly (see AdminWorkspacesService). No
  // DB-level FK on suspendedBy — admin identity is a deliberately
  // separate schema from tenant tables (see PlatformAdmin entity).
  @Column({ name: 'suspended_at', type: 'timestamptz', nullable: true })
  suspendedAt!: Date | null;

  @Column({ name: 'suspended_reason', type: 'text', nullable: true })
  suspendedReason!: string | null;

  @Column({ name: 'suspended_by', type: 'uuid', nullable: true })
  suspendedBy!: string | null;

  // Phase 5: admin soft-delete/restore — distinct from suspension
  // (which is a tenant-visible "contact support" lockout, see
  // AdminAccountsService.suspendAccount). A soft-deleted account is
  // locked out the same as a non-existent one (see
  // AccountStatusService.assertActive) and hidden from the default
  // admin accounts list, but every row is kept — restore clears this
  // and nothing else needs reconstructing. No DB-level FK on
  // deletedBy, same reasoning as suspendedBy.
  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @Column({ name: 'deleted_reason', type: 'text', nullable: true })
  deletedReason!: string | null;

  @Column({ name: 'deleted_by', type: 'uuid', nullable: true })
  deletedBy!: string | null;

  @ApiHideProperty()
  @Column({
    type: 'varchar',
    nullable: true,
    select: false,
  })
  hashedRefreshToken?: string | null;

  @OneToMany(() => Business, (business) => business.account)
  businesses!: Business[];

  @OneToMany(() => Family, (family) => family.account)
  families!: Family[];

  @OneToMany(() => Staff, (staff) => staff.business)
  staff!: Staff[];

  @OneToMany(() => Staff, (staff) => staff.account)
  staffMemberships!: Staff[];

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt?: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
