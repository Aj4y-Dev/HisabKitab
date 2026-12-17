import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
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
import { AuthService } from './auth.service';
import type { AuthRequestMeta } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ChoosePlanDto } from './dto/choose-plan.dto';
import { SetPasswordDto } from './dto/set-password.dto';
import type { Request, Response } from 'express';
import { RefreshTokenGuard } from './guards/refresh-token.guard';
import type { AuthRequest } from './types/auth-request.type';
import { ForgetPasswordDto } from './dto/forget-password.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import type { AuthUser } from './types/auth-user.type';
import { ResendOtpDto } from './dto/resed-otp.dto';
import { AccountSessionDto } from './dto/account-session.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { SecurityEventQueryDto } from './dto/security-event-query.dto';
import { SecurityEventDto } from './dto/security-event.dto';
import { extractRequestMeta } from 'src/common/utils/request-meta.util';
import { AuditLogService } from 'src/audit-logs/audit-logs.service';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { MessageResponseDto } from 'src/common/dto/message-response.dto';
import { RegistrationStepResponseDto } from './dto/registration-step-response.dto';
import { AuthSessionResponseDto } from './dto/auth-session-response.dto';
import { RefreshResponseDto } from './dto/refresh-response.dto';

const REFRESH_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

function requestMeta(req: Request): AuthRequestMeta {
  const { ipAddress, deviceInfo } = extractRequestMeta(req);
  return {
    ipAddress,
    deviceInfo,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

// Auth endpoints are brute-force/credential-stuffing/OTP-guessing targets —
// much stricter than the app-wide default (100 req/min, see AppModule).
@Throttle({ default: { limit: 5, ttl: 60_000 } })
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly auditLogService: AuditLogService,
  ) {}

  @Public()
  @ApiOperation({ summary: 'Register a new user' })
  @ApiResponse({
    status: 201,
    description: 'User registered successfully',
    type: RegistrationStepResponseDto,
  })
  @Post('register')
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Public()
  @ApiOperation({ summary: 'Login and receive access token + refresh cookie' })
  @ApiResponse({
    status: 200,
    description: 'Login successful',
    type: AuthSessionResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @Post('login')
  async login(
    @Body() loginDto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(loginDto, requestMeta(req));

    res.cookie('refreshToken', result.refreshToken, {
      ...REFRESH_COOKIE_OPTS,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    return {
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  @Public()
  @ApiOperation({ summary: 'Verify OTP sent during registration' })
  @ApiResponse({
    status: 200,
    description: 'OTP verified successfully',
    type: RegistrationStepResponseDto,
  })
  @Post('verify-otp')
  verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
    return this.authService.verifyOtp(verifyOtpDto);
  }

  @Public()
  @ApiOperation({ summary: 'Choose a plan after registration' })
  @ApiResponse({
    status: 200,
    description: 'Plan selected successfully',
    type: RegistrationStepResponseDto,
  })
  @Post('choose-plan')
  choosePlan(@Body() choosePlanDto: ChoosePlanDto) {
    return this.authService.chooseplan(choosePlanDto);
  }

  @Public()
  @ApiOperation({
    summary: 'Set password and receive access token + refresh cookie',
  })
  @ApiResponse({
    status: 200,
    description: 'Password set successfully',
    type: AuthSessionResponseDto,
  })
  @Post('set-password')
  async setPassword(
    @Body() setPasswordDto: SetPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.setPassword(
      setPasswordDto,
      requestMeta(req),
    );

    res.cookie('refreshToken', result.refreshToken, {
      ...REFRESH_COOKIE_OPTS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return {
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  @Public()
  @ApiCookieAuth('refreshToken')
  @ApiOperation({ summary: 'Refresh access token using refresh cookie' })
  @ApiResponse({
    status: 200,
    description: 'Token refreshed successfully',
    type: RefreshResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Invalid or missing refresh token' })
  @Post('refresh')
  @UseGuards(RefreshTokenGuard)
  async refresh(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.refreshTokens(
      req.user,
      requestMeta(req),
    );

    res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTS);

    return {
      accessToken: result.accessToken,
    };
  }

  @Public()
  @ApiOperation({ summary: 'Request a password reset OTP' })
  @ApiResponse({
    status: 200,
    description: 'Reset OTP sent successfully',
    type: MessageResponseDto,
  })
  @Post('forgot-password')
  forgetPassword(@Body() forgetPasswordDto: ForgetPasswordDto) {
    return this.authService.forgetPassword(forgetPasswordDto);
  }

  @Public()
  @ApiOperation({ summary: 'Reset password using OTP' })
  @ApiResponse({
    status: 200,
    description: 'Password reset successfully',
    type: MessageResponseDto,
  })
  @Post('reset-password')
  resetPassword(
    @Body() updatePasswordDto: UpdatePasswordDto,
    @Req() req: Request,
  ) {
    return this.authService.updatePassword(updatePasswordDto, requestMeta(req));
  }

  // Protected by the global JwtAuthGuard (no @Public() here) — no local
  // guard needed.
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password (while logged in)' })
  @ApiResponse({
    status: 200,
    description: 'Password changed successfully',
    type: MessageResponseDto,
  })
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() changePasswordDto: ChangePasswordDto,
    @Req() req: Request,
  ) {
    return this.authService.changePassword(
      user.id,
      changePasswordDto,
      requestMeta(req),
      user.sid,
    );
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout current user' })
  @ApiResponse({
    status: 200,
    description: 'Logged out successfully',
    type: MessageResponseDto,
  })
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(
      user.id,
      req.cookies?.refreshToken as string | undefined,
    );

    res.clearCookie('refreshToken', REFRESH_COOKIE_OPTS);

    return { message: 'Logged out successfully.' };
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: "List the current user's active sessions" })
  @ApiResponse({ status: 200, type: AccountSessionDto, isArray: true })
  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser) {
    return this.authService.listSessions(user.id, user.sid);
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Revoke one of the current user's sessions (e.g. sign out another device)",
  })
  @ApiResponse({
    status: 400,
    description:
      "Can't revoke the session making this request — use Logout instead",
  })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  @Delete('sessions/:id')
  async revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    await this.authService.revokeSession(
      user.id,
      id,
      requestMeta(req),
      user.sid,
    );
    return { message: 'Session revoked.' };
  }

  @Public()
  @ApiOperation({ summary: 'Resend OTP code' })
  @ApiResponse({
    status: 200,
    description: 'OTP resent successfully',
    type: RegistrationStepResponseDto,
  })
  @Post('resend-otp')
  resendCode(@Body() resendOtpDto: ResendOtpDto) {
    return this.authService.resendCode(resendOtpDto);
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Delete your own account — starts a 30-day grace period, suspends every business/family you own immediately (members notified), revokes all sessions. Reversible only via support within the grace period.',
  })
  @ApiResponse({
    status: 400,
    description: "Email doesn't match the caller's own account",
  })
  @ApiResponse({ status: 401, description: 'Password is incorrect' })
  @ApiResponse({ status: 201, type: MessageResponseDto })
  @Post('delete-account')
  deleteAccount(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeleteAccountDto,
    @Req() req: Request,
  ) {
    return this.authService.deleteOwnAccount(user.id, dto, requestMeta(req));
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Account-level security activity: logins, password changes/resets, sessions revoked, email changes — own account only',
  })
  @ApiPaginatedResponse(SecurityEventDto)
  @Get('security-events')
  async securityEvents(
    @CurrentUser() user: AuthUser,
    @Query() query: SecurityEventQueryDto,
  ) {
    const result = await this.auditLogService.findSecurityEventsForAccount(
      user.id,
      query,
    );
    return {
      data: result.data.map((log) => ({
        id: log.id,
        action: log.action,
        ipAddress: log.ipAddress,
        device: log.deviceInfo,
        createdAt: log.createdAt,
      })),
      meta: result.meta,
    };
  }
}
