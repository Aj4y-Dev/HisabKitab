import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { StockTransactionService } from './stock-transaction.service';
import { RecordStockDto } from './dto/record-stock.dto';
import { RecordStockAdjustmentDto } from './dto/record-stock-adjustment.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/products/:productId/stock-transactions')
export class StockTransactionController {
  constructor(private readonly stockTxnService: StockTransactionService) {}

  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.stockTxnService.findAllForProduct(productId, businessId, query);
  }

  @Post('stock-in')
  recordStockIn(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Body() dto: RecordStockDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.stockTxnService.recordStockIn(
      productId,
      businessId,
      dto.quantity,
      dto.reason,
      user.id,
    );
  }

  @Post('stock-out')
  recordStockOut(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Body() dto: RecordStockDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.stockTxnService.recordStockOut(
      productId,
      businessId,
      dto.quantity,
      dto.reason,
      user.id,
    );
  }

  @Post('adjustment')
  recordAdjustment(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Body() dto: RecordStockAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.stockTxnService.recordAdjustment(
      productId,
      businessId,
      dto.quantity,
      dto.reason,
      user.id,
    );
  }
}
