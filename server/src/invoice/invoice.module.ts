import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice } from './entities/invoice.entity';
import { InvoiceService } from './invoice.service';
import { InvoiceController } from './invoice.controller';
import { KhataEntryModule } from 'src/khata-entry/khata-entry.module';
import { StockTransactionModule } from 'src/stock-transaction/stock-transaction.module';
import { InvoiceItemModule } from 'src/invoice-item/invoice-item.module';
import { AccessControlModule } from 'src/common/access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Invoice]),
    KhataEntryModule,
    StockTransactionModule,
    InvoiceItemModule,
    AccessControlModule,
  ],
  controllers: [InvoiceController],
  providers: [InvoiceService],
  exports: [InvoiceService],
})
export class InvoiceModule {}
