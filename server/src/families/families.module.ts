import { Module } from '@nestjs/common';
import { FamilyService } from './families.service';
import { FamilyController } from './families.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Family } from './entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';

// FamilyAccessGuard/FamilyAccessService come from AccessControlModule,
// which is @Global() — no explicit import needed here to use them in
// FamilyController. TypeOrmModule.forFeature below is just for
// FamilyService's own repository injection.
@Module({
  imports: [TypeOrmModule.forFeature([Family, FamilyMember])],
  controllers: [FamilyController],
  providers: [FamilyService],
  exports: [FamilyService],
})
export class FamiliesModule {}
