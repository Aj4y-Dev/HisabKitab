import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { PlanType } from 'src/subscription/enums';
import { PlanEntitlement } from './plan-entitlement.entity';

/**
 * Canonical plan catalog — replaces the old subscriptions.planType enum
 * column (see the UserSuspension-style migration that backfills
 * subscriptions.planId from this table). `type` stays the same PlanType
 * enum values ('free'/'basic'/'pro'/'enterprise') so existing
 * subscriptions.planType data has an unambiguous row to map onto.
 */
@Entity('plans')
export class Plan {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'enum', enum: PlanType })
  type!: PlanType;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({
    name: 'price_monthly',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
  })
  priceMonthly!: number;

  @Column({
    name: 'price_yearly',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
  })
  priceYearly!: number;

  // Lets an admin retire a plan from being newly assigned without
  // deleting it out from under accounts still on it.
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @OneToMany(() => PlanEntitlement, (entitlement) => entitlement.plan)
  entitlements!: PlanEntitlement[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
