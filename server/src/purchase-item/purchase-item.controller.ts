import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { PurchaseItemService } from './purchase-item.service';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';

@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId')
export class PurchaseItemController {
  constructor(private readonly purchaseItemService: PurchaseItemService) {}

  @Get('purchases/:purchaseId/items')
  findAllForPurchase(
    @Param('purchaseId') purchaseId: string,
    @Param('businessId') businessId: string,
  ) {
    return this.purchaseItemService.findAllForPurchase(purchaseId, businessId);
  }

  // Supplier cost data (avgUnitCost) is margin-sensitive — restricted to
  // the business owner or an ADMIN-role staff member, not every staff
  // member who merely has access to the business.
  @UseGuards(BusinessRoleGuard)
  @RequireBusinessRole('OWNER', 'ADMIN')
  @Get('reports/product-costs')
  getProductCostSummary(@Param('businessId') businessId: string) {
    return this.purchaseItemService.getProductCostSummary(businessId);
  }
}
