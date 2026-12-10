import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { StockTransactionService } from './stock-transaction.service';
import { RecordStockDto } from './dto/record-stock.dto';
import { RecordStockAdjustmentDto } from './dto/record-stock-adjustment.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { StockTransaction } from './entities/stock-transaction.entity';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Stock Transactions')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or product not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/products/:productId/stock-transactions')
export class StockTransactionController {
  constructor(private readonly stockTxnService: StockTransactionService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('stock', 'view')
  @ApiPaginatedResponse(StockTransaction)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.stockTxnService.findAllForProduct(productId, businessId, query);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('stock', 'create')
  @ApiResponse({ status: 400, description: 'Quantity must be positive' })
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

  @UseGuards(PermissionGuard)
  @RequiresPermission('stock', 'create')
  @ApiResponse({
    status: 400,
    description: 'Quantity must be positive, or insufficient stock',
  })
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

  @UseGuards(PermissionGuard)
  @RequiresPermission('stock', 'create')
  @ApiResponse({ status: 400, description: 'Quantity cannot be zero' })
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
