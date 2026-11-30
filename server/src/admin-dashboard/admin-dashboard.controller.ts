import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRoute } from 'src/auth/decorators/admin-route.decorator';
import { AdminJwtGuard } from 'src/admin-auth/guards/admin-jwt.guard';
import { AdminPermissionGuard } from 'src/admin-auth/guards/admin-permission.guard';
import { AdminPermission } from 'src/admin-auth/decorators/admin-permission.decorator';
import { AdminDashboardService } from './admin-dashboard.service';

// Permission resource is 'dashboard' — seeded for SUPPORT/BILLING/
// ANALYST ('dashboard:read') in scripts/seed-admin-rbac.ts; MODERATOR
// does not have it. SUPER_ADMIN's wildcard covers it too.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@ApiTags('Admin Dashboard')
@Controller('api/admin/v1/dashboard')
export class AdminDashboardController {
  constructor(private readonly adminDashboardService: AdminDashboardService) {}

  @ApiBearerAuth()
  @AdminPermission('dashboard:read')
  @ApiOperation({
    summary:
      'Platform-wide stats: accounts, signups, active usage, plan mix, trials, MRR, revenue, payment failures',
  })
  @Get('stats')
  getStats() {
    return this.adminDashboardService.getStats();
  }
}
