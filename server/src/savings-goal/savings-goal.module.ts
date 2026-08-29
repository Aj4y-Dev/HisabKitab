import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SavingsGoal } from './entities/savings-goal.entity';
import { SavingsGoalService } from './savings-goal.service';
import { SavingsGoalController } from './savings-goal.controller';

@Module({
  imports: [TypeOrmModule.forFeature([SavingsGoal])],
  controllers: [SavingsGoalController],
  providers: [SavingsGoalService],
  exports: [SavingsGoalService],
})
export class SavingsGoalModule {}
