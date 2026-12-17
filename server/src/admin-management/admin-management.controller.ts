import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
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
import { AdminIpAllowlistGuard } from 'src/admin-auth/guards/admin-ip-allowlist.guard';
import { CurrentAdmin } from 'src/admin-auth/decorators/current-admin.decorator';
import type { AdminUser } from 'src/admin-auth/types/admin-user.type';
import { AdminAuditTarget } from 'src/admin-audit/decorators/admin-audit-target.decorator';
import { PlatformAdmin } from 'src/admin-auth/entities/platform-admin.entity';
import { AdminManagementService } from './admin-management.service';
import { InviteAdminDto } from './dto/invite-admin.dto';
import { AcceptAdminInviteDto } from './dto/accept-admin-invite.dto';
import { ChangeAdminRoleDto } from './dto/change-admin-role.dto';
import { ReactivateAdminDto } from './dto/reactivate-admin.dto';
import { AdminListQueryDto } from './dto/admin-list-query.dto';

// Guards are per-route here, not class-level (unlike most admin
// controllers) — accept-invite is the one action with no admin session
// to check yet (see AdminAuthController's login for the same pattern).
// 'admins:*' permissions are granted to no seeded role except
// SUPER_ADMIN's '*':'*' wildcard — see scripts/seed-admin-rbac.ts.
@AdminRoute()
@UseGuards(AdminIpAllowlistGuard)
@AdminAuditTarget({ entity: PlatformAdmin })
@ApiTags('Admin Management')
@Controller('api/admin/v1/admins')
export class AdminManagementController {
  constructor(
    private readonly adminManagementService: AdminManagementService,
  ) {}

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard, AdminPermissionGuard)
  @AdminPermission('admins:list')
  @ApiOperation({ summary: 'List platform admins (SUPER_ADMIN only)' })
  @Get()
  listAdmins(@Query() query: AdminListQueryDto) {
    return this.adminManagementService.listAdmins(query);
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard, AdminPermissionGuard)
  @AdminPermission('admins:invite')
  @ApiOperation({
    summary:
      'Invite a new admin (SUPER_ADMIN only) — creates the record with no password and emails a single-use, 24h accept-invite link',
  })
  @ApiResponse({
    status: 400,
    description: 'Email already in use, or invalid role',
  })
  @Post('invite')
  inviteAdmin(@Body() dto: InviteAdminDto) {
    return this.adminManagementService.inviteAdmin(dto);
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard, AdminPermissionGuard)
  @AdminPermission('admins:invite')
  @ApiOperation({
    summary:
      "Resend an admin's invite link (SUPER_ADMIN only) — refuses once they've already accepted",
  })
  @ApiResponse({
    status: 400,
    description: 'Admin has already accepted their invite',
  })
  @Post(':id/resend-invite')
  resendInvite(@Param('id') id: string) {
    return this.adminManagementService.resendInvite(id);
  }

  // Public and rate-limited — the one admin-management route reachable
  // with no token at all, same category as /auth/login.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Accept an admin invite: set a password using the emailed token, get a pending token for setup-mfa/verify-mfa',
  })
  @ApiResponse({ status: 400, description: 'Invalid or expired invite link' })
  @Post('accept-invite')
  acceptInvite(@Body() dto: AcceptAdminInviteDto) {
    return this.adminManagementService.acceptInvite(dto);
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard, AdminPermissionGuard)
  @AdminPermission('admins:change_role')
  @ApiOperation({
    summary:
      "Change another admin's role (SUPER_ADMIN only) — refuses on yourself, or on the last active SUPER_ADMIN",
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid role, self-change, or last active SUPER_ADMIN',
  })
  @Patch(':id/role')
  changeRole(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: ChangeAdminRoleDto,
  ) {
    return this.adminManagementService.changeRole(id, dto, admin.id);
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard, AdminPermissionGuard)
  @AdminPermission('admins:deactivate')
  @ApiOperation({
    summary:
      'Deactivate another admin (SUPER_ADMIN only) — revokes all their sessions; refuses on yourself, or on the last active SUPER_ADMIN',
  })
  @ApiResponse({
    status: 400,
    description:
      'Already deactivated, self-deactivation, or last active SUPER_ADMIN',
  })
  @Post(':id/deactivate')
  deactivateAdmin(@CurrentAdmin() admin: AdminUser, @Param('id') id: string) {
    return this.adminManagementService.deactivateAdmin(id, admin.id);
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard, AdminPermissionGuard)
  @AdminPermission('admins:reactivate')
  @ApiOperation({
    summary:
      'Reactivate a deactivated admin (SUPER_ADMIN only) — clears their MFA enrollment (must re-enroll) and leaves them with no session until they log in again',
  })
  @ApiResponse({ status: 400, description: 'Admin is already active' })
  @Post(':id/reactivate')
  reactivateAdmin(
    @Param('id') id: string,
    // Bound only so the ValidationPipe enforces ReactivateAdminDto's
    // required `reason` — there's no PlatformAdmin column to persist it
    // to, so the global AdminAuditInterceptor's generic req.body.reason
    // capture (see its own comment) is what actually records it.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    @Body() dto: ReactivateAdminDto,
  ) {
    return this.adminManagementService.reactivateAdmin(id);
  }

  // No role is granted 'admins:reset_mfa' in the RBAC seed except
  // SUPER_ADMIN's '*':'*' wildcard — AdminPermissionGuard denies every
  // other role by default, so this is SUPER_ADMIN-only without needing
  // a separate role check here.
  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard, AdminPermissionGuard)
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
