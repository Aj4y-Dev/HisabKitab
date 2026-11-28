import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { InvoiceItemService } from './invoice-item.service';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';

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
