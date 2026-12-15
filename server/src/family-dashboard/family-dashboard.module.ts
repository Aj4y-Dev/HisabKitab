import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Family } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { Budget } from 'src/budget/entities/budget.entity';
import { Bill } from 'src/bill/entities/bill.entity';
import { Loan } from 'src/loan/entities/loan.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { Allowance } from 'src/allowance/entities/allowance.entity';
import { FamilyDashboardService } from './family-dashboard.service';
import { FamilyDashboardController } from './family-dashboard.controller';
import { AccessControlModule } from 'src/common/access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Family,
      FamilyMember,
      FamilyIncome,
      FamilyExpense,
      Budget,
      Bill,
      Loan,
      SavingsGoal,
      Allowance,
    ]),
    AccessControlModule,
  ],
  controllers: [FamilyDashboardController],
  providers: [FamilyDashboardService],
})
export class FamilyDashboardModule {}
