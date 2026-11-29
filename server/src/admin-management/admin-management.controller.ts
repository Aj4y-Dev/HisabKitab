import { Controller, Param, Post, UseGuards } from '@nestjs/common';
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
import { AdminManagementService } from './admin-management.service';

// Namespace this phase's one action lives under — the invite-token-based
// admin creation flow and the rest of admins CRUD land here too, in the
// phase that builds admin account management.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@ApiTags('Admin Management')
@Controller('api/admin/v1/admins')
export class AdminManagementController {
  constructor(
    private readonly adminManagementService: AdminManagementService,
  ) {}

  // No role is granted 'admins:reset_mfa' in the RBAC seed except
  // SUPER_ADMIN's '*':'*' wildcard — AdminPermissionGuard denies every
  // other role by default, so this is SUPER_ADMIN-only without needing
  // a separate role check here.
  @ApiBearerAuth()
  @AdminPermission('admins:reset_mfa')
  @ApiOperation({
    summary:
      "Reset another admin's MFA enrollment (SUPER_ADMIN only) — clears their TOTP secret and revokes all their sessions",
  })
  @ApiResponse({ status: 200, description: 'MFA reset' })
  @ApiResponse({
    status: 403,
    description: 'Missing admins:reset_mfa permission',
  })
  @Post(':id/reset-mfa')
  async resetMfa(@Param('id') id: string) {
    await this.adminManagementService.resetMfa(id);
    return { message: 'MFA reset. The admin must re-enroll on next login.' };
  }
}
