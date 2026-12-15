import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  FAMILY_PRIVACY_RESOURCE_KEY,
  FamilyPrivacyResourceKey,
} from './family-privacy-resource.decorator';
import { FamilyViewer } from './family-access.service';
import { PrivacyMode } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { Budget } from 'src/budget/entities/budget.entity';
import { Bill } from 'src/bill/entities/bill.entity';
import { Loan } from 'src/loan/entities/loan.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { Allowance } from 'src/allowance/entities/allowance.entity';
import { GoalContribution } from 'src/goal-contribution/entities/goal-contribution.entity';
import {
  visibleAllowances,
  visibleBills,
  visibleBudgets,
  visibleExpenses,
  visibleGoalContributions,
  visibleIncomes,
  visibleLoans,
  visibleMembers,
  visibleSavingsGoals,
} from './family-privacy.util';

interface PaginatedEnvelope {
  data: unknown[];
  meta: { page: number; limit: number; total: number };
}

function isPaginatedEnvelope(value: unknown): value is PaginatedEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { data?: unknown }).data) &&
    typeof (value as { meta?: unknown }).meta === 'object'
  );
}

const RESOURCE_LABEL: Record<FamilyPrivacyResourceKey, string> = {
  income: 'Income record',
  expense: 'Expense',
  budget: 'Budget',
  bill: 'Bill',
  loan: 'Loan',
  savingsGoal: 'Savings goal',
  allowance: 'Allowance',
  member: 'Family member',
  goalContribution: 'Contribution',
};

/**
 * backend-gaps.md #28: runs every response from a route carrying
 * @FamilyPrivacyResource(...) through the matching `visible*` filter
 * in family-privacy.util.ts, keyed off the Viewer FamilyAccessGuard
 * already resolved onto `request.familyViewer`/`familyPrivacyMode`.
 * Registered once, globally (AccessControlModule), rather than called
 * by hand in every family sub-resource service — a controller/service
 * added later without privacy filtering fails safe (no metadata = this
 * interceptor no-ops = nothing changes), not fails open.
 *
 * Handles three response shapes: a bare array (list endpoints), the
 * shared `{ data, meta }` pagination envelope (none of today's family
 * list endpoints use it, but this stays correct if one starts to), and
 * a single object (`findOne`) — filtered down to nothing on a single
 * object means "this viewer can't see this row," reported as 404
 * rather than leaking that it exists.
 */
@Injectable()
export class FamilyPrivacyInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const resourceKey = this.reflector.getAllAndOverride<
      FamilyPrivacyResourceKey | undefined
    >(FAMILY_PRIVACY_RESOURCE_KEY, [context.getHandler(), context.getClass()]);

    if (!resourceKey) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const viewer = request.familyViewer;
    const privacyMode = request.familyPrivacyMode;

    // No viewer on the request means FamilyAccessGuard didn't run
    // (misconfiguration — this route should never have been decorated
    // without it) — let the response through unfiltered rather than
    // breaking a route this interceptor doesn't actually understand.
    if (!viewer || !privacyMode) {
      return next.handle();
    }

    return next.handle().pipe(
      map((payload: unknown) => {
        if (payload === null || payload === undefined) {
          return payload;
        }

        if (isPaginatedEnvelope(payload)) {
          const filtered = this.applyFilter(
            resourceKey,
            payload.data,
            viewer,
            privacyMode,
          );
          return {
            data: filtered,
            meta: { ...payload.meta, total: filtered.length },
          };
        }

        if (Array.isArray(payload)) {
          return this.applyFilter(resourceKey, payload, viewer, privacyMode);
        }

        const filtered = this.applyFilter(
          resourceKey,
          [payload],
          viewer,
          privacyMode,
        );
        if (filtered.length === 0) {
          throw new NotFoundException(
            `${RESOURCE_LABEL[resourceKey]} not found`,
          );
        }
        return filtered[0];
      }),
    );
  }

  private applyFilter(
    key: FamilyPrivacyResourceKey,
    items: unknown[],
    viewer: FamilyViewer,
    privacyMode: PrivacyMode,
  ): unknown[] {
    switch (key) {
      case 'income':
        return visibleIncomes(items as FamilyIncome[], viewer, privacyMode);
      case 'expense':
        return visibleExpenses(items as FamilyExpense[], viewer);
      case 'budget':
        return visibleBudgets(items as Budget[], viewer);
      case 'bill':
        return visibleBills(items as Bill[], viewer);
      case 'loan':
        return visibleLoans(items as Loan[], viewer);
      case 'savingsGoal':
        return visibleSavingsGoals(items as SavingsGoal[], viewer);
      case 'allowance':
        return visibleAllowances(items as Allowance[], viewer);
      case 'member':
        return visibleMembers(items as FamilyMember[], viewer, privacyMode);
      case 'goalContribution':
        return visibleGoalContributions(items as GoalContribution[], viewer);
    }
  }
}
