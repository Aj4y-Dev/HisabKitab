import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import {
  ReportsDateRangeDto,
  SalesSummaryQueryDto,
} from './dto/reports-query.dto';
import { SalesSummaryDto } from './dto/sales-summary.dto';
import { ProductPerformanceDto } from './dto/product-performance.dto';
import { ProfitEstimateDto } from './dto/profit-estimate.dto';
import { ReceivablesAgingDto } from './dto/receivables-aging.dto';
import { PayablesBySupplierDto } from './dto/payables-by-supplier.dto';
import { ExpensesByCategoryDto } from './dto/expenses-by-category.dto';
import { FamilyMonthlySummaryDto } from './dto/family-monthly-summary.dto';
import { IncomeReportDto } from './dto/income-report.dto';
import { FamilyExpensesByCategoryDto } from './dto/family-expenses-by-category.dto';
import { BudgetVsActualDto } from './dto/budget-vs-actual.dto';
import { DebtOverviewDto } from './dto/debt-overview.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';
import {
  CurrentFamilyViewer,
  CurrentFamilyPrivacyMode,
} from 'src/common/access-control/current-family-viewer.decorator';
import type { FamilyViewer } from 'src/common/access-control/family-access.service';
import type { PrivacyMode } from 'src/families/entities/family.entity';

// Same dual-guard, no-op-when-the-other's-param-is-absent class-level
// pattern as AuditLogController/SearchController — business routes
// never have :familyId and vice versa. FeatureKey.REPORTS gates every
// route here for both workspace types (same `reports_enabled` flag);
// FeatureKey.FAMILY_MODULE additionally gates each family route
// specifically, same stacking convention as every other family
// sub-resource controller.
@UseGuards(
  BusinessAccessGuard,
  FamilyAccessGuard,
  BusinessRoleGuard,
  FeatureGuard,
  PermissionGuard,
)
@RequiresFeature(FeatureKey.REPORTS)
@ApiTags('Reports')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description:
    "Caller doesn't own/manage this workspace, or lacks reports:view",
})
@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // ── Business reports ──────────────────────────────────────────

  @RequiresPermission('reports', 'view')
  @ApiResponse({ status: 200, type: SalesSummaryDto })
  @Get('businesses/:businessId/reports/sales-summary')
  getSalesSummary(
    @Param('businessId') businessId: string,
    @Query() query: SalesSummaryQueryDto,
  ) {
    return this.reportsService.getSalesSummary(
      businessId,
      query.groupBy ?? 'day',
      query.from,
      query.to,
    );
  }

  @RequiresPermission('reports', 'view')
  @ApiResponse({ status: 200, type: ProductPerformanceDto })
  @Get('businesses/:businessId/reports/product-performance')
  getProductPerformance(
    @Param('businessId') businessId: string,
    @Query() query: ReportsDateRangeDto,
  ) {
    return this.reportsService.getProductPerformance(
      businessId,
      query.from,
      query.to,
    );
  }

  // Margin-sensitive — internally derives from the same average-cost
  // data PurchaseItemController's product-costs report restricts to
  // OWNER/ADMIN, so this route carries the same restriction.
  @RequireBusinessRole('OWNER', 'ADMIN')
  @RequiresPermission('reports', 'view')
  @ApiResponse({
    status: 403,
    description: 'Requires the OWNER or ADMIN business role',
  })
  @ApiResponse({ status: 200, type: ProfitEstimateDto })
  @Get('businesses/:businessId/reports/profit-estimate')
  getProfitEstimate(
    @Param('businessId') businessId: string,
    @Query() query: ReportsDateRangeDto,
  ) {
    return this.reportsService.getProfitEstimate(
      businessId,
      query.from,
      query.to,
    );
  }

  @RequiresPermission('reports', 'view')
  @ApiResponse({ status: 200, type: ReceivablesAgingDto })
  @Get('businesses/:businessId/reports/receivables-aging')
  getReceivablesAging(@Param('businessId') businessId: string) {
    return this.reportsService.getReceivablesAging(businessId);
  }

  @RequiresPermission('reports', 'view')
  @ApiResponse({ status: 200, type: PayablesBySupplierDto })
  @Get('businesses/:businessId/reports/payables-by-supplier')
  getPayablesBySupplier(@Param('businessId') businessId: string) {
    return this.reportsService.getPayablesBySupplier(businessId);
  }

  @RequiresPermission('reports', 'view')
  @ApiResponse({ status: 200, type: ExpensesByCategoryDto })
  @Get('businesses/:businessId/reports/expenses-by-category')
  getExpensesByCategory(
    @Param('businessId') businessId: string,
    @Query() query: ReportsDateRangeDto,
  ) {
    return this.reportsService.getExpensesByCategory(
      businessId,
      query.from,
      query.to,
    );
  }

  // ── Family reports ────────────────────────────────────────────

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({ status: 200, type: FamilyMonthlySummaryDto })
  @Get('families/:familyId/reports/monthly-summary')
  getFamilyMonthlySummary(
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
    @CurrentFamilyPrivacyMode() privacyMode: PrivacyMode,
    @Query() query: ReportsDateRangeDto,
  ) {
    return this.reportsService.getFamilyMonthlySummary(
      familyId,
      viewer,
      privacyMode,
      query.from,
      query.to,
    );
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({ status: 200, type: IncomeReportDto })
  @Get('families/:familyId/reports/income')
  getIncomeReport(
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
    @CurrentFamilyPrivacyMode() privacyMode: PrivacyMode,
    @Query() query: ReportsDateRangeDto,
  ) {
    return this.reportsService.getIncomeReport(
      familyId,
      viewer,
      privacyMode,
      query.from,
      query.to,
    );
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({ status: 200, type: FamilyExpensesByCategoryDto })
  @Get('families/:familyId/reports/expenses-by-category')
  getFamilyExpensesByCategory(
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
    @Query() query: ReportsDateRangeDto,
  ) {
    return this.reportsService.getFamilyExpensesByCategory(
      familyId,
      viewer,
      query.from,
      query.to,
    );
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({ status: 200, type: BudgetVsActualDto })
  @Get('families/:familyId/reports/budget-vs-actual')
  getBudgetVsActual(
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
  ) {
    return this.reportsService.getBudgetVsActual(familyId, viewer);
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({ status: 200, type: DebtOverviewDto })
  @Get('families/:familyId/reports/debt-overview')
  getDebtOverview(
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
  ) {
    return this.reportsService.getDebtOverview(familyId, viewer);
  }
}
