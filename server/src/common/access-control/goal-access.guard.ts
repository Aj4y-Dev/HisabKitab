import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { FamilyAccessService } from './family-access.service';
import { ALLOW_CHILD_WRITE_KEY } from './allow-child-write.decorator';
import { visibleSavingsGoals } from './family-privacy.util';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Applied to `goals/:goalId/contributions` — there's no familyId in that
 * URL at all, so FamilyAccessGuard can't key off it directly. Mirrors
 * StaffAccessGuard's resolve-then-delegate pattern: look up the goal's
 * own familyId, then run the same ownership check as every other
 * family-nested route. Without this, any caller who knew/guessed a
 * goalId could list, add, or delete contributions — and mutate
 * SavingsGoal.currentBalance — on any family's goal.
 *
 * backend-gaps.md #28: also resolves the Viewer/privacyMode (same as
 * FamilyAccessGuard, same request properties) and 404s outright if the
 * goal itself isn't one this viewer is allowed to see at all (e.g. a
 * child on another member's personal, non-shared goal) — its
 * contributions must never be reachable via a side-channel just
 * because the parent goal's own visibility check lives in a different
 * controller. Enforces the same default child-write block as
 * FamilyAccessGuard.
 */
@Injectable()
export class GoalAccessGuard implements CanActivate {
  constructor(
    @InjectRepository(SavingsGoal)
    private readonly savingsGoalRepo: Repository<SavingsGoal>,
    private readonly familyAccessService: FamilyAccessService,
    private readonly reflector: Reflector,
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

    const { viewer, privacyMode } =
      await this.familyAccessService.resolveAccessContext(
        goal.familyId,
        user.id,
      );

    if (visibleSavingsGoals([goal], viewer).length === 0) {
      throw new NotFoundException('Savings goal not found');
    }

    request.familyRole =
      viewer.role === 'admin' && viewer.memberId === null
        ? 'OWNER'
        : viewer.role;
    request.familyViewer = viewer;
    request.familyPrivacyMode = privacyMode;

    if (viewer.role === 'child' && MUTATING_METHODS.has(request.method)) {
      const allowChildWrite = this.reflector.getAllAndOverride<boolean>(
        ALLOW_CHILD_WRITE_KEY,
        [context.getHandler(), context.getClass()],
      );
      if (!allowChildWrite) {
        throw new ForbiddenException(
          'A child member cannot make changes in this family workspace',
        );
      }
    }

    return true;
  }
}
