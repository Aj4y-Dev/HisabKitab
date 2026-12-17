import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bill } from './entities/bill.entity';
import { BillService } from './bill.service';
import { BillController } from './bill.controller';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Bill, FamilyMember, FamilyExpense])],
  controllers: [BillController],
  providers: [BillService],
  exports: [BillService],
})
export class BillModule {}
