import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { FamilyAccessService } from './family-access.service';

/**
 * Applied to `goals/:goalId/contributions` — there's no familyId in that
 * URL at all, so FamilyAccessGuard can't key off it directly. Mirrors
 * StaffAccessGuard's resolve-then-delegate pattern: look up the goal's
 * own familyId, then run the same ownership check as every other
 * family-nested route. Without this, any caller who knew/guessed a
 * goalId could list, add, or delete contributions — and mutate
 * SavingsGoal.currentBalance — on any family's goal.
 */
@Injectable()
export class GoalAccessGuard implements CanActivate {
  constructor(
    @InjectRepository(SavingsGoal)
    private readonly savingsGoalRepo: Repository<SavingsGoal>,
    private readonly familyAccessService: FamilyAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const goalId = request.params?.goalId as string | undefined;
    const user = request.user;

    if (!goalId) {
      return true;
    }

    if (!user?.id) {
      throw new ForbiddenException('Not authenticated');
    }

    const goal = await this.savingsGoalRepo.findOne({ where: { id: goalId } });

    if (!goal) {
      throw new NotFoundException('Savings goal not found');
    }

    request.familyRole = await this.familyAccessService.assertAccess(
      goal.familyId,
      user.id,
    );
    return true;
  }
}
