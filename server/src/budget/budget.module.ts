import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Budget } from './entities/budget.entity';
import { BudgetService } from './budget.service';
import { BudgetController } from './budget.controller';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Budget, FamilyMember, FamilyExpense])],
  controllers: [BudgetController],
  providers: [BudgetService],
  exports: [BudgetService],
})
export class BudgetModule {}
