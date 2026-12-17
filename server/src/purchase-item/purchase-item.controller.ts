import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PurchaseItemService } from './purchase-item.service';
import { ProductCostSummaryRowDto } from './dto/product-cost-summary-row.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Purchase Items')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId')
export class PurchaseItemController {
  constructor(private readonly purchaseItemService: PurchaseItemService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('purchases', 'view')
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
  @ApiResponse({
    status: 403,
    description: 'Requires the OWNER or ADMIN business role',
  })
  @UseGuards(BusinessRoleGuard, FeatureGuard, PermissionGuard)
  @RequireBusinessRole('OWNER', 'ADMIN')
  @RequiresFeature(FeatureKey.REPORTS)
  @RequiresPermission('reports', 'view')
  @ApiResponse({ status: 200, type: ProductCostSummaryRowDto, isArray: true })
  @Get('reports/product-costs')
  getProductCostSummary(@Param('businessId') businessId: string) {
    return this.purchaseItemService.getProductCostSummary(businessId);
  }
}
