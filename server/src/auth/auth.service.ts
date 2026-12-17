import {
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/auth.entity';
import { IsNull, Not, Repository } from 'typeorm';
import { EmalOtp } from './entities/email-otp.entity';
import { AccountSession } from './entities/account-session.entity';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { MailService } from 'src/common/mail/mail.service';
import { generateOtp } from 'src/common/utils/generate-otp';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RegistrationStatus } from './enums';
import { ChoosePlanDto } from './dto/choose-plan.dto';
import { SetPasswordDto } from './dto/set-password.dto';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RegistrationTokenPayload } from './types/registration-token.type';
import jwtConfiguration from 'src/config/jwt.config';
import { ForgetPasswordDto } from './dto/forget-password.dto';
import { generateForgetToken } from 'src/common/utils/generate-forgetToken';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import * as crypto from 'crypto';
import { ResendOtpDto } from './dto/resed-otp.dto';
import {
  SecurityEventMeta,
  TenantSecurityEventsService,
} from './tenant-security-events.service';
import { throwAccountSuspended } from './account-suspended.util';
import { SubscriptionService } from 'src/subscription/subscription.service';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { NotificationsService } from 'src/notifications/notifications.service';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { getAccountPurgeDays } from 'src/jobs/account-purge.config';
import { suspendOwnedWorkspacesAndNotify } from 'src/common/utils/suspend-owned-workspaces.util';

export interface AuthRequestMeta extends SecurityEventMeta {
  userAgent: string | null;
}

