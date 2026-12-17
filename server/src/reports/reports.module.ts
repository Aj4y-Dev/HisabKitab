import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { Product } from 'src/product/entities/product.entity';
import { Expense } from 'src/expense/entities/expense.entity';
import { Supplier } from 'src/supplier/entities/supplier.entity';
import { Loan } from 'src/loan/entities/loan.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { ReportsService } from './reports.service';
import { ReportsController } from './reports.controller';
import { InvoiceItemModule } from 'src/invoice-item/invoice-item.module';
import { PurchaseItemModule } from 'src/purchase-item/purchase-item.module';
import { FamilyIncomeModule } from 'src/family-income/family-income.module';
import { BudgetModule } from 'src/budget/budget.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Invoice,
      Product,
      Expense,
      Supplier,
      Loan,
      FamilyIncome,
      FamilyExpense,
    ]),
    InvoiceItemModule,
    PurchaseItemModule,
    FamilyIncomeModule,
    BudgetModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
