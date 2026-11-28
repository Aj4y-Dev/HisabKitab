import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerService } from './customer.service';
import { CustomerController } from './customer.controller';
import { Customer } from './entities/customer.entity';
import { AccessControlModule } from 'src/common/access-control/access-control.module';

@Module({
  imports: [TypeOrmModule.forFeature([Customer]), AccessControlModule],
  controllers: [CustomerController],
  providers: [CustomerService],
  exports: [CustomerService], // khata/sales modules will need this later
})
export class CustomerModule {}
