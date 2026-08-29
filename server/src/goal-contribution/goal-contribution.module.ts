import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GoalContribution } from './entities/goal-contribution.entity';
import { GoalContributionService } from './goal-contribution.service';
import { GoalContributionController } from './goal-contribution.controller';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';

@Module({
  imports: [TypeOrmModule.forFeature([GoalContribution, SavingsGoal])],
  controllers: [GoalContributionController],
  providers: [GoalContributionService],
  exports: [GoalContributionService],
})
export class GoalContributionModule {}
