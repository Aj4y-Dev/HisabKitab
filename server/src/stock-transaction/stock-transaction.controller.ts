import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { StockTransactionService } from './stock-transaction.service';
import { RecordStockDto } from './dto/record-stock.dto';
import { RecordStockAdjustmentDto } from './dto/record-stock-adjustment.dto';

@Controller('businesses/:businessId/products/:productId/stock-transactions')
export class StockTransactionController {
  constructor(private readonly stockTxnService: StockTransactionService) {}

  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
  ) {
    return this.stockTxnService.findAllForProduct(productId, businessId);
  }

  @Post('stock-in')
  recordStockIn(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Body() dto: RecordStockDto,
    @Req() req,
  ) {
    return this.stockTxnService.recordStockIn(
      productId,
      businessId,
      dto.quantity,
      dto.reason,
      req.user.id, // adjust to match your JwtPayload field
    );
  }

  @Post('stock-out')
  recordStockOut(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Body() dto: RecordStockDto,
    @Req() req,
  ) {
    return this.stockTxnService.recordStockOut(
      productId,
      businessId,
      dto.quantity,
      dto.reason,
      req.user.id,
    );
  }

  @Post('adjustment')
  recordAdjustment(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Body() dto: RecordStockAdjustmentDto,
    @Req() req,
  ) {
    return this.stockTxnService.recordAdjustment(
      productId,
      businessId,
      dto.quantity,
      dto.reason,
      req.user.id,
    );
  }
}
