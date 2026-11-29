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
  photoUrl!: string;

  @Column({ type: 'varchar', nullable: true })
  country!: string;

  @Column({ type: 'varchar', nullable: true })
  currency!: string;

  @Column({ type: 'varchar', nullable: true })
  timezone!: string;

  @Column({ type: 'varchar', nullable: true })
  language!: string;

  @Column({ type: 'text', nullable: true })
  address!: string;

  @Column({ type: 'text', nullable: true })
  description!: string;

  @Column({
    name: 'privacy_mode',
    type: 'varchar',
    default: PrivacyMode.PRIVATE,
  })
  privacyMode!: PrivacyMode;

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
