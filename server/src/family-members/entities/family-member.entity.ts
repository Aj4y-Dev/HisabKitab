import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  OneToMany,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';
import { Family } from 'src/families/entities/family.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { GoalContribution } from 'src/goal-contribution/entities/goal-contribution.entity';
import { Allowance } from 'src/allowance/entities/allowance.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { Budget } from 'src/budget/entities/budget.entity';
import { Bill } from 'src/bill/entities/bill.entity';
import { Loan } from 'src/loan/entities/loan.entity';

// backend-gaps.md #28: was a free-text string nobody validated or read
// server-side. Now the real taxonomy the privacy model (FamilyViewer,
// src/common/access-control/family-viewer.service.ts) keys off: admin
// sees everything, adult sees shared + their own, child sees only
// their own allowance/goals. Stored as varchar (not a native Postgres
// enum type), matching every other status/enum column on this entity
// and its siblings (FamilyStatus, BillStatus, LoanStatus, ...).
export enum FamilyMemberRole {
  ADMIN = 'admin',
  ADULT = 'adult',
  CHILD = 'child',
}

// backend-gaps.md #30/#34: a "tracked only" member (no account_id) can
// be invited to claim an account via the unified /invite/:token flow
// (src/invite). INVITED/DECLINED only ever apply to that invite
// lifecycle — a member created directly (most of them) starts ACTIVE.
export enum FamilyMemberStatus {
  ACTIVE = 'ACTIVE',
  INVITED = 'INVITED',
  DECLINED = 'DECLINED',
  INACTIVE = 'INACTIVE',
  REMOVED = 'REMOVED',
}

@Entity('family_members')
export class FamilyMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  family_id!: string;

  // Relation alongside the flat `family_id` column above (same dual
  // column+relation pattern every other family sub-resource entity
  // uses, e.g. Budget.familyId + Budget.family) — added for
  // src/invite's unified resolver, which needs the family's name and
  // owning account in one query.
  @ManyToOne(() => Family, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'family_id' })
  family!: Family;

  // Nullable (backend-gaps.md #6): a "tracked only" member — a child or
  // dependent budgeted for but without their own login — has no account
  // until/unless they're later invited to claim one.
  @Column({ type: 'uuid', nullable: true })
  account_id!: string | null;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  relationship!: string;

  @Column({ type: 'varchar', nullable: true })
  email!: string;

  @Column({ type: 'varchar', nullable: true })
  phone!: string;

  @Column({ type: 'date', nullable: true })
  dob!: Date;

  @Column({ type: 'varchar', nullable: true })
  occupation!: string;

  @Column({
    type: 'decimal',
    nullable: true,
  })
  monthly_income!: number;

  @Column({ type: 'varchar', nullable: true })
  role!: FamilyMemberRole | null;

  @Column({
    type: 'varchar',
    nullable: true,
    default: FamilyMemberStatus.ACTIVE,
  })
  status!: FamilyMemberStatus | null;

  // Single-use, hashed at rest — same convention as Staff's own invite
  // token (src/staff/entities/staff.entity.ts). Never cleared on
  // accept/decline (unlike the old staff-only flow this replaces) so a
  // second GET /invite/:token on the same link can still report
  // state: "accepted"/"declined" instead of looking identical to an
  // unknown token — see src/invite/invite.service.ts.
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

  @OneToMany(() => SavingsGoal, (goal) => goal.owner)
  ownedGoals!: SavingsGoal[];

  @OneToMany(() => GoalContribution, (c) => c.member)
  contributions!: GoalContribution[];

  @OneToMany(() => Allowance, (allowance) => allowance.child)
  allowancesReceived!: Allowance[];

  @OneToMany(() => Allowance, (allowance) => allowance.parent)
  allowancesGranted!: Allowance[];

  @OneToMany(() => FamilyIncome, (income) => income.member)
  incomes!: FamilyIncome[];

  @OneToMany(() => FamilyExpense, (expense) => expense.member)
  expenses!: FamilyExpense[];

  @OneToMany(() => Budget, (budget) => budget.member)
  budgets!: Budget[];

  @OneToMany(() => Bill, (bill) => bill.payer)
  billsPaid!: Bill[];

  @OneToMany(() => Loan, (loan) => loan.member)
  loans!: Loan[];

  @CreateDateColumn({ type: 'timestamptz' })
  joined_at!: Date;
}
