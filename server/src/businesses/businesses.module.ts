import { Module } from '@nestjs/common';
import { BusinessService } from './businesses.service';
import { BusinessController } from './businesses.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from './entities/business.entity';
import { Staff } from 'src/staff/entities/staff.entity';

// BusinessAccessGuard/BusinessAccessService come from
// AccessControlModule, which is @Global() — no explicit import needed
// here to use them in BusinessController. TypeOrmModule.forFeature
// below is just for BusinessService's own repository injection.
@Module({
  imports: [TypeOrmModule.forFeature([Business, Staff])],
  controllers: [BusinessController],
  providers: [BusinessService],
})
export class BusinessesModule {}
