import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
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
import jwtConfig from './config/jwt.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [jwtConfig],
    }),
    // Default rate limit for the whole API. Auth routes get a stricter,
    // separate limit via @Throttle(...) on AuthController (see there).
    ThrottlerModule.forRoot({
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
        url: configService.get<string>('DATABASE_URL'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'], //for development
        synchronize: true,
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
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
