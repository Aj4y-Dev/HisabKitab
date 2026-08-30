import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FamilyExpense } from './entities/family-expense.entity';
import { FamilyExpenseService } from './family-expense.service';
import { FamilyExpenseController } from './family-expense.controller';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';

@Module({
  imports: [TypeOrmModule.forFeature([FamilyExpense, FamilyMember])],
  controllers: [FamilyExpenseController],
  providers: [FamilyExpenseService],
  exports: [FamilyExpenseService],
})
export class FamilyExpenseModule {}
