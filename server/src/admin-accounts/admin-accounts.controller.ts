import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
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
import { CurrentAdmin } from 'src/admin-auth/decorators/current-admin.decorator';
import type { AdminUser } from 'src/admin-auth/types/admin-user.type';
import { AdminAccountsService } from './admin-accounts.service';
import { SuspendAccountDto } from './dto/suspend-account.dto';

// Permission resource is 'accounts' — already seeded for SUPPORT
// (accounts:suspend/reactivate) in scripts/seed-admin-rbac.ts;
// SUPER_ADMIN's '*':'*' wildcard covers it too.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@ApiTags('Admin Accounts')
@Controller('api/admin/v1/accounts')
export class AdminAccountsController {
  constructor(private readonly adminAccountsService: AdminAccountsService) {}

  @ApiBearerAuth()
  @AdminPermission('accounts:suspend')
  @ApiOperation({
    summary:
      'Suspend a tenant account — revokes all sessions, blocks every tenant route within ~30s',
  })
  @ApiResponse({ status: 200, description: 'Account suspended' })
  @ApiResponse({ status: 400, description: 'Reason is required' })
  @Post(':id/suspend')
  suspendAccount(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: SuspendAccountDto,
  ) {
    return this.adminAccountsService.suspendAccount(id, admin.id, dto.reason);
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:reactivate')
  @ApiOperation({ summary: 'Reactivate a suspended tenant account' })
  @ApiResponse({ status: 200, description: 'Account reactivated' })
  @Post(':id/reactivate')
  reactivateAccount(@Param('id') id: string) {
    return this.adminAccountsService.reactivateAccount(id);
  }
}
