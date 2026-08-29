import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { InvoiceItemService } from './invoice-item.service';

@Controller('businesses/:businessId')
export class InvoiceItemController {
  constructor(private readonly invoiceItemService: InvoiceItemService) {}

  @Get('invoices/:invoiceId/items')
  findAllForInvoice(@Param('invoiceId') invoiceId: string) {
    return this.invoiceItemService.findAllForInvoice(invoiceId);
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
