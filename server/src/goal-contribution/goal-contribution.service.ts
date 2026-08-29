import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { GoalContribution } from './entities/goal-contribution.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { CreateGoalContributionDto } from './dto/create-goal-contribution.dto';

@Injectable()
export class GoalContributionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(GoalContribution)
    private readonly contributionRepo: Repository<GoalContribution>,
  ) {}

  async findAllForGoal(goalId: string): Promise<GoalContribution[]> {
    return this.contributionRepo.find({
      where: { goalId },
      relations: { member: true },
      order: { date: 'DESC' },
    });
  }

  /**
   * Records a contribution and bumps SavingsGoal.currentBalance atomically
   * in the same transaction, using a row lock so two members contributing
   * at the same instant can't race each other into an inconsistent balance.
   */
  async recordContribution(
    goalId: string,
    dto: CreateGoalContributionDto,
  ): Promise<GoalContribution> {
    return this.dataSource.transaction(async (manager) => {
      const goal = await manager.findOne(SavingsGoal, {
        where: { id: goalId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!goal) {
        throw new NotFoundException('Savings goal not found');
      }

      goal.currentBalance = Number(goal.currentBalance) + dto.amount;
      await manager.save(SavingsGoal, goal);

      const contribution = manager.create(GoalContribution, {
        goalId,
        memberId: dto.memberId,
        amount: dto.amount,
        date: dto.date ? new Date(dto.date) : new Date(),
      });

      return manager.save(GoalContribution, contribution);
    });
  }

  /**
   * Reverses the goal's currentBalance so deleting a contribution doesn't
   * leave the goal total overstated — same atomic-lock pattern as above.
   */
  async remove(id: string, goalId: string): Promise<void> {
    const contribution = await this.contributionRepo.findOne({
      where: { id, goalId },
    });

    if (!contribution) {
      throw new NotFoundException('Contribution not found');
    }

    await this.dataSource.transaction(async (manager) => {
      const goal = await manager.findOne(SavingsGoal, {
        where: { id: goalId },
        lock: { mode: 'pessimistic_write' },
      });

      if (goal) {
        goal.currentBalance =
          Number(goal.currentBalance) - Number(contribution.amount);
        await manager.save(SavingsGoal, goal);
      }

      await manager.remove(GoalContribution, contribution);
    });
  }
}
