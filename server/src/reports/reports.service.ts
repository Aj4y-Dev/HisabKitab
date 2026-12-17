import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Invoice, InvoiceStatus } from 'src/invoice/entities/invoice.entity';
import { Product } from 'src/product/entities/product.entity';
import { Expense } from 'src/expense/entities/expense.entity';
import { Supplier } from 'src/supplier/entities/supplier.entity';
import { Loan } from 'src/loan/entities/loan.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { InvoiceItemService } from 'src/invoice-item/invoice-item.service';
import { PurchaseItemService } from 'src/purchase-item/purchase-item.service';
import { FamilyIncomeService } from 'src/family-income/family-income.service';
import { BudgetService } from 'src/budget/budget.service';
import { FamilyViewer } from 'src/common/access-control/family-access.service';
import { PrivacyMode } from 'src/families/entities/family.entity';
import {
  isChildViewer,
  visibleBudgets,
} from 'src/common/access-control/family-privacy.util';
import { SalesSummaryGroupBy } from './dto/reports-query.dto';
import { SalesSummaryDto } from './dto/sales-summary.dto';
import { ProductPerformanceDto } from './dto/product-performance.dto';
import { ProfitEstimateDto } from './dto/profit-estimate.dto';
import { ReceivablesAgingDto } from './dto/receivables-aging.dto';
import { PayablesBySupplierDto } from './dto/payables-by-supplier.dto';
import { ExpensesByCategoryDto } from './dto/expenses-by-category.dto';
import { FamilyMonthlySummaryDto } from './dto/family-monthly-summary.dto';
import { IncomeReportDto } from './dto/income-report.dto';
import { FamilyExpensesByCategoryDto } from './dto/family-expenses-by-category.dto';
import { BudgetVsActualDto } from './dto/budget-vs-actual.dto';
import { DebtOverviewDto } from './dto/debt-overview.dto';

// Same "a Paid-anything-else invoice is a sale, a DRAFT/CANCELLED one
// never was" rule DashboardService already applies to every sales
// figure — every business report in this module filters the same way.
const NON_SALE_STATUSES = [InvoiceStatus.DRAFT, InvoiceStatus.CANCELLED];
const TOP_SLOW_MOVERS_LIMIT = 10;

