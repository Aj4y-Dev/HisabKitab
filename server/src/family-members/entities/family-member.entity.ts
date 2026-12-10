import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  OneToMany,
} from 'typeorm';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { GoalContribution } from 'src/goal-contribution/entities/goal-contribution.entity';
import { Allowance } from 'src/allowance/entities/allowance.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { Budget } from 'src/budget/entities/budget.entity';
import { Bill } from 'src/bill/entities/bill.entity';
import { Loan } from 'src/loan/entities/loan.entity';

@Entity('family_members')
export class FamilyMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  family_id!: string;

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
  role!: string;

  @Column({ type: 'varchar', nullable: true })
  status!: string;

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
