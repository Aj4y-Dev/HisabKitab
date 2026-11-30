import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export interface DashboardStats {
  totalAccounts: number;
  signupsPerDay: Array<{ date: string; count: number }>;
  activeAccounts7d: number;
  activeAccounts30d: number;
  accountsPerPlan: Array<{ planType: string; count: number }>;
  activeTrials: number;
  trialToPaidConversion: { trialsStarted: number; converted: number };
  mrr: number;
  revenueLast30Days: number;
  failedOrExpiredPaymentsLast30Days: number;
}

/**
 * Every number here comes from a single aggregate SQL query — never
 * "load every row and count in JS" — since this endpoint is hit on
 * every admin dashboard page load and the tables it touches (users,
 * subscriptions, payments, subscription_events) only grow over time.
 */
@Injectable()
export class AdminDashboardService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async getStats(): Promise<DashboardStats> {
    const [
      totalAccountsRow,
      signupsPerDayRows,
      activeAccountsRow,
      accountsPerPlanRows,
      activeTrialsRow,
      conversionRow,
      mrrRow,
      revenueRow,
      failedExpiredRow,
    ] = await Promise.all([
      this.dataSource.query<{ count: string }[]>(
        `SELECT COUNT(*) AS count FROM "users" WHERE "deleted_at" IS NULL`,
      ),
      this.dataSource.query<{ date: string; count: string }[]>(
        `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS date, COUNT(*) AS count
         FROM "users"
         WHERE "createdAt" >= now() - interval '30 days'
         GROUP BY 1
         ORDER BY 1`,
      ),
      this.dataSource.query<{ d7: string; d30: string }[]>(
        `SELECT
           COUNT(*) FILTER (WHERE "lastLoginAt" >= now() - interval '7 days') AS d7,
           COUNT(*) FILTER (WHERE "lastLoginAt" >= now() - interval '30 days') AS d30
         FROM "users"
         WHERE "deleted_at" IS NULL`,
      ),
      this.dataSource.query<{ plantype: string; count: string }[]>(
        `SELECT p."type" AS plantype, COUNT(*) AS count
         FROM "subscriptions" s
         JOIN "plans" p ON p."id" = s."plan_id"
         GROUP BY p."type"`,
      ),
      this.dataSource.query<{ count: string }[]>(
        `SELECT COUNT(*) AS count FROM "subscriptions"
         WHERE "status" = 'trial' AND "expiresAt" > now()`,
      ),
      this.dataSource.query<{ trials_started: string; converted: string }[]>(
        `SELECT
           COUNT(DISTINCT se."account_id") AS trials_started,
           COUNT(DISTINCT se."account_id") FILTER (
             WHERE EXISTS (
               SELECT 1 FROM "subscriptions" s
               JOIN "plans" p ON p."id" = s."plan_id"
               WHERE s."accountId" = se."account_id" AND p."type" != 'free'
             )
           ) AS converted
         FROM "subscription_events" se
         WHERE se."event_type" = 'TRIAL_STARTED'
           AND se."created_at" >= now() - interval '30 days'`,
      ),
      this.dataSource.query<{ mrr: string | null }[]>(
        `SELECT SUM(
           CASE WHEN s."billingCycle" = 'monthly' THEN p."price_monthly"
                ELSE p."price_yearly" / 12.0 END
         ) AS mrr
         FROM "subscriptions" s
         JOIN "plans" p ON p."id" = s."plan_id"
         WHERE s."status" = 'active' AND s."expiresAt" > now() AND p."type" != 'free'`,
      ),
      this.dataSource.query<{ revenue: string | null }[]>(
        `SELECT SUM("amount") AS revenue FROM "payments"
         WHERE "status" = 'COMPLETED' AND "verified_at" >= now() - interval '30 days'`,
      ),
      this.dataSource.query<{ count: string }[]>(
        `SELECT COUNT(*) AS count FROM "payments"
         WHERE "status" IN ('FAILED', 'EXPIRED') AND "created_at" >= now() - interval '30 days'`,
      ),
    ]);

    return {
      totalAccounts: Number(totalAccountsRow[0].count),
      signupsPerDay: signupsPerDayRows.map((r) => ({
        date: r.date,
        count: Number(r.count),
      })),
      activeAccounts7d: Number(activeAccountsRow[0].d7),
      activeAccounts30d: Number(activeAccountsRow[0].d30),
      accountsPerPlan: accountsPerPlanRows.map((r) => ({
        planType: r.plantype,
        count: Number(r.count),
      })),
      activeTrials: Number(activeTrialsRow[0].count),
      trialToPaidConversion: {
        trialsStarted: Number(conversionRow[0].trials_started),
        converted: Number(conversionRow[0].converted),
      },
      mrr: Number(mrrRow[0].mrr ?? 0),
      revenueLast30Days: Number(revenueRow[0].revenue ?? 0),
      failedOrExpiredPaymentsLast30Days: Number(failedExpiredRow[0].count),
    };
  }
}