function toNumber(value: string | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(Loan)
    private readonly loanRepo: Repository<Loan>,
    @InjectRepository(FamilyIncome)
    private readonly familyIncomeRepo: Repository<FamilyIncome>,
    @InjectRepository(FamilyExpense)
    private readonly familyExpenseRepo: Repository<FamilyExpense>,
    private readonly invoiceItemService: InvoiceItemService,
    private readonly purchaseItemService: PurchaseItemService,
    private readonly familyIncomeService: FamilyIncomeService,
    private readonly budgetService: BudgetService,
  ) {}

  // ───────────────────────── Business reports ─────────────────────────

  /**
   * Daily/weekly/monthly buckets, cash vs credit — one GROUP BY query,
   * bucketed with Postgres's own date_trunc (same function
   * DashboardService's sales trend already uses) rather than bucketing
   * rows in application code.
   */
  async getSalesSummary(
    businessId: string,
    groupBy: SalesSummaryGroupBy = 'day',
    from?: string,
    to?: string,
  ): Promise<SalesSummaryDto> {
    const qb = this.invoiceRepo
      .createQueryBuilder('invoice')
      .select(`date_trunc('${groupBy}', invoice.created_at)`, 'period')
      .addSelect(
        `COALESCE(SUM(CASE WHEN invoice.payment_method != 'CREDIT' THEN invoice.total ELSE 0 END), 0)`,
        'cash',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN invoice.payment_method = 'CREDIT' THEN invoice.total ELSE 0 END), 0)`,
        'credit',
      )
      .addSelect('COALESCE(SUM(invoice.total), 0)', 'total')
      .addSelect('COUNT(*)', 'invoiceCount')
      .where('invoice.business_id = :businessId', { businessId })
      .andWhere('invoice.status NOT IN (:...excluded)', {
        excluded: NON_SALE_STATUSES,
      })
      .groupBy(`date_trunc('${groupBy}', invoice.created_at)`)
      .orderBy('period', 'ASC');

    if (from) qb.andWhere('invoice.created_at >= :from', { from });
    if (to) qb.andWhere('invoice.created_at <= :to', { to });

    const rows = await qb.getRawMany<{
      period: Date;
      cash: string;
      credit: string;
      total: string;
      invoiceCount: string;
    }>();

    return {
      buckets: rows.map((r) => ({
        period: new Date(r.period).toISOString(),
        cash: toNumber(r.cash),
        credit: toNumber(r.credit),
        total: toNumber(r.total),
        invoiceCount: toNumber(r.invoiceCount),
      })),
    };
  }

  /**
   * Every active product, zero-sold ones included — units/revenue come
   * from InvoiceItemService's existing sold-aggregate (reused rather
   * than re-querying), left-merged over the full product list so a
   * product that sold nothing still shows up (as the slowest mover of
   * all, not silently absent).
   */
  async getProductPerformance(
    businessId: string,
    from?: string,
    to?: string,
  ): Promise<ProductPerformanceDto> {
    const [sold, products] = await Promise.all([
      this.invoiceItemService.getProductSalesSummary(
        businessId,
        from ? new Date(from) : undefined,
        to ? new Date(to) : undefined,
      ),
      this.productRepo.find({ where: { businessId } }),
    ]);

    const soldByProduct = new Map(sold.map((s) => [s.productId, s]));
    const rows = products.map((p) => {
      const match = soldByProduct.get(p.id);
      return {
        productId: p.id,
        productName: p.name,
        unitsSold: match?.totalQuantity ?? 0,
        revenue: match?.totalRevenue ?? 0,
      };
    });

    const byRevenueDesc = [...rows].sort((a, b) => b.revenue - a.revenue);
    const byRevenueAsc = [...rows].sort((a, b) => a.revenue - b.revenue);

    return {
      products: byRevenueDesc,
      topMovers: byRevenueDesc.slice(0, TOP_SLOW_MOVERS_LIMIT),
      slowMovers: byRevenueAsc.slice(0, TOP_SLOW_MOVERS_LIMIT),
    };
  }

  /**
   * revenue - COGS - expenses. COGS uses each product's AVERAGE
   * purchase cost to date (PurchaseItemService.getProductCostSummary,
   * reused as-is), not the period range — "average cost" has always
   * meant cost history overall, same as the existing product-costs
   * report already means.
   */
  async getProfitEstimate(
    businessId: string,
    from?: string,
    to?: string,
  ): Promise<ProfitEstimateDto> {
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;

    const revenueQb = this.invoiceRepo
      .createQueryBuilder('invoice')
      .select('COALESCE(SUM(invoice.total), 0)', 'revenue')
      .where('invoice.business_id = :businessId', { businessId })
      .andWhere('invoice.status NOT IN (:...excluded)', {
        excluded: NON_SALE_STATUSES,
      });
    if (from) revenueQb.andWhere('invoice.created_at >= :from', { from });
    if (to) revenueQb.andWhere('invoice.created_at <= :to', { to });

    const expensesQb = this.expenseRepo
      .createQueryBuilder('expense')
      .select('COALESCE(SUM(expense.amount), 0)', 'total')
      .where('expense.business_id = :businessId', { businessId });
    if (from) expensesQb.andWhere('expense.date >= :from', { from });
    if (to) expensesQb.andWhere('expense.date <= :to', { to });

    const [revenueRow, sold, avgCosts, expensesRow] = await Promise.all([
      revenueQb.getRawOne<{ revenue: string }>(),
      this.invoiceItemService.getProductSalesSummary(
        businessId,
        fromDate,
        toDate,
      ),
      this.purchaseItemService.getProductCostSummary(businessId),
      expensesQb.getRawOne<{ total: string }>(),
    ]);

    const avgCostByProduct = new Map(
      avgCosts.map((c) => [c.productId, c.avgUnitCost]),
    );
    const cogs = sold.reduce(
      (sum, s) =>
        sum + s.totalQuantity * (avgCostByProduct.get(s.productId) ?? 0),
      0,
    );

    const revenue = toNumber(revenueRow?.revenue);
    const expenses = toNumber(expensesRow?.total);

    return {
      revenue,
      cogs,
      expenses,
      profit: revenue - cogs - expenses,
    };
  }

  /**
   * Standard AR-aging shape, bucketed by (now - invoice.created_at) —
   * the real Invoice entity has no separate due-date column, so age is
   * measured from issue date. Only invoices with a positive outstanding
   * balance (total - amountPaid) are included.
   */
  async getReceivablesAging(businessId: string): Promise<ReceivablesAgingDto> {
    const rows = await this.invoiceRepo
      .createQueryBuilder('invoice')
      .innerJoin('invoice.customer', 'customer')
      .select('invoice.customer_id', 'customerId')
      .addSelect('customer.name', 'customerName')
      .addSelect(
        `COALESCE(SUM(CASE WHEN EXTRACT(DAY FROM (now() - invoice.created_at)) <= 30 THEN invoice.total - invoice.amount_paid ELSE 0 END), 0)`,
        'current',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN EXTRACT(DAY FROM (now() - invoice.created_at)) BETWEEN 31 AND 60 THEN invoice.total - invoice.amount_paid ELSE 0 END), 0)`,
        'days31To60',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN EXTRACT(DAY FROM (now() - invoice.created_at)) BETWEEN 61 AND 90 THEN invoice.total - invoice.amount_paid ELSE 0 END), 0)`,
        'days61To90',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN EXTRACT(DAY FROM (now() - invoice.created_at)) > 90 THEN invoice.total - invoice.amount_paid ELSE 0 END), 0)`,
        'days90Plus',
      )
      .addSelect(
        'COALESCE(SUM(invoice.total - invoice.amount_paid), 0)',
        'total',
      )
      .where('invoice.business_id = :businessId', { businessId })
      .andWhere('invoice.status NOT IN (:...excluded)', {
        excluded: NON_SALE_STATUSES,
      })
      .andWhere('(invoice.total - invoice.amount_paid) > 0.01')
      .groupBy('invoice.customer_id')
      .addGroupBy('customer.name')
      .orderBy('total', 'DESC')
      .getRawMany<{
        customerId: string;
        customerName: string;
        current: string;
        days31To60: string;
        days61To90: string;
        days90Plus: string;
        total: string;
      }>();

    const customers = rows.map((r) => ({
      customerId: r.customerId,
      customerName: r.customerName,
      current: toNumber(r.current),
      days31To60: toNumber(r.days31To60),
      days61To90: toNumber(r.days61To90),
      days90Plus: toNumber(r.days90Plus),
      total: toNumber(r.total),
    }));

    const totals = customers.reduce(
      (acc, c) => ({
        current: acc.current + c.current,
        days31To60: acc.days31To60 + c.days31To60,
        days61To90: acc.days61To90 + c.days61To90,
        days90Plus: acc.days90Plus + c.days90Plus,
        total: acc.total + c.total,
      }),
      { current: 0, days31To60: 0, days61To90: 0, days90Plus: 0, total: 0 },
    );

    return { customers, totals };
  }

  /** Supplier.outstanding is the already-maintained ledger balance (same column DashboardService's payables figure sums) — just filtered/sorted per-supplier here instead of summed into one total. */
  async getPayablesBySupplier(
    businessId: string,
  ): Promise<PayablesBySupplierDto> {
    const rows = await this.supplierRepo.find({
      where: { businessId },
      order: { outstanding: 'DESC' },
    });
    const suppliers = rows
      .filter((s) => Number(s.outstanding) > 0)
      .map((s) => ({
        supplierId: s.id,
        supplierName: s.name,
        outstanding: Number(s.outstanding),
      }));
    return {
      suppliers,
      total: suppliers.reduce((sum, s) => sum + s.outstanding, 0),
    };
  }

  async getExpensesByCategory(
    businessId: string,
    from?: string,
    to?: string,
  ): Promise<ExpensesByCategoryDto> {
    const qb = this.expenseRepo
      .createQueryBuilder('expense')
      .select(`COALESCE(expense.category, 'Uncategorized')`, 'category')
      .addSelect('COALESCE(SUM(expense.amount), 0)', 'total')
      .where('expense.business_id = :businessId', { businessId })
      .groupBy(`COALESCE(expense.category, 'Uncategorized')`)
      .orderBy('total', 'DESC');

    if (from) qb.andWhere('expense.date >= :from', { from });
    if (to) qb.andWhere('expense.date <= :to', { to });

    const rows = await qb.getRawMany<{ category: string; total: string }>();
    return {
      categories: rows.map((r) => ({
        category: r.category,
        total: toNumber(r.total),
      })),
    };
  }

  // ───────────────────────── Family reports ─────────────────────────

  /**
   * Household-wide monthly income/expense/net, date_trunc-bucketed.
   * Never shown to a child (same rule as every family financial
   * resource). Under PRIVATE privacy mode, a non-admin viewer's income
   * figure only includes their OWN income — summing everyone's true
   * income into one visible total would let them back out another
   * member's hidden amount by subtracting their own from it, exactly
   * the side channel family-privacy.ts's amount redaction exists to
   * close. Expenses always follow the normal shared-or-own visibility
   * rule regardless of privacy mode (expenses aren't redacted by
   * amount, only included/excluded by row).
   */
  async getFamilyMonthlySummary(
    familyId: string,
    viewer: FamilyViewer,
    privacyMode: PrivacyMode,
    from?: string,
    to?: string,
  ): Promise<FamilyMonthlySummaryDto> {
    if (isChildViewer(viewer)) {
      return { months: [] };
    }

    const incomeQb = this.familyIncomeRepo
      .createQueryBuilder('income')
      .select("date_trunc('month', income.date)", 'month')
      .addSelect('COALESCE(SUM(income.amount), 0)', 'total')
      .where('income.family_id = :familyId', { familyId })
      .groupBy("date_trunc('month', income.date)");
    if (from) incomeQb.andWhere('income.date >= :from', { from });
    if (to) incomeQb.andWhere('income.date <= :to', { to });
    if (viewer.role !== 'admin' && privacyMode === PrivacyMode.PRIVATE) {
      incomeQb.andWhere('income.member_id = :memberId', {
        memberId: viewer.memberId,
      });
    }

    const expenseQb = this.familyExpenseRepo
      .createQueryBuilder('expense')
      .select("date_trunc('month', expense.date)", 'month')
      .addSelect('COALESCE(SUM(expense.amount), 0)', 'total')
      .where('expense.family_id = :familyId', { familyId })
      .groupBy("date_trunc('month', expense.date)");
    if (from) expenseQb.andWhere('expense.date >= :from', { from });
    if (to) expenseQb.andWhere('expense.date <= :to', { to });
    if (viewer.role !== 'admin') {
      expenseQb.andWhere(
        '(expense.is_shared = true OR expense.member_id = :memberId)',
        {
          memberId: viewer.memberId,
        },
      );
    }

    const [incomeRows, expenseRows] = await Promise.all([
      incomeQb.getRawMany<{ month: Date; total: string }>(),
      expenseQb.getRawMany<{ month: Date; total: string }>(),
    ]);

    const monthKey = (d: Date) => new Date(d).toISOString().slice(0, 7);
    const incomeByMonth = new Map(
      incomeRows.map((r) => [monthKey(r.month), toNumber(r.total)]),
    );
    const expenseByMonth = new Map(
      expenseRows.map((r) => [monthKey(r.month), toNumber(r.total)]),
    );
    const allMonths = [
      ...new Set([...incomeByMonth.keys(), ...expenseByMonth.keys()]),
    ].sort();

    return {
      months: allMonths.map((key) => {
        const income = incomeByMonth.get(key) ?? 0;
        const expenses = expenseByMonth.get(key) ?? 0;
        return { month: `${key}-01`, income, expenses, net: income - expenses };
      }),
    };
  }

  /**
   * `bySource` is a household-level total never attributed to one
   * person — visible in full to any non-child viewer even under
   * PRIVATE mode (matching visibleIncomes's own "household awareness
   * survives" rule). `byMember` reuses FamilyIncomeService's existing,
   * already-tested per-member redaction exactly.
   */
  async getIncomeReport(
    familyId: string,
    viewer: FamilyViewer,
    privacyMode: PrivacyMode,
    from?: string,
    to?: string,
  ): Promise<IncomeReportDto> {
    if (isChildViewer(viewer)) {
      return { bySource: [], byMember: [] };
    }

    const qb = this.familyIncomeRepo
      .createQueryBuilder('income')
      .select(`COALESCE(income.source, 'Other')`, 'source')
      .addSelect('COALESCE(SUM(income.amount), 0)', 'total')
      .where('income.family_id = :familyId', { familyId })
      .groupBy(`COALESCE(income.source, 'Other')`)
      .orderBy('total', 'DESC');
    if (from) qb.andWhere('income.date >= :from', { from });
    if (to) qb.andWhere('income.date <= :to', { to });

    const [sourceRows, byMember] = await Promise.all([
      qb.getRawMany<{ source: string; total: string }>(),
      this.familyIncomeService.getMemberSummary(
        familyId,
        viewer,
        privacyMode,
        from,
        to,
      ),
    ]);

    return {
      bySource: sourceRows.map((r) => ({
        source: r.source,
        total: toNumber(r.total),
      })),
      byMember,
    };
  }

  /** Same shared-or-own row visibility as visibleExpenses, expressed directly in SQL rather than filtering loaded rows. */
  async getFamilyExpensesByCategory(
    familyId: string,
    viewer: FamilyViewer,
    from?: string,
    to?: string,
  ): Promise<FamilyExpensesByCategoryDto> {
    if (isChildViewer(viewer)) {
      return { categories: [] };
    }

    const qb = this.familyExpenseRepo
      .createQueryBuilder('expense')
      .select(`COALESCE(expense.category, 'Uncategorized')`, 'category')
      .addSelect('COALESCE(SUM(expense.amount), 0)', 'total')
      .where('expense.family_id = :familyId', { familyId })
      .groupBy(`COALESCE(expense.category, 'Uncategorized')`)
      .orderBy('total', 'DESC');
    if (from) qb.andWhere('expense.date >= :from', { from });
    if (to) qb.andWhere('expense.date <= :to', { to });
    if (viewer.role !== 'admin') {
      qb.andWhere(
        '(expense.is_shared = true OR expense.member_id = :memberId)',
        {
          memberId: viewer.memberId,
        },
      );
    }

    const rows = await qb.getRawMany<{ category: string; total: string }>();
    return {
      categories: rows.map((r) => ({
        category: r.category,
        total: toNumber(r.total),
      })),
    };
  }

  /**
   * One SQL SUM per visible budget (BudgetService.getProgress, reused
   * as-is) — a family's budget count is always small, so this stays a
   * handful of aggregate queries, never a full expense-row scan.
   */
  async getBudgetVsActual(
    familyId: string,
    viewer: FamilyViewer,
  ): Promise<BudgetVsActualDto> {
    if (isChildViewer(viewer)) {
      return { budgets: [] };
    }

    const all = await this.budgetService.findAllForFamily(familyId);
    const visible = visibleBudgets(all, viewer);

    const rows = await Promise.all(
      visible.map(async (budget) => {
        const progress = await this.budgetService.getProgress(
          budget.id,
          familyId,
          viewer,
        );
        return {
          budgetId: budget.id,
          category: budget.category ?? null,
          memberId: budget.memberId,
          ...progress,
        };
      }),
    );
    return { budgets: rows };
  }

  /**
   * Child never sees any debt data. An adult sees only their own
   * loans (member_id = viewer); admin sees every loan in the family.
   * Filtered in the WHERE clause, not by loading then discarding rows.
   */
  async getDebtOverview(
    familyId: string,
    viewer: FamilyViewer,
  ): Promise<DebtOverviewDto> {
    if (isChildViewer(viewer)) {
      return { loans: [], totalPrincipal: 0, totalRemaining: 0 };
    }

    const qb = this.loanRepo
      .createQueryBuilder('loan')
      .select('loan.type', 'type')
      .addSelect('loan.lender', 'lender')
      .addSelect('COALESCE(SUM(loan.principal), 0)', 'principal')
      .addSelect('COALESCE(SUM(loan.remaining), 0)', 'remaining')
      .addSelect('COUNT(*)', 'count')
      .where('loan.family_id = :familyId', { familyId })
      .groupBy('loan.type')
      .addGroupBy('loan.lender')
      .orderBy('remaining', 'DESC');

    if (viewer.role !== 'admin') {
      qb.andWhere('loan.member_id = :memberId', { memberId: viewer.memberId });
    }

    const rows = await qb.getRawMany<{
      type: string;
      lender: string | null;
      principal: string;
      remaining: string;
      count: string;
    }>();

    const loans = rows.map((r) => ({
      type: r.type,
      lender: r.lender,
      principal: toNumber(r.principal),
      remaining: toNumber(r.remaining),
      count: toNumber(r.count),
    }));

    return {
      loans,
      totalPrincipal: loans.reduce((sum, l) => sum + l.principal, 0),
      totalRemaining: loans.reduce((sum, l) => sum + l.remaining, 0),
    };
  }
}
