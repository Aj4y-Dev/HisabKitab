import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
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
import type { AuditableRequest } from 'src/admin-audit/types/auditable-request.type';
import { AdminAuditTarget } from 'src/admin-audit/decorators/admin-audit-target.decorator';
import { User } from 'src/auth/entities/auth.entity';
import { AdminAccountsService } from './admin-accounts.service';
import { SuspendAccountDto } from './dto/suspend-account.dto';
import { AdminAccountQueryDto } from './dto/admin-account-query.dto';
import { SoftDeleteAccountDto } from './dto/soft-delete-account.dto';

// Permission resource is 'accounts' — already seeded for SUPPORT
// (list/read/suspend/reactivate/force_logout/send_password_reset/
// resend_verification/impersonate/delete/restore) in
// scripts/seed-admin-rbac.ts; SUPER_ADMIN's '*':'*' wildcard covers it
// too. BILLING/MODERATOR/ANALYST only hold accounts:list/read.
//
// @AdminAuditTarget({ entity: User }) covers force-logout/
// send-password-reset/resend-verification automatically (no manual
// snapshot code needed for those). suspend/reactivate/soft-delete/
// restore set `req.auditBefore`/`auditAfter` themselves in
// AdminAccountsService — a computed `status` field the raw User row
// doesn't have — which wins over this decorator's automatic load (see
// AdminAuditInterceptor's own doc comment).
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@AdminAuditTarget({ entity: User })
@ApiTags('Admin Accounts')
@Controller('api/admin/v1/accounts')
export class AdminAccountsController {
  constructor(private readonly adminAccountsService: AdminAccountsService) {}

  @ApiBearerAuth()
  @AdminPermission('accounts:list')
  @ApiOperation({
    summary:
      'List tenant accounts — search by email/phone/name, filter by status/plan/created date',
  })
  @Get()
  findAll(@Query() query: AdminAccountQueryDto) {
    return this.adminAccountsService.findAll(query);
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:read')
  @ApiOperation({
    summary:
      'Account detail: profile, owned businesses/families (counts only), subscription+events, usage vs limits, active sessions, recent security events',
  })
  @ApiResponse({ status: 404, description: 'Account not found' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminAccountsService.findOne(id);
  }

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
    @Req() req: AuditableRequest,
  ) {
    return this.adminAccountsService.suspendAccount(
      id,
      admin.id,
      dto.reason,
      req,
    );
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:reactivate')
  @ApiOperation({ summary: 'Reactivate a suspended tenant account' })
  @ApiResponse({ status: 200, description: 'Account reactivated' })
  @Post(':id/reactivate')
  reactivateAccount(@Param('id') id: string, @Req() req: AuditableRequest) {
    return this.adminAccountsService.reactivateAccount(id, req);
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:force_logout')
  @ApiOperation({
    summary: "Revoke every one of the account's active sessions",
  })
  @Post(':id/force-logout')
  forceLogout(@Param('id') id: string) {
    return this.adminAccountsService.forceLogout(id);
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:send_password_reset')
  @ApiOperation({
    summary: 'Trigger the standard password-reset email for this account',
  })
  @Post(':id/send-password-reset')
  sendPasswordReset(@Param('id') id: string) {
    return this.adminAccountsService.sendPasswordReset(id);
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:resend_verification')
  @ApiOperation({
    summary:
      'Resend the registration verification OTP (only for a not-yet-verified account)',
  })
  @ApiResponse({ status: 400, description: 'Account is already verified' })
  @Post(':id/resend-verification')
  resendVerification(@Param('id') id: string) {
    return this.adminAccountsService.resendVerification(id);
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:delete')
  @ApiOperation({
    summary:
      'Soft-delete the account — locks it out exactly like a non-existent one, reversible via restore',
  })
  @ApiResponse({ status: 400, description: 'Account is already deleted' })
  @Post(':id/soft-delete')
  softDelete(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: SoftDeleteAccountDto,
    @Req() req: AuditableRequest,
  ) {
    return this.adminAccountsService.softDelete(id, admin.id, dto.reason, req);
  }

  @ApiBearerAuth()
  @AdminPermission('accounts:restore')
  @ApiOperation({ summary: 'Restore a soft-deleted account' })
  @ApiResponse({ status: 400, description: 'Account is not deleted' })
  @Post(':id/restore')
  restore(@Param('id') id: string, @Req() req: AuditableRequest) {
    return this.adminAccountsService.restoreAccount(id, req);
  }
}
