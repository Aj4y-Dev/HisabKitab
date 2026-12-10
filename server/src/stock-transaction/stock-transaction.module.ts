import { Module } from '@nestjs/common';
import { StockTransactionService } from './stock-transaction.service';
import { StockTransactionController } from './stock-transaction.controller';
import { StockTransactionFlatController } from './stock-transaction-flat.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StockTransaction } from './entities/stock-transaction.entity';
import { AccessControlModule } from 'src/common/access-control/access-control.module';
import { PermissionsModule } from 'src/permissions/permissions.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([StockTransaction]),
    AccessControlModule,
    PermissionsModule,
  ],
  controllers: [StockTransactionController, StockTransactionFlatController],
  providers: [StockTransactionService],
  exports: [StockTransactionService],
})
export class StockTransactionModule {}
