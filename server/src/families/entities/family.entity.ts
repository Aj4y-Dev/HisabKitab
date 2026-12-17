import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { User } from 'src/auth/entities/auth.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { Allowance } from 'src/allowance/entities/allowance.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { Budget } from 'src/budget/entities/budget.entity';
import { Bill } from 'src/bill/entities/bill.entity';
import { Loan } from 'src/loan/entities/loan.entity';

export enum PrivacyMode {
  PRIVATE = 'PRIVATE',
  SHARED = 'SHARED',
  PUBLIC = 'PUBLIC',
}

// Mirrors BusinessStatus (src/businesses/entities/business.entity.ts) —
// families didn't have a status column at all before Phase 2's
// suspension feature.
export enum FamilyStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
}

@Entity('families')
export class Family {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @ManyToOne(() => User, (user) => user.families, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'account_id' })
  account!: User;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ name: 'photo_url', type: 'varchar', nullable: true })
  photoUrl!: string | null;

  @Column({ type: 'varchar', nullable: true })
  country!: string | null;

  @Column({ type: 'varchar', nullable: true })
  currency!: string | null;

  @Column({ type: 'varchar', nullable: true })
  timezone!: string | null;

  @Column({ type: 'varchar', nullable: true })
  language!: string | null;

  @Column({ type: 'text', nullable: true })
  address!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'privacy_mode',
    type: 'varchar',
    default: PrivacyMode.PRIVATE,
  })
  privacyMode!: PrivacyMode;

  @Column({
    type: 'varchar',
    default: FamilyStatus.ACTIVE,
  })
  status!: FamilyStatus;

  // Set together by the admin suspend/reactivate actions (see
  // AdminWorkspacesService) — reactivate clears all three.
  // suspendedBy is a platform_admins.id with no DB-level FK: admin
  // identity is deliberately a separate schema from tenant tables (see
  // platform-admin.entity.ts), so this is an informational reference
  // only, resolved by the admin API if/when it needs to show "who."
  @Column({ name: 'suspended_at', type: 'timestamptz', nullable: true })
  suspendedAt!: Date | null;

  @Column({ name: 'suspended_reason', type: 'text', nullable: true })
  suspendedReason!: string | null;

  @Column({ name: 'suspended_by', type: 'uuid', nullable: true })
  suspendedBy!: string | null;

  @OneToMany(() => SavingsGoal, (goal) => goal.family)
  savingsGoals!: SavingsGoal[];

  @OneToMany(() => Allowance, (allowance) => allowance.family)
  allowances!: Allowance[];

  @OneToMany(() => FamilyIncome, (income) => income.family)
  incomes!: FamilyIncome[];

  @OneToMany(() => FamilyExpense, (expense) => expense.family)
  expenses!: FamilyExpense[];

  @OneToMany(() => Budget, (budget) => budget.family)
  budgets!: Budget[];

  @OneToMany(() => Bill, (bill) => bill.family)
  bills!: Bill[];

  @OneToMany(() => Loan, (loan) => loan.family)
  loans!: Loan[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
