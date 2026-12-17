import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from 'src/product/entities/product.entity';
import { Customer } from 'src/customer/entities/customer.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { Supplier } from 'src/supplier/entities/supplier.entity';
import { Purchase } from 'src/purchase/entities/purchase.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { Bill } from 'src/bill/entities/bill.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { Loan } from 'src/loan/entities/loan.entity';
import { SearchService } from './search.service';
import { SearchController } from './search.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Product,
      Customer,
      Invoice,
      Supplier,
      Purchase,
      FamilyMember,
      Bill,
      SavingsGoal,
      FamilyIncome,
      Loan,
    ]),
  ],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
