import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { PurchaseItemService } from './purchase-item.service';

@Controller('businesses/:businessId')
export class PurchaseItemController {
  constructor(private readonly purchaseItemService: PurchaseItemService) {}

  @Get('purchases/:purchaseId/items')
  findAllForPurchase(@Param('purchaseId') purchaseId: string) {
    return this.purchaseItemService.findAllForPurchase(purchaseId);
  }

  @Get('reports/product-costs')
  getProductCostSummary(@Param('businessId') businessId: string) {
    return this.purchaseItemService.getProductCostSummary(businessId);
  }
}
