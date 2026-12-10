import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import { DashboardSummaryDto } from './dto/dashboard-summary.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Dashboard')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @ApiOperation({
    summary: 'Business overview dashboard aggregate',
    description:
      'Single aggregate response for the business overview page — sales, ' +
      'cash vs credit, and topProducts are scoped to [from, to] (default: ' +
      'start of today to now); receivables/payables are current snapshots; ' +
      'salesTrend is always `trendDays` long regardless of from/to; ' +
      'recentInvoices are the newest 5 regardless of from/to.',
  })
  @UseGuards(PermissionGuard)
  @RequiresPermission('reports', 'view')
  @ApiResponse({ status: 200, type: DashboardSummaryDto })
  @ApiResponse({ status: 400, description: '`from` is after `to`' })
  @Get()
  getSummary(
    @Param('businessId') businessId: string,
    @Query() query: DashboardQueryDto,
  ): Promise<DashboardSummaryDto> {
    return this.dashboardService.getSummary(businessId, query);
  }
}
