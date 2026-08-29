import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Allowance } from './entities/allowance.entity';
import { AllowanceService } from './allowance.service';
import { AllowanceController } from './allowance.controller';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Allowance, FamilyMember])],
  controllers: [AllowanceController],
  providers: [AllowanceService],
  exports: [AllowanceService],
})
export class AllowanceModule {}
