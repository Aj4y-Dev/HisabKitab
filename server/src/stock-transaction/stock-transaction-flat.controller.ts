import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { StockTransactionService } from './stock-transaction.service';
import { StockTransactionQueryDto } from './dto/stock-transaction-query.dto';
import { FlatStockTransactionDto } from './dto/flat-stock-transaction.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

// Flat, cross-product version of StockTransactionController's per-product
// list (backend-gaps.md #5) — same service/entity, different query shape.
@ApiTags('Stock Transactions')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/stock-transactions')
export class StockTransactionFlatController {
  constructor(private readonly stockTxnService: StockTransactionService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('stock', 'view')
  @ApiPaginatedResponse(FlatStockTransactionDto)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: StockTransactionQueryDto,
  ) {
    return this.stockTxnService.findAllForBusiness(businessId, query);
  }
}
