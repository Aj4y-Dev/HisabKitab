import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminRoute } from 'src/auth/decorators/admin-route.decorator';
import { AdminJwtGuard } from 'src/admin-auth/guards/admin-jwt.guard';
import { AdminPermissionGuard } from 'src/admin-auth/guards/admin-permission.guard';
import { AdminPermission } from 'src/admin-auth/decorators/admin-permission.decorator';
import { AdminSystemService } from './admin-system.service';
import { RunJobDto } from './dto/run-job.dto';

// Permission resource is 'system' — 'system:read' already seeded for
// ANALYST in scripts/seed-admin-rbac.ts; SUPER_ADMIN's wildcard covers
// both that and 'system:run_job', which is NOT granted to any other
// role — manual job runs are deliberately SUPER_ADMIN only.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@ApiTags('Admin System')
@Controller('api/admin/v1/system')
export class AdminSystemController {
  constructor(private readonly adminSystemService: AdminSystemService) {}

  @ApiBearerAuth()
  @AdminPermission('system:read')
  @ApiOperation({ summary: 'Last run (any status) per scheduled job' })
  @Get('jobs')
  listJobs() {
    return this.adminSystemService.listJobs();
  }

  @ApiBearerAuth()
  @AdminPermission('system:read')
  @ApiOperation({
    summary:
      'DB connectivity, failed audit-write counter, last SUCCESSFUL run per job',
  })
  @Get('health')
  getHealth() {
    return this.adminSystemService.getHealth();
  }

  @ApiBearerAuth()
  @AdminPermission('system:run_job')
  @ApiOperation({
    summary:
      'Manually trigger a job right now (SUPER_ADMIN only) — still takes the lock and writes a job_runs row. dryRun is only honored by purgeDeletedAccounts; every other job ignores it.',
  })
  @ApiResponse({ status: 400, description: 'Unknown job name' })
  @Post('jobs/:name/run')
  runJob(@Param('name') name: string, @Body() body: RunJobDto) {
    return this.adminSystemService.runJob(name, body.dryRun ?? false);
  }
}
