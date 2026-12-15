import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Family } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { Budget, BudgetPeriod } from 'src/budget/entities/budget.entity';
import { Bill, BillStatus } from 'src/bill/entities/bill.entity';
import { Loan, LoanStatus } from 'src/loan/entities/loan.entity';
import {
  SavingsGoal,
  SavingsGoalStatus,
} from 'src/savings-goal/entities/savings-goal.entity';
import { Allowance } from 'src/allowance/entities/allowance.entity';
import { FamilyViewer } from 'src/common/access-control/family-access.service';
import {
  visibleIncomes,
  visibleExpenses,
  visibleBudgets,
  visibleBills,
  visibleLoans,
  visibleSavingsGoals,
  visibleAllowances,
} from 'src/common/access-control/family-privacy.util';
import { adToBs } from 'src/common/utils/nepali-date.util';
import { FamilyDashboardQueryDto } from './dto/family-dashboard-query.dto';
import {
  FamilyDashboardBudgetHealthDto,
  FamilyDashboardChildResponseDto,
  FamilyDashboardResponseDto,
  GoalSummaryDto,
} from './dto/family-dashboard-response.dto';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function goalSummary(goal: SavingsGoal): GoalSummaryDto {
  return {
    id: goal.id,
    name: goal.name,
    targetAmount: Number(goal.targetAmount),
    currentBalance: Number(goal.currentBalance),
    percent:
      Number(goal.targetAmount) > 0
        ? round2(
            (Number(goal.currentBalance) / Number(goal.targetAmount)) * 100,
          )
        : 0,
  };
}

function budgetStatus(percent: number): 'green' | 'amber' | 'red' {
  if (percent > 100) return 'red';
  if (percent >= 80) return 'amber';
  return 'green';
}

@Injectable()
export class FamilyDashboardService {
  constructor(
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(FamilyMember)
    private readonly memberRepo: Repository<FamilyMember>,
    @InjectRepository(FamilyIncome)
    private readonly incomeRepo: Repository<FamilyIncome>,
    @InjectRepository(FamilyExpense)
    private readonly expenseRepo: Repository<FamilyExpense>,
    @InjectRepository(Budget)
    private readonly budgetRepo: Repository<Budget>,
    @InjectRepository(Bill)
    private readonly billRepo: Repository<Bill>,
    @InjectRepository(Loan)
    private readonly loanRepo: Repository<Loan>,
    @InjectRepository(SavingsGoal)
    private readonly goalRepo: Repository<SavingsGoal>,
    @InjectRepository(Allowance)
    private readonly allowanceRepo: Repository<Allowance>,
  ) {}

  async getSummary(
    familyId: string,
    viewer: FamilyViewer,
    query: FamilyDashboardQueryDto,
  ): Promise<FamilyDashboardChildResponseDto | FamilyDashboardResponseDto> {
    if (viewer.role === 'child') {
      return this.buildChildDashboard(familyId, viewer);
    }

    const family = await this.familyRepo.findOneByOrFail({ id: familyId });
    return this.buildFullDashboard(familyId, viewer, family, query);
  }

  private async buildChildDashboard(
    familyId: string,
    viewer: FamilyViewer,
  ): Promise<FamilyDashboardChildResponseDto> {
    const [allowances, goals] = await Promise.all([
      this.allowanceRepo.find({ where: { familyId } }),
      this.goalRepo.find({ where: { familyId } }),
    ]);

    const allowance = visibleAllowances(allowances, viewer)[0] ?? null;
    const visibleGoals = visibleSavingsGoals(goals, viewer);
    const ownGoals = visibleGoals.filter((g) => g.ownerId === viewer.memberId);
    const sharedGoals = visibleGoals.filter((g) => g.ownerId === null);

    return {
      viewerRole: 'child',
      allowance: allowance
        ? {
            amount: Number(allowance.amount),
            period: allowance.period,
            spendingLimit:
              allowance.spendingLimit === null
                ? null
                : Number(allowance.spendingLimit),
          }
        : null,
      ownGoals: ownGoals.map(goalSummary),
      sharedGoals: sharedGoals.map(goalSummary),
    };
  }