const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    @Inject(jwtConfiguration.KEY)
    private readonly jwtConfig: ConfigType<typeof jwtConfiguration>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(EmalOtp)
    private readonly emailOtpRepository: Repository<EmalOtp>,

    @InjectRepository(AccountSession)
    private readonly sessionRepository: Repository<AccountSession>,

    @InjectRepository(Business)
    private readonly businessRepository: Repository<Business>,

    @InjectRepository(Family)
    private readonly familyRepository: Repository<Family>,

    @InjectRepository(Staff)
    private readonly staffRepository: Repository<Staff>,

    @InjectRepository(FamilyMember)
    private readonly familyMemberRepository: Repository<FamilyMember>,

    private readonly jwtService: JwtService,

    private readonly mailService: MailService,

    private readonly securityEventsService: TenantSecurityEventsService,

    private readonly subscriptionService: SubscriptionService,

    private readonly notificationsService: NotificationsService,
  ) {}

  // Private Helper Methods

  private async generateAccessToken(
    userId: string,
    sessionId?: string,
  ): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: userId,
        iss: 'hisabkitab-api',
        aud: 'hisabkitab-client',
        // Lets AccountStatusGuard check this specific session hasn't
        // been revoked on every request, instead of only at the next
        // token refresh — see that guard for why this matters.
        sid: sessionId,
      },
      {
        secret: this.jwtConfig.accessSecret,
        expiresIn: this.jwtConfig.accessExpiresIn,
        algorithm: 'HS256',
      },
    );
  }

  private async generateRefreshToken(userId: string): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: userId,
        iss: 'hisabkitab-api',
        aud: 'hisabkitab-client',
      },
      {
        secret: this.jwtConfig.refreshSecret,
        expiresIn: this.jwtConfig.refreshExpiresIn,
        algorithm: 'HS256',
      },
    );
  }

  /**
   * Phase 2: replaces the old single-hashedRefreshToken-on-User column
   * — a new login no longer silently invalidates every other device's
   * session. Each call creates one new account_sessions row; callers
   * are responsible for calling this exactly once per issued refresh
   * token.
   */
  private async createSession(
    userId: string,
    refreshToken: string,
    meta: AuthRequestMeta,
  ): Promise<AccountSession> {
    const hashedRefreshToken = await bcrypt.hash(refreshToken, BCRYPT_ROUNDS);
    const session = this.sessionRepository.create({
      userId,
      hashedRefreshToken,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      device: meta.deviceInfo,
      lastActiveAt: new Date(),
    });
    return this.sessionRepository.save(session);
  }

  // Signed, short-lived stand-in for a raw userId across the multi-step
  // registration flow (register -> verify-otp -> choose-plan ->
  // set-password). Proves the caller is the one who just registered this
  // email instead of trusting whatever id they put in the request body —
  // without this, anyone who learned/guessed a pending userId could drive
  // someone else's registration to completion with a password of their
  // choosing. 30 minutes is enough to comfortably finish all three steps;
  // a stale/abandoned attempt just has to start over via /auth/register.
  private async generateRegistrationToken(userId: string): Promise<string> {
    const payload: RegistrationTokenPayload = {
      sub: userId,
      purpose: 'registration',
    };
    return this.jwtService.signAsync(payload, {
      secret: this.jwtConfig.accessSecret,
      expiresIn: '30m',
      algorithm: 'HS256',
    });
  }

  private async verifyRegistrationToken(token: string): Promise<string> {
    let payload: RegistrationTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RegistrationTokenPayload>(
        token,
        { secret: this.jwtConfig.accessSecret, algorithms: ['HS256'] },
      );
    } catch {
      throw new UnauthorizedException(
        'Registration session is invalid or has expired — please start over.',
      );
    }

    if (payload.purpose !== 'registration') {
      throw new UnauthorizedException('Invalid registration session.');
    }

    return payload.sub;
  }

  private async resumeRegistration(
    user: User,
    phone: string,
    fullName: string,
  ) {
    // keep details in sync in case they changed them on retry
    user.phone = phone;
    user.fullName = fullName;
    await this.userRepository.save(user);

    switch (user.registrationStatus) {
      case RegistrationStatus.PENDING_PLAN:
        return {
          message: 'Continue registration',
          registrationToken: await this.generateRegistrationToken(user.id),
          nextStep: 'choose-plan',
        };
      case RegistrationStatus.PENDING_PASSWORD:
        return {
          message: 'Continue registration',
          registrationToken: await this.generateRegistrationToken(user.id),
          nextStep: 'set-password',
        };
      default: // not yet verified — treat as pre-OTP stage
        return this.issueOtpAndRespond(user);
    }
  }

  private async issueOtpAndRespond(user: User) {
    const existing = await this.emailOtpRepository.findOne({
      where: { email: user.email, used: false },
      order: { createdAt: 'DESC' },
    });

    if (existing && existing.expiresAt > new Date()) {
      return {
        message: 'OTP already sent, check your email',
        registrationToken: await this.generateRegistrationToken(user.id),
        nextStep: 'verify-otp',
      };
    }

    if (existing) {
      await this.emailOtpRepository.remove(existing);
    }

    const otp = generateOtp();
    const expiresAt = new Date(Date.now() + 2.5 * 60 * 1000);

    const emailOtp = this.emailOtpRepository.create({
      email: user.email,
      otp,
      expiresAt,
    });
    await this.emailOtpRepository.save(emailOtp);
    await this.mailService.sendOtp(user.email, otp);

    return {
      message: 'OTP sent successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'verify-otp',
    };
  }

  //other services

  async register(registerDto: RegisterDto) {
    const { phone, email, fullName } = registerDto;

    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      // Deliberately a distinct, informative code here (unlike login's
      // generic "Invalid email or password" for a deleted account) —
      // someone trying to register with this email needs to know to
      // contact support rather than just retrying forever. The email
      // only becomes registrable again once the account is hard-purged
      // (see the Phase 7 purgeDeletedAccounts job).
      if (existingUser.deletedAt) {
        throw new ConflictException({
          message: 'This email belongs to a deleted account. Contact support.',
          code: 'ACCOUNT_DELETED_CONTACT_SUPPORT',
        });
      }
      if (existingUser.registrationStatus === RegistrationStatus.COMPLETED) {
        throw new ConflictException('Email already exists');
      }
      // abandoned mid-flow — resume instead of blocking
      return this.resumeRegistration(existingUser, phone, fullName);
    }

    const user = this.userRepository.create({ phone, email, fullName });
    await this.userRepository.save(user);
    return this.issueOtpAndRespond(user);
  }

  async login(loginDto: LoginDto, meta: AuthRequestMeta) {
    const { identifier, password } = loginDto;

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :identifier', { identifier })
      .orWhere('user.phone = :identifier', { identifier })
      .getOne();

    if (!user || user.deletedAt) {
      // A soft-deleted account looks exactly like no account at all —
      // same generic message, no hint that credentials would otherwise
      // have been valid.
      await this.securityEventsService.recordLoginFailed(meta);
      throw new UnauthorizedException('Invalid email or password');
    }

    if (
      user.registrationStatus !== RegistrationStatus.COMPLETED ||
      !user.passwordHash
    ) {
      // Deliberately the same generic message as a wrong password below —
      // revealing that this email is mid-registration (plus its userId and
      // next step) let an attacker learn enough to drive someone else's
      // registration to completion via set-password. The real owner
      // resumes via POST /auth/register with the same email, which already
      // picks the flow back up and issues a fresh registrationToken.
      await this.securityEventsService.recordLoginFailed(meta);
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      await this.securityEventsService.recordLoginFailed(meta);
      throw new UnauthorizedException('Account is inactive');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);

    if (!isMatch) {
      await this.securityEventsService.recordLoginFailed(meta);
      throw new UnauthorizedException('Invalid email or password');
    }

    // Checked AFTER the password match (not before) — a suspended
    // account shouldn't let an attacker learn its suspension state by
    // trying arbitrary passwords; only someone who actually knows the
    // real password gets this (more specific) rejection instead of the
    // generic "Invalid email or password".
    if (user.suspendedAt) {
      throwAccountSuspended();
    }

    // Must run before createSession below — "new device" is determined
    // by whether any EXISTING session already has this device string.
    await this.securityEventsService.recordLoginSuccess(user.id, meta);

    const refreshToken = await this.generateRefreshToken(user.id);

    // Session must exist before the access token is minted — the token
    // needs the session's own id (sid) embedded in it.
    const session = await this.createSession(user.id, refreshToken, meta);

    const accessToken = await this.generateAccessToken(user.id, session.id);

    return {
      message: 'Login successfully',
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
      },
    };
  }

  async verifyOtp(verifyOtpDto: VerifyOtpDto) {
    const { registrationToken, otp } = verifyOtpDto;
    const userId = await this.verifyRegistrationToken(registrationToken);

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    const emailOtp = await this.emailOtpRepository.findOne({
      where: {
        email: user.email,
        otp,
        used: false,
      },
    });

    if (!emailOtp) {
      throw new BadRequestException('Invalid Otp');
    }

    if (emailOtp.expiresAt < new Date()) {
      throw new BadRequestException('OTP has expired');
    }

    emailOtp.used = true;

    await this.emailOtpRepository.save(emailOtp);

    user.isVerified = true;

    user.registrationStatus = RegistrationStatus.PENDING_PLAN;

    await this.userRepository.save(user);

    return {
      message: 'OTP verified successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'choose-plan',
    };
  }

  async chooseplan(choosePlanDto: ChoosePlanDto) {
    const { registrationToken, tenantType } = choosePlanDto;
    const userId = await this.verifyRegistrationToken(registrationToken);

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (!user.isVerified) {
      throw new BadRequestException('Verify your email first');
    }

    if (user.registrationStatus !== RegistrationStatus.PENDING_PLAN) {
      throw new BadRequestException('User is not eligible to choose a plan.');
    }

    user.intendedTenantType = tenantType;

    user.registrationStatus = RegistrationStatus.PENDING_PASSWORD;

    await this.userRepository.save(user);

    return {
      message: 'Plan selected successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'set-password',
    };
  }

  async setPassword(setPasswordDto: SetPasswordDto, meta: AuthRequestMeta) {
    const { registrationToken, password } = setPasswordDto;
    const userId = await this.verifyRegistrationToken(registrationToken);

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (user.registrationStatus !== RegistrationStatus.PENDING_PASSWORD) {
      throw new BadRequestException(
        'Please complete previous registration steps.',
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    user.passwordHash = passwordHash;

    user.isActive = true;

    user.registrationStatus = RegistrationStatus.COMPLETED;

    await this.userRepository.save(user);

    // Signup is complete — every account gets a 14-day FREE-plan trial
    // automatically from here. This is the one place registrationStatus
    // flips to COMPLETED, so this never runs twice for the same account.
    await this.subscriptionService.createInitialSubscription(user.id);

    const refreshToken = await this.generateRefreshToken(user.id);

    const session = await this.createSession(user.id, refreshToken, meta);

    const accessToken = await this.generateAccessToken(user.id, session.id);

    return {
      message: 'Password set successfully',
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
      },
    };
  }

  async refreshTokens(
    user: { id: string; refreshToken: string },
    meta: AuthRequestMeta,
  ) {
    const sessions = await this.sessionRepository
      .createQueryBuilder('session')
      .addSelect('session.hashedRefreshToken')
      .where('session.userId = :userId', { userId: user.id })
      .andWhere('session.revokedAt IS NULL')
      .getMany();

    let matched: AccountSession | null = null;
    for (const session of sessions) {
      if (await bcrypt.compare(user.refreshToken, session.hashedRefreshToken)) {
        matched = session;
        break;
      }
    }

    if (!matched) {
      throw new UnauthorizedException('Need to Login first');
    }

    const existingUser = await this.userRepository.findOne({
      where: { id: user.id },
    });

    if (!existingUser || !existingUser.isActive) {
      throw new UnauthorizedException();
    }

    const accessToken = await this.generateAccessToken(
      existingUser.id,
      matched.id,
    );

    const refreshToken = await this.generateRefreshToken(existingUser.id);

    matched.hashedRefreshToken = await bcrypt.hash(refreshToken, BCRYPT_ROUNDS);
    matched.lastActiveAt = new Date();
    matched.ipAddress = meta.ipAddress ?? matched.ipAddress;
    matched.userAgent = meta.userAgent ?? matched.userAgent;
    matched.device = meta.deviceInfo ?? matched.device;
    await this.sessionRepository.save(matched);

    return {
      message: 'refresh access token successfully',
      accessToken,
      refreshToken,
    };
  }

  async forgetPassword(forgetPasswordDto: ForgetPasswordDto) {
    const { identifier } = forgetPasswordDto;

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect(['user.passwordResetToken', 'user.passwordResetExpires'])
      .where('user.email = :identifier', { identifier })
      .orWhere('user.phone = :identifier', { identifier })
      .getOne();

    if (!user) {
      return {
        message:
          'If an account with that email or phone exists, a password reset link has been sent.',
      };
    }

    // Generate reset token
    const resetToken = generateForgetToken();

    // Hash the token before storing
    const hashedToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');

    user.passwordResetToken = hashedToken;
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);

    await this.userRepository.save(user);

    // Build the frontend reset URL
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

    // Send email
    await this.mailService.sendForgetPassUrl(user.email, resetUrl);

    return {
      message: 'Password reset link sent successfully.',
    };
  }

  async updatePassword(
    updatePasswordDto: UpdatePasswordDto,
    meta: AuthRequestMeta,
  ) {
    const { token, newPassword } = updatePasswordDto;

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect([
        'user.passwordHash',
        'user.passwordResetToken',
        'user.passwordResetExpires',
      ])
      .where('user.passwordResetToken = :hashedToken', { hashedToken })
      .andWhere('user.passwordResetExpires > :now', {
        now: new Date(),
      })
      .getOne();

    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Hash the new password
    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    // Invalidate the reset token
    user.passwordResetToken = null;
    user.passwordResetExpires = null;

    await this.userRepository.save(user);

    // Log out every device — same intent as the old
    // `user.hashedRefreshToken = null`, just across every active
    // session instead of the single one that column could hold.
    await this.sessionRepository.update(
      { userId: user.id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.securityEventsService.recordPasswordReset(user.id, meta);

    return {
      message: 'Password updated successfully.',
    };
  }

  /**
   * Authenticated change-password (knows the current password) —
   * distinct from the forgot/reset flow above, and from
   * AuditAction.PASSWORD_CHANGE vs PASSWORD_RESET in Addition C.
   * Revokes every OTHER session (not the one making this request —
   * forcing the caller to immediately re-login right after successfully
   * changing their own password would be a bad, and pointless, UX).
   */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: AuthRequestMeta,
    currentSessionId?: string,
  ) {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: userId })
      .getOne();

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException();
    }

    const isMatch = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!isMatch) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.userRepository.save(user);

    await this.sessionRepository.update(
      {
        userId,
        revokedAt: IsNull(),
        ...(currentSessionId ? { id: Not(currentSessionId) } : {}),
      },
      { revokedAt: new Date() },
    );

    await this.securityEventsService.recordPasswordChange(userId, meta);

    return { message: 'Password changed successfully.' };
  }

  /**
   * backend-gaps.md #38 — tenant self-service "delete my account".
   * Typed email + password re-entry is the two-factor confirmation for
   * this (no separate "reason" field like the admin-triggered version
   * takes). Reuses the exact same soft-delete mechanics as
   * AdminAccountsService.softDelete: a 30-day grace period, every owned
   * business/family suspended immediately (their other
   * staff/family members notified), and every active session revoked
   * right away rather than waiting for token expiry.
   */
  async deleteOwnAccount(
    userId: string,
    dto: DeleteAccountDto,
    meta: SecurityEventMeta,
  ): Promise<{ message: string }> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: userId })
      .getOne();

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException();
    }
    // Reachable despite every session being revoked on delete: the
    // deleting session's own token stays valid for up to
    // AccountStatusService's 30s positive-result cache window, so a
    // repeat call on that same token within that window must still be
    // rejected cleanly rather than re-running the whole deletion.
    if (user.deletedAt) {
      throw new BadRequestException('Account is already deleted');
    }
    if (user.email.toLowerCase() !== dto.email.toLowerCase()) {
      throw new BadRequestException("Email doesn't match your account's email");
    }
    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Password is incorrect');
    }

    const now = new Date();
    const purgeDate = new Date(
      now.getTime() + getAccountPurgeDays() * 24 * 60 * 60 * 1000,
    );

    user.deletedAt = now;
    user.deletedReason = 'Self-service deletion requested by account holder';
    user.deletedBy = userId;
    await this.userRepository.save(user);

    await this.sessionRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: now },
    );

    await suspendOwnedWorkspacesAndNotify(
      {
        businessRepo: this.businessRepository,
        familyRepo: this.familyRepository,
        staffRepo: this.staffRepository,
        familyMemberRepo: this.familyMemberRepository,
        userRepo: this.userRepository,
        notificationsService: this.notificationsService,
      },
      userId,
      purgeDate,
    );

    await this.securityEventsService.recordAccountDeletion(userId, meta);

    return {
      message: `Your account has been deleted. It will be permanently removed in ${getAccountPurgeDays()} days unless you contact support to restore it.`,
    };
  }

  async logout(
    userId: string,
    refreshToken: string | undefined,
  ): Promise<{ message: string }> {
    if (refreshToken) {
      const sessions = await this.sessionRepository
        .createQueryBuilder('session')
        .addSelect('session.hashedRefreshToken')
        .where('session.userId = :userId', { userId })
        .andWhere('session.revokedAt IS NULL')
        .getMany();

      for (const session of sessions) {
        if (await bcrypt.compare(refreshToken, session.hashedRefreshToken)) {
          session.revokedAt = new Date();
          await this.sessionRepository.save(session);
          break;
        }
      }
    }

    return { message: 'Logged out successfully.' };
  }

  /**
   * Every currently active (non-revoked) session for this user.
   * `currentSessionId` (the `sid` of the access token making this
   * request) flags which row is `isCurrent` — see backend-gaps.md #36.
   */
  async listSessions(
    userId: string,
    currentSessionId?: string,
  ): Promise<(AccountSession & { isCurrent: boolean })[]> {
    const sessions = await this.sessionRepository.find({
      where: { userId, revokedAt: IsNull() },
      order: { lastActiveAt: 'DESC' },
    });
    return sessions.map((session) => ({
      ...session,
      isCurrent: session.id === currentSessionId,
    }));
  }

  /**
   * Revoke one specific session by id — e.g. "sign out that other
   * device" from a sessions list UI. Fires the SESSION_REVOKED
   * security event (unlike plain self-logout, which doesn't — revoking
   * a *different* session than the one making the request is the
   * alert-worthy case). `currentSessionId` is the caller's own session
   * (the access token's `sid`) — revoking it through this generic
   * endpoint is rejected; Logout is the correct action for that.
   */
  async revokeSession(
    userId: string,
    sessionId: string,
    meta: AuthRequestMeta,
    currentSessionId?: string,
  ): Promise<void> {
    if (sessionId === currentSessionId) {
      throw new BadRequestException(
        "You can't revoke your own current session this way — use Logout instead.",
      );
    }

    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, userId, revokedAt: IsNull() },
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    session.revokedAt = new Date();
    await this.sessionRepository.save(session);
    await this.securityEventsService.recordSessionRevoked(userId, meta);
  }

  async resendCode(resendOtpDto: ResendOtpDto) {
    const { identifier } = resendOtpDto;

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :identifier', { identifier })
      .orWhere('user.phone = :identifier', { identifier })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.isVerified) {
      throw new BadRequestException('Account is already verified.');
    }

    const emailOtp = await this.emailOtpRepository.findOne({
      where: {
        email: user.email,
        used: false,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    if (emailOtp && emailOtp.expiresAt > new Date()) {
      throw new BadRequestException(
        'Current OTP is still valid. Please wait before requesting another.',
      );
    }

    // Mark old OTP as used
    if (emailOtp) {
      await this.emailOtpRepository.remove(emailOtp);
    }

    // Generate OTP
    const otp = generateOtp();

    // OTP expires in 2.5 minutes
    const expiresAt = new Date(Date.now() + 2.5 * 60 * 1000);

    // Save OTP
    const newOtp = this.emailOtpRepository.create({
      email: user.email,
      otp,
      expiresAt,
    });

    await this.emailOtpRepository.save(newOtp);

    // Send Email
    await this.mailService.sendOtp(user.email, otp);

    return {
      message: 'OTP sent successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'verify-otp',
    };
  }
}
