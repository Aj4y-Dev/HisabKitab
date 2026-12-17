import { Module, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { SupplierModule } from './supplier/supplier.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { CustomerModule } from './customer/customer.module';
import { FamilyMembersModule } from './family-members/family-members.module';
import { BusinessesModule } from './businesses/businesses.module';
import { FamiliesModule } from './families/families.module';
import { StaffModule } from './staff/staff.module';
import { InviteModule } from './invite/invite.module';
import { PermissionsModule } from './permissions/permissions.module';
import { ProductModule } from './product/product.module';
import { CategoryModule } from './category/category.module';
import { KhataEntryModule } from './khata-entry/khata-entry.module';
import { InvoiceModule } from './invoice/invoice.module';
import { StockTransactionModule } from './stock-transaction/stock-transaction.module';
import { InvoiceItemModule } from './invoice-item/invoice-item.module';
import { PurchaseModule } from './purchase/purchase.module';
import { PurchaseItemModule } from './purchase-item/purchase-item.module';
import { SavingsGoalModule } from './savings-goal/savings-goal.module';
import { GoalContributionModule } from './goal-contribution/goal-contribution.module';
import { AllowanceModule } from './allowance/allowance.module';
import { ExpenseModule } from './expense/expense.module';
import { FamilyIncomeModule } from './family-income/family-income.module';
import { FamilyExpenseModule } from './family-expense/family-expense.module';
import { BudgetModule } from './budget/budget.module';
import { BillModule } from './bill/bill.module';
import { LoanModule } from './loan/loan.module';
import { AuditLogModule } from './audit-logs/audit-logs.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { FamilyDashboardModule } from './family-dashboard/family-dashboard.module';
import { SearchModule } from './search/search.module';
import { ReportsModule } from './reports/reports.module';
import jwtConfig from './config/jwt.config';
import adminJwtConfig from './config/admin-jwt.config';
import paymentGatewaysConfig from './config/payment-gateways.config';
import { AdminRbacModule } from './admin-rbac/admin-rbac.module';
import { AdminAuditModule } from './admin-audit/admin-audit.module';
import { AdminAuthModule } from './admin-auth/admin-auth.module';
import { AdminManagementModule } from './admin-management/admin-management.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminWorkspacesModule } from './admin-workspaces/admin-workspaces.module';
import { AdminAccountsModule } from './admin-accounts/admin-accounts.module';
import { PlansModule } from './plans/plans.module';
import { EntitlementsModule } from './entitlements/entitlements.module';
import { PaymentsModule } from './payments/payments.module';
import { AdminPaymentsModule } from './admin-payments/admin-payments.module';
import { AdminDashboardModule } from './admin-dashboard/admin-dashboard.module';
import { AdminSubscriptionsModule } from './admin-subscriptions/admin-subscriptions.module';
import { AdminPlansModule } from './admin-plans/admin-plans.module';
import { JobsModule } from './jobs/jobs.module';
import { AdminSystemModule } from './admin-system/admin-system.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [jwtConfig, adminJwtConfig, paymentGatewaysConfig],
    }),
    // Default rate limit for the whole API. Auth routes get a stricter,
    // separate limit via @Throttle(...) on AuthController (see there).
    // skipIf disables rate limiting only when NODE_ENV=test — e2e specs
    // that exercise the real /auth/login HTTP flow (sessions, cookies,
    // security events) make far more than 5 requests/min against auth
    // routes from the same test-harness "IP"; this never applies outside
    // NODE_ENV=test, so production rate limiting is unaffected.
    // THROTTLE_E2E_TEST=1 re-enables it for the one suite that needs to
    // prove the limiter actually works (test/throttling.e2e-spec.ts) —
    // skipIf is evaluated per-request, so that suite can flip this env
    // var on/off around just its own assertions without affecting any
    // other suite in the same run.
    // Registers @nestjs/schedule's cron driver globally — individual
    // @Cron() handlers (see jobs/scheduler.service.ts) still each check
    // jobsEnabled() before doing anything, which is what actually keeps
    // jobs from firing under NODE_ENV=test; this just makes the
    // decorator mechanism itself available.
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      skipIf: () =>
        process.env.NODE_ENV === 'test' &&
        process.env.THROTTLE_E2E_TEST !== '1',
      throttlers: [
        {
          ttl: 60_000,
          limit: 100,
        },
      ],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        // NODE_ENV=test (set by Jest for every e2e run) always connects to
        // DATABASE_URL_TEST, never DATABASE_URL — this is what keeps e2e
        // runs off the dev/prod database even if someone boots the app
        // directly with NODE_ENV=test rather than through `pnpm test:e2e`
        // (whose global setup additionally refuses to run at all if this
        // isn't configured — see test/global-setup.ts).
        url:
          process.env.NODE_ENV === 'test'
            ? configService.get<string>('DATABASE_URL_TEST')
            : configService.get<string>('DATABASE_URL'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'], //for development
        // Schema changes now go through migrations (see src/data-source.ts
        // and the migration:generate/run/revert scripts) — synchronize
        // auto-altering the live schema on every boot is no longer safe
        // once more than one person/environment depends on this DB.
        synchronize: false,
        // Force the Postgres session to UTC regardless of the server's
        // own default — every timestamp column is timestamptz now (so
        // this isn't needed for correctness), but keeps raw SQL/debug
        // output unambiguous. Confirmed accepted by Neon's pooler.
        //
        // max/connectionTimeoutMillis/idleTimeoutMillis made explicit
        // (rather than relying on node-postgres's own defaults) after an
        // e2e run saw a "Connection terminated unexpectedly" mid-query —
        // runInBand never needs more than a couple of connections, and a
        // small, explicit pool makes it easy to confirm this isn't a
        // pool-exhaustion/timeout issue the next time a connection drop
        // like that comes up.
        extra: {
          options: '-c timezone=UTC',
          max: process.env.NODE_ENV === 'test' ? 5 : 10,
          connectionTimeoutMillis: 10_000,
          idleTimeoutMillis: 30_000,
        },
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        migrationsRun: false,
      }),
    }),
    AuthModule,
    SupplierModule,
    SubscriptionModule,
    CustomerModule,
    FamilyMembersModule,
    BusinessesModule,
    FamiliesModule,
    StaffModule,
    InviteModule,
    PermissionsModule,
    ProductModule,
    CategoryModule,
    KhataEntryModule,
    InvoiceModule,
    StockTransactionModule,
    InvoiceItemModule,
    PurchaseModule,
    PurchaseItemModule,
    SavingsGoalModule,
    GoalContributionModule,
    AllowanceModule,
    ExpenseModule,
    FamilyIncomeModule,
    FamilyExpenseModule,
    BudgetModule,
    BillModule,
    LoanModule,
    AuditLogModule,
    SearchModule,
    ReportsModule,
    DashboardModule,
    FamilyDashboardModule,
    AdminRbacModule,
    AdminAuditModule,
    AdminAuthModule,
    AdminManagementModule,
    NotificationsModule,
    AdminWorkspacesModule,
    AdminAccountsModule,
    PlansModule,
    EntitlementsModule,
    PaymentsModule,
    AdminPaymentsModule,
    AdminDashboardModule,
    AdminSubscriptionsModule,
    AdminPlansModule,
    JobsModule,
    AdminSystemModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Registered here (not just imperatively via app.useGlobalPipes() in
    // main.ts) so it's active for EVERY bootstrap path, including every
    // e2e spec's `Test.createTestingModule({ imports: [AppModule] })` —
    // those never run main.ts's bootstrap() at all. Before this, any
    // @Query()/@Body() DTO's class-level defaults (e.g.
    // PaginationQueryDto's `page = 1`), forbidNonWhitelisted rejection,
    // and enableImplicitConversion coercion silently never ran in
    // whichever e2e suite didn't separately re-call
    // `app.useGlobalPipes(...)` itself — the actual root cause of
    // ProductService.paginateQuery's "skip value is not a number" when
    // no page/limit query params were sent at all (every other list
    // endpoint happened to dodge it only because `undefined - 1` still
    // coerces through arithmetic when a param WAS sent as a string).
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    },
  ],
})
export class AppModule {}