  private async buildFullDashboard(
    familyId: string,
    viewer: FamilyViewer,
    family: Family,
    query: FamilyDashboardQueryDto,
  ): Promise<FamilyDashboardResponseDto> {
    const { start, end, prevStart, prevEnd } = this.monthRange(query.month);
    const bsLabel = adToBs(start).format('MMMM YYYY');
    const adLabel = start.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    const [
      allIncomes,
      allExpenses,
      allBudgets,
      allBills,
      allLoans,
      allGoals,
      members,
    ] = await Promise.all([
      this.incomeRepo.find({ where: { familyId } }),
      this.expenseRepo.find({ where: { familyId } }),
      this.budgetRepo.find({ where: { familyId } }),
      this.billRepo.find({ where: { familyId } }),
      this.loanRepo.find({ where: { familyId } }),
      this.goalRepo.find({ where: { familyId } }),
      this.memberRepo.find({ where: { family_id: familyId } }),
    ]);

    const incomes = visibleIncomes(allIncomes, viewer, family.privacyMode);
    const expenses = visibleExpenses(allExpenses, viewer);
    const budgets = visibleBudgets(allBudgets, viewer);
    const bills = visibleBills(allBills, viewer);
    const loans = visibleLoans(allLoans, viewer);
    const goals = visibleSavingsGoals(allGoals, viewer);

    const inRange = (date: Date, s: Date, e: Date) => date >= s && date < e;

    const thisMonthIncomes = incomes.filter((i) =>
      inRange(new Date(i.date), start, end),
    );
    const anyIncomeHidden = thisMonthIncomes.some((i) => i.amountHidden);
    const incomeThisMonth = round2(
      thisMonthIncomes.reduce((s, i) => s + (i.amount ?? 0), 0),
    );

    const thisMonthExpenses = expenses.filter((e) =>
      inRange(new Date(e.date), start, end),
    );
    const lastMonthExpenses = expenses.filter((e) =>
      inRange(new Date(e.date), prevStart, prevEnd),
    );
    const expensesThisMonth = round2(
      thisMonthExpenses.reduce((s, e) => s + Number(e.amount), 0),
    );
    const expensesLastMonth = round2(
      lastMonthExpenses.reduce((s, e) => s + Number(e.amount), 0),
    );
    const expensesChangePercent =
      expensesLastMonth > 0
        ? round2(
            ((expensesThisMonth - expensesLastMonth) / expensesLastMonth) * 100,
          )
        : null;

    const savedThisMonth = round2(incomeThisMonth - expensesThisMonth);
    const savingsRatePercent =
      incomeThisMonth > 0
        ? round2((savedThisMonth / incomeThisMonth) * 100)
        : null;

    const budgetRows = await this.buildBudgetHealth(familyId, budgets);
    const budgetLimitTotal = round2(
      budgetRows.reduce((s, b) => s + b.limitAmount, 0),
    );
    const budgetSpentTotal = round2(
      budgetRows.reduce((s, b) => s + b.spent, 0),
    );
    const budgetRemaining = round2(budgetLimitTotal - budgetSpentTotal);

    const categoryTotals = (items: FamilyExpense[]) => {
      const totals = new Map<string, number>();
      for (const e of items) {
        totals.set(
          e.category,
          round2((totals.get(e.category) ?? 0) + Number(e.amount)),
        );
      }
      return totals;
    };
    const thisMonthByCategory = categoryTotals(thisMonthExpenses);
    const lastMonthByCategory = categoryTotals(lastMonthExpenses);
    const spendingByCategory = [...thisMonthByCategory.entries()]
      .map(([category, amount]) => ({
        category,
        amount,
        lastMonthAmount: lastMonthByCategory.get(category) ?? 0,
        budgetLimit:
          budgets.find((b) => b.category === category && b.memberId === null)
            ?.limitAmount ?? null,
      }))
      .sort((a, b) => b.amount - a.amount);

    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const dueSoonBills = bills
      .filter(
        (b) =>
          b.status !== BillStatus.PAID &&
          b.status !== BillStatus.CANCELLED &&
          new Date(b.dueDate) <= in7Days,
      )
      .map((b) => ({
        id: b.id,
        familyId: b.familyId,
        name: b.name,
        amount: Number(b.amount),
        frequency: b.frequency,
        dueDate: new Date(b.dueDate).toISOString(),
        paidBy: b.paidBy,
        status: b.status,
        nextDue: b.nextDue ? new Date(b.nextDue).toISOString() : null,
        isOverdue: b.status === BillStatus.OVERDUE || new Date(b.dueDate) < now,
      }))
      .sort(
        (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime(),
      );

    const dueSoonLoanEmis = loans
      .filter(
        (l) =>
          l.status === LoanStatus.ACTIVE &&
          l.dueDate &&
          new Date(l.dueDate) <= in7Days,
      )
      .map((l) => ({
        loanId: l.id,
        lender: l.lender || l.type,
        emiAmount: l.emiAmount ?? 0,
        dueDate: new Date(l.dueDate as Date).toISOString(),
      }))
      .sort(
        (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime(),
      );

    const savingsGoalsTop3 = [...goals]
      .filter((g) => g.status === SavingsGoalStatus.ACTIVE)
      .sort(
        (a, b) =>
          Number(b.currentBalance) / Math.max(1, Number(b.targetAmount)) -
          Number(a.currentBalance) / Math.max(1, Number(a.targetAmount)),
      )
      .slice(0, 3)
      .map(goalSummary);

    const recentTransactions = [
      ...thisMonthIncomes.map((i) => ({
        type: 'income' as const,
        id: i.id,
        date: new Date(i.date).toISOString(),
        amount: i.amount,
        amountHidden: i.amountHidden,
        label: i.category ?? '',
        memberId: i.memberId,
      })),
      ...thisMonthExpenses.map((e) => ({
        type: 'expense' as const,
        id: e.id,
        date: new Date(e.date).toISOString(),
        amount: Number(e.amount),
        amountHidden: false,
        label: e.category,
        memberId: e.memberId,
      })),
    ]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 8)
      .map((t) => ({
        ...t,
        memberName: members.find((m) => m.id === t.memberId)?.name ?? 'Shared',
      }));

    const insights: string[] = [];
    for (const row of spendingByCategory) {
      if (row.lastMonthAmount > 0) {
        const changePct = round2(
          ((row.amount - row.lastMonthAmount) / row.lastMonthAmount) * 100,
        );
        if (Math.abs(changePct) >= 15) {
          insights.push(
            `${row.category} is ${Math.abs(changePct)}% ${changePct > 0 ? 'higher' : 'lower'} than last month.`,
          );
        }
      }
      if (insights.length >= 2) break;
    }

    const hasAnyData =
      members.length > 1 ||
      allIncomes.length > 0 ||
      allBudgets.length > 0 ||
      allBills.length > 0 ||
      allGoals.length > 0;
    const setupChecklist = hasAnyData
      ? null
      : {
          hasMembers: members.length > 1,
          hasIncome: allIncomes.length > 0,
          hasBudget: allBudgets.length > 0,
          hasBills: allBills.length > 0,
          hasGoal: allGoals.length > 0,
        };

    return {
      viewerRole: viewer.role as 'admin' | 'adult',
      month: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
      monthLabelBs: bsLabel,
      monthLabelAd: adLabel,
      kpis: {
        incomeThisMonth,
        incomeHidden: anyIncomeHidden,
        expensesThisMonth,
        expensesChangePercent,
        savedThisMonth,
        savingsRatePercent,
        budgetRemaining,
        budgetLimitTotal,
      },
      spendingByCategory,
      dueSoon: { bills: dueSoonBills, loanEmis: dueSoonLoanEmis },
      budgetHealth: budgetRows,
      savingsGoalsTop3,
      recentTransactions,
      insights: insights.slice(0, 2),
      setupChecklist,
    };
  }

  private monthRange(monthParam?: string): {
    start: Date;
    end: Date;
    prevStart: Date;
    prevEnd: Date;
  } {
    const now = new Date();
    const [y, m] =
      monthParam && /^\d{4}-\d{2}$/.test(monthParam)
        ? monthParam.split('-').map(Number)
        : [now.getFullYear(), now.getMonth() + 1];
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 1);
    const prevStart = new Date(y, m - 2, 1);
    const prevEnd = start;
    return { start, end, prevStart, prevEnd };
  }

