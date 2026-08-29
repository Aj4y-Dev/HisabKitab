import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Purchase } from './entities/purchase.entity';
import { PurchaseService } from './purchase.service';
import { PurchaseController } from './purchase.controller';
import { SupplierModule } from 'src/supplier/supplier.module';
import { StockTransactionModule } from 'src/stock-transaction/stock-transaction.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Purchase]),
    SupplierModule,
    StockTransactionModule,
  ],
  controllers: [PurchaseController],
  providers: [PurchaseService],
  exports: [PurchaseService],
})
export class PurchaseModule {}
