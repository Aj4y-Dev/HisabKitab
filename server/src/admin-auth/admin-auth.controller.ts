import {
  Body,
  Controller,
  Post,
  Get,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiCookieAuth,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AdminAuthService } from './admin-auth.service';
import { AdminLoginDto } from './dto/admin-login.dto';
import { AdminVerifyMfaDto } from './dto/admin-verify-mfa.dto';
import { AdminChangePasswordDto } from './dto/admin-change-password.dto';
import { AdminRoute } from 'src/auth/decorators/admin-route.decorator';
import { AdminJwtGuard } from './guards/admin-jwt.guard';
import { AdminRefreshGuard } from './guards/admin-refresh.guard';
import { AdminMfaPendingGuard } from './guards/admin-mfa-pending.guard';
import { AdminIpAllowlistGuard } from './guards/admin-ip-allowlist.guard';
import { CurrentAdmin } from './decorators/current-admin.decorator';
import { extractRequestMeta } from 'src/common/utils/request-meta.util';
import type { AdminUser } from './types/admin-user.type';

const REFRESH_COOKIE_NAME = 'admin_refresh_token';
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function setAdminRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
}

// Deliberately *not* under the tenant-facing /api prefix convention used
// elsewhere — this whole controller is marked @AdminRoute() so the global
// tenant JwtAuthGuard skips it entirely. Auth here is per-route:
// AdminJwtGuard for a real session, AdminMfaPendingGuard (distinct
// audience/strategy) only for setup-mfa/verify-mfa — the two are
// mutually exclusive by JWT audience, not by a shared guard + metadata
// flag. AdminAuditInterceptor is applied globally (see AdminAuditModule)
// to every @AdminRoute(), so it is not repeated here.
@AdminRoute()
@UseGuards(AdminIpAllowlistGuard)
@Throttle({ default: { limit: 5, ttl: 60_000 } })
@ApiTags('Admin Auth')
@Controller('api/admin/v1/auth')
export class AdminAuthController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  @ApiOperation({ summary: 'Admin login, step 1 of 2 (password only)' })
  @ApiResponse({
    status: 200,
    description: 'Password accepted — MFA step required',
  })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @Post('login')
  login(@Body() dto: AdminLoginDto) {
    return this.adminAuthService.login(dto);
  }

  @ApiBearerAuth()
  @UseGuards(AdminMfaPendingGuard)
  @ApiOperation({
    summary: 'Generate a new TOTP secret for this admin (first-time MFA setup)',
  })
  @ApiResponse({
    status: 200,
    description: 'Secret + otpauth URL for a QR code',
  })
  @Post('setup-mfa')
  setupMfa(@CurrentAdmin() admin: AdminUser) {
    return this.adminAuthService.setupMfa(admin.id);
  }

  @ApiBearerAuth()
  @UseGuards(AdminMfaPendingGuard)
  // Stricter than the controller default — a 6-digit TOTP code has only
  // 1e6 possibilities, so this needs to be hard to brute-force even
  // within a single pending-token's 5-minute lifetime. Account lockout
  // (5 bad codes -> 15 min) backs this up at the data layer.
  @Throttle({ default: { limit: 5, ttl: 300_000 } })
  @ApiOperation({
    summary: 'Admin login, step 2 of 2 (TOTP code) — issues the real session',
  })
  @ApiResponse({
    status: 200,
    description: 'MFA verified — access token + refresh cookie issued',
  })
  @ApiResponse({ status: 401, description: 'Invalid MFA code' })
  @Post('verify-mfa')
  async verifyMfa(
    @CurrentAdmin() admin: AdminUser,
    @Body() dto: AdminVerifyMfaDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { ipAddress, deviceInfo } = extractRequestMeta(req);
    const result = await this.adminAuthService.verifyMfa(admin.id, dto, {
      ipAddress,
      userAgent: req.headers['user-agent'] ?? null,
      deviceInfo,
    });

    setAdminRefreshCookie(res, result.refreshToken);

    return {
      accessToken: result.accessToken,
      admin: result.admin,
    };
  }

  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @UseGuards(AdminRefreshGuard)
  @ApiOperation({
    summary: 'Refresh an admin access token using the refresh cookie',
  })
  @ApiResponse({ status: 200, description: 'Token refreshed successfully' })
  @ApiResponse({
    status: 401,
    description: 'Invalid, revoked, or idle-expired session',
  })
  @Post('refresh')
  async refresh(
    @Req()
    req: Request & { adminRefreshUser?: { id: string; refreshToken: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshUser = req.adminRefreshUser!;
    const { ipAddress, deviceInfo } = extractRequestMeta(req);
    const result = await this.adminAuthService.refresh(
      refreshUser.id,
      refreshUser.refreshToken,
      {
        ipAddress,
        userAgent: req.headers['user-agent'] ?? null,
        deviceInfo,
      },
    );

    setAdminRefreshCookie(res, result.refreshToken);

    return { accessToken: result.accessToken };
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard)
  @ApiOperation({ summary: 'Log out the current admin session' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  @Post('logout')
  async logout(
    @CurrentAdmin() admin: AdminUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.adminAuthService.logout(
      admin.id,
      req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined,
    );

    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    return { message: 'Logged out successfully.' };
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard)
  @ApiOperation({ summary: 'Current admin profile' })
  @Get('me')
  me(@CurrentAdmin() admin: AdminUser) {
    return this.adminAuthService.me(admin.id);
  }

  @ApiBearerAuth()
  @UseGuards(AdminJwtGuard)
  @ApiOperation({
    summary: 'Change the current admin password (revokes all other sessions)',
  })
  @ApiResponse({ status: 200, description: 'Password changed successfully' })
  @Post('change-password')
  async changePassword(
    @CurrentAdmin() admin: AdminUser,
    @Body() dto: AdminChangePasswordDto,
  ) {
    await this.adminAuthService.changePassword(admin.id, dto, admin.sid);
    return { message: 'Password changed successfully.' };
  }
}
