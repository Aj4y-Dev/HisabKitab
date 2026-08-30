import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Loan } from './entities/loan.entity';
import { LoanService } from './loan.service';
import { LoanController } from './loan.controller';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Loan, FamilyMember])],
  controllers: [LoanController],
  providers: [LoanService],
  exports: [LoanService],
})
export class LoanModule {}
