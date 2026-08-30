import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FamilyIncome } from './entities/family-income.entity';
import { FamilyIncomeService } from './family-income.service';
import { FamilyIncomeController } from './family-income.controller';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';

@Module({
  imports: [TypeOrmModule.forFeature([FamilyIncome, FamilyMember])],
  controllers: [FamilyIncomeController],
  providers: [FamilyIncomeService],
  exports: [FamilyIncomeService],
})
export class FamilyIncomeModule {}
