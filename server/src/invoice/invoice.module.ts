import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice } from './entities/invoice.entity';
import { InvoiceService } from './invoice.service';
import { InvoiceController } from './invoice.controller';
import { KhataEntryModule } from 'src/khata-entry/khata-entry.module';
import { StockTransactionModule } from 'src/stock-transaction/stock-transaction.module';
import { InvoiceItemModule } from 'src/invoice-item/invoice-item.module';
import { AccessControlModule } from 'src/common/access-control/access-control.module';
import { PermissionsModule } from 'src/permissions/permissions.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Invoice]),
    forwardRef(() => KhataEntryModule),
    StockTransactionModule,
    InvoiceItemModule,
    AccessControlModule,
    PermissionsModule,
  ],
  controllers: [InvoiceController],
  providers: [InvoiceService],
  exports: [InvoiceService],
})
export class InvoiceModule {}