  /**
   * Same period/spend semantics as BudgetService.getProgress (the real
   * GET .../budgets/:id/progress endpoint) — `spent` always reflects the
   * TRUE total against this budget's scope, not the viewer-filtered
   * expense list, same as that endpoint. `daysLeft`/`pace` need a
   * concrete period end even for a recurring budget with no fixed
   * `endDate`, so those two (only) resolve the budget's *current* cycle
   * the same way the old mock did — this doesn't change what `spent`
   * means, only what window "time elapsed" is measured against.
   */
  private async buildBudgetHealth(
    familyId: string,
    budgets: Budget[],
  ): Promise<FamilyDashboardBudgetHealthDto[]> {
    return Promise.all(
      budgets.map(async (budget) => {
        const { start, end } = this.currentBudgetPeriodRange(budget);

        const qb = this.expenseRepo
          .createQueryBuilder('expense')
          .where('expense.family_id = :familyId', { familyId })
          .andWhere('expense.date >= :start', { start });
        if (budget.category) {
          qb.andWhere('expense.category = :category', {
            category: budget.category,
          });
        }
        if (budget.memberId) {
          qb.andWhere('expense.member_id = :memberId', {
            memberId: budget.memberId,
          });
        }
        if (budget.endDate) {
          qb.andWhere('expense.date <= :end', { end: budget.endDate });
        } else {
          qb.andWhere('expense.date < :end', { end });
        }
        const row = await qb
          .select('COALESCE(SUM(expense.amount), 0)', 'total')
          .getRawOne<{ total: string }>();

        const spent = round2(Number(row?.total ?? 0));
        const limitAmount = Number(budget.limitAmount);
        const percent =
          limitAmount > 0 ? round2((spent / limitAmount) * 100) : 0;

        const now = new Date();
        const daysLeft = Math.max(
          0,
          Math.ceil((end.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)),
        );
        const totalDays = Math.max(
          1,
          Math.ceil((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)),
        );
        const elapsedDays = Math.min(totalDays, totalDays - daysLeft);
        const timeElapsedPercent = round2((elapsedDays / totalDays) * 100);

        return {
          budgetId: budget.id,
          category: budget.category || 'All categories',
          memberId: budget.memberId,
          limitAmount,
          spent,
          percent,
          status: budgetStatus(percent),
          daysLeft,
          pace: percent > timeElapsedPercent ? 'over_pace' : 'on_pace',
        };
      }),
    );
  }

  private currentBudgetPeriodRange(budget: Budget): { start: Date; end: Date } {
    if (budget.endDate) {
      return {
        start: new Date(budget.startDate),
        end: new Date(budget.endDate),
      };
    }
    const now = new Date();
    if (budget.period === BudgetPeriod.YEARLY) {
      return {
        start: new Date(now.getFullYear(), 0, 1),
        end: new Date(now.getFullYear() + 1, 0, 1),
      };
    }
    if (budget.period === BudgetPeriod.WEEKLY) {
      const start = new Date(budget.startDate);
      const periodMs = 7 * 24 * 60 * 60 * 1000;
      const periodsElapsed = Math.max(
        0,
        Math.floor((now.getTime() - start.getTime()) / periodMs),
      );
      const periodStart = new Date(start.getTime() + periodsElapsed * periodMs);
      return {
        start: periodStart,
        end: new Date(periodStart.getTime() + periodMs),
      };
    }
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
    };
  }
}
