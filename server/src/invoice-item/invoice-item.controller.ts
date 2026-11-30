import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { InvoiceItemService } from './invoice-item.service';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';

@ApiTags('Invoice Items')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId')
export class InvoiceItemController {
  constructor(private readonly invoiceItemService: InvoiceItemService) {}

  @Get('invoices/:invoiceId/items')
  findAllForInvoice(
    @Param('invoiceId') invoiceId: string,
    @Param('businessId') businessId: string,
  ) {
    return this.invoiceItemService.findAllForInvoice(invoiceId, businessId);
  }

  @UseGuards(FeatureGuard)
  @RequiresFeature(FeatureKey.REPORTS)
  @ApiResponse({ status: 400, description: 'Invalid from/to date' })
  @Get('reports/product-sales')
  getProductSalesSummary(
    @Param('businessId') businessId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.invoiceItemService.getProductSalesSummary(
      businessId,
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
    );
  }
}
