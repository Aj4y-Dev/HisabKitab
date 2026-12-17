import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Inject,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { generateSecret, generateURI, verify } from 'otplib';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import adminJwtConfiguration from 'src/config/admin-jwt.config';
import { AdminRbacService } from 'src/admin-rbac/admin-rbac.service';
import { PlatformAdmin } from './entities/platform-admin.entity';
import { AdminSession } from './entities/admin-session.entity';
import { AdminLoginDto } from './dto/admin-login.dto';
import { AdminVerifyMfaDto } from './dto/admin-verify-mfa.dto';
import { AdminChangePasswordDto } from './dto/admin-change-password.dto';
import {
  encryptSecret,
  decryptSecret,
} from 'src/common/crypto/secret-box.util';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 15;
const PRE_AUTH_TOKEN_TTL = '5m';
// Exported — AdminManagementService's accept-invite hashes a brand new
// password with this same cost factor, rather than duplicating the
// number with its own meaning of "why 12."
export const ADMIN_BCRYPT_ROUNDS = 12;

export interface AdminRequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
  deviceInfo: string | null;
}

@Injectable()
export class AdminAuthService {
  constructor(
    @Inject(adminJwtConfiguration.KEY)
    private readonly adminJwtConfig: ConfigType<typeof adminJwtConfiguration>,

    @InjectRepository(PlatformAdmin)
    private readonly adminRepo: Repository<PlatformAdmin>,

    @InjectRepository(AdminSession)
    private readonly sessionRepo: Repository<AdminSession>,

    private readonly jwtService: JwtService,
    private readonly adminRbacService: AdminRbacService,
  ) {}

  // --- token helpers ---------------------------------------------------

  private async signAccessToken(
    admin: Pick<PlatformAdmin, 'id' | 'email' | 'roleId'>,
    stage: 'pending' | 'authenticated',
    sessionId?: string,
  ): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: admin.id,
        email: admin.email,
        roleId: admin.roleId,
        stage,
        // Identifies which admin_sessions row this token belongs to —
        // needed so changePassword can exclude the caller's own current
        // session from the "revoke everything else" sweep below. Only
        // meaningful once stage === 'authenticated' — a pending token
        // predates any session.
        sid: sessionId,
      },
      {
        secret: this.adminJwtConfig.accessSecret,
        expiresIn:
          stage === 'pending'
            ? PRE_AUTH_TOKEN_TTL
            : this.adminJwtConfig.accessExpiresIn,
        // Distinct audiences per stage — see admin-jwt.config.ts. This is
        // what makes a pending token physically unusable on any route
        // other than setup-mfa/verify-mfa, and vice versa.
        audience:
          stage === 'pending'
            ? this.adminJwtConfig.pendingAudience
            : this.adminJwtConfig.audience,
        issuer: this.adminJwtConfig.issuer,
        algorithm: 'HS256',
      },
    );
  }

  private async signRefreshToken(adminId: string): Promise<string> {
    return this.jwtService.signAsync(
      { sub: adminId },
      {
        secret: this.adminJwtConfig.refreshSecret,
        expiresIn: this.adminJwtConfig.refreshExpiresIn,
        audience: this.adminJwtConfig.audience,
        issuer: this.adminJwtConfig.issuer,
        algorithm: 'HS256',
      },
    );
  }

  // Public — reused by AdminManagementService so list/invite/
  // change-role/deactivate responses share one definition of "what's
  // safe to send back," rather than each hand-rolling the same shape.
  toSafeProfile(admin: PlatformAdmin) {
    return {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      roleId: admin.roleId,
      roleName: admin.role?.name,
      mfaEnabled: admin.mfaEnabled,
      isActive: admin.isActive,
      lastLoginAt: admin.lastLoginAt,
    };
  }

  private readonly TOTP_PERIOD_SECONDS = 30;

  private currentTotpStep(): bigint {
    return BigInt(Math.floor(Date.now() / 1000 / this.TOTP_PERIOD_SECONDS));
  }

  private async recordFailedAttempt(admin: PlatformAdmin): Promise<void> {
    admin.failedLoginAttempts += 1;
    if (admin.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      admin.lockedUntil = new Date(
        Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000,
      );
      admin.failedLoginAttempts = 0;
    }
    await this.adminRepo.save(admin);
  }

  // --- public flow -------------------------------------------------------

  /**
   * Step 1 of 2. Verifies the password only — returns a short-lived
   * 'pending' stage access token, not a session. The caller must then hit
   * setup-mfa (first login) or verify-mfa (every login after) before a
   * real session/refresh token is issued.
   */
  async login(dto: AdminLoginDto) {
    const admin = await this.adminRepo
      .createQueryBuilder('admin')
      .addSelect('admin.passwordHash')
      .where('admin.email = :email', { email: dto.email })
      .getOne();

    if (!admin) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!admin.isActive) {
      throw new ForbiddenException('Account is inactive');
    }

    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      throw new ForbiddenException(
        'Account is temporarily locked due to repeated failed logins. Try again later.',
      );
    }

    // No password set yet — an invited admin who hasn't completed
    // accept-invite. Same generic rejection as a wrong password, no
    // hint that this account exists but is mid-invite.
    if (!admin.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(dto.password, admin.passwordHash);

    if (!isMatch) {
      await this.recordFailedAttempt(admin);
      throw new UnauthorizedException('Invalid email or password');
    }

    admin.failedLoginAttempts = 0;
    admin.lockedUntil = null;
    await this.adminRepo.save(admin);

    const preAuthToken = await this.signAccessToken(admin, 'pending');

    return {
      preAuthToken,
      mfaSetupRequired: !admin.mfaEnabled,
    };
  }

  /**
   * Called with a 'pending' token. Generates (and stores encrypted) a new
   * TOTP secret for this admin. mfaEnabled only flips to true once
   * verify-mfa succeeds for the first time — calling this again before
   * that just replaces the pending secret, which is fine.
   */
  async setupMfa(adminId: string) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin) {
      throw new UnauthorizedException();
    }
    if (admin.mfaEnabled) {
      throw new BadRequestException('MFA is already enabled for this account.');
    }

    const secret = generateSecret();
    admin.mfaSecret = encryptSecret(secret);
    await this.adminRepo.save(admin);

    const otpauthUrl = generateURI({
      issuer: 'HisabKitab Admin',
      label: admin.email,
      secret,
    });

    return { secret, otpauthUrl };
  }

  /**
   * Step 2 of 2. Called with a 'pending' token + a 6-digit TOTP code.
   * On success, confirms MFA (if this was first-time setup) and issues the
   * real 'authenticated' session: access token + refresh token backed by
   * a new admin_sessions row.
   */
  async verifyMfa(
    adminId: string,
    dto: AdminVerifyMfaDto,
    meta: AdminRequestMeta,
  ) {
    const admin = await this.adminRepo
      .createQueryBuilder('admin')
      .addSelect('admin.mfaSecret')
      .where('admin.id = :id', { id: adminId })
      .getOne();

    if (!admin || !admin.mfaSecret) {
      throw new BadRequestException(
        'MFA has not been set up for this account.',
      );
    }

    // The pending token is short-lived (5m) but a locked-out admin could
    // otherwise still get several MFA guesses in before it expires —
    // check the same lockout the login step enforces.
    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      throw new ForbiddenException(
        'Account is temporarily locked due to repeated failed attempts. Try again later.',
      );
    }

    const secret = decryptSecret(admin.mfaSecret);
    const result = await verify({ secret, token: dto.code });

    // Replay guard: refuse a code whose time-step is not strictly newer
    // than the last one this admin successfully used, even if otplib
    // would otherwise accept it (its default tolerance window). This is
    // checked *in addition to* result.valid, not instead of it.
    const currentStep = this.currentTotpStep();
    const lastUsedStep =
      admin.lastUsedTotpStep !== null ? BigInt(admin.lastUsedTotpStep) : null;
    const isReplay = lastUsedStep !== null && currentStep <= lastUsedStep;

    if (!result.valid || isReplay) {
      await this.recordFailedAttempt(admin);
      throw new UnauthorizedException('Invalid MFA code');
    }

    if (!admin.mfaEnabled) {
      admin.mfaEnabled = true;
    }
    admin.failedLoginAttempts = 0;
    admin.lockedUntil = null;
    admin.lastUsedTotpStep = currentStep.toString();
    admin.lastLoginAt = new Date();
    await this.adminRepo.save(admin);

    const refreshToken = await this.signRefreshToken(admin.id);
    const hashedRefreshToken = await bcrypt.hash(
      refreshToken,
      ADMIN_BCRYPT_ROUNDS,
    );

    // Session must exist before the access token is minted — the token
    // needs the session's own id (sid) embedded in it.
    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        adminId: admin.id,
        hashedRefreshToken,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        device: meta.deviceInfo,
        lastActiveAt: new Date(),
      }),
    );

    const accessToken = await this.signAccessToken(
      admin,
      'authenticated',
      session.id,
    );

    return {
      accessToken,
      refreshToken,
      admin: this.toSafeProfile(admin),
    };
  }

  /**
   * Rotates the refresh token for whichever active session the raw
   * refresh token matches, enforcing the idle timeout along the way. The
   * refresh JWT only carries the adminId (no session id), so the matching
   * session is found by bcrypt-comparing against every active session's
   * hash — admins rarely have more than a handful of concurrent sessions.
   */
  async refresh(adminId: string, refreshToken: string, meta: AdminRequestMeta) {
    const sessions = await this.sessionRepo
      .createQueryBuilder('session')
      .addSelect('session.hashedRefreshToken')
      .where('session.adminId = :adminId', { adminId })
      .andWhere('session.revokedAt IS NULL')
      .getMany();

    let matched: AdminSession | null = null;
    for (const session of sessions) {
      if (await bcrypt.compare(refreshToken, session.hashedRefreshToken)) {
        matched = session;
        break;
      }
    }

    if (!matched) {
      throw new UnauthorizedException('Session not found or already revoked');
    }

    const idleLimitMs = this.adminJwtConfig.idleTimeoutMinutes * 60 * 1000;
    if (Date.now() - matched.lastActiveAt.getTime() > idleLimitMs) {
      matched.revokedAt = new Date();
      await this.sessionRepo.save(matched);
      throw new UnauthorizedException(
        'Session expired due to inactivity. Please log in again.',
      );
    }

    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException();
    }

    const newAccessToken = await this.signAccessToken(
      admin,
      'authenticated',
      matched.id,
    );
    const newRefreshToken = await this.signRefreshToken(admin.id);

    matched.hashedRefreshToken = await bcrypt.hash(
      newRefreshToken,
      ADMIN_BCRYPT_ROUNDS,
    );
    matched.lastActiveAt = new Date();
    matched.ipAddress = meta.ipAddress ?? matched.ipAddress;
    matched.userAgent = meta.userAgent ?? matched.userAgent;
    matched.device = meta.deviceInfo ?? matched.device;
    await this.sessionRepo.save(matched);

    return { accessToken: newAccessToken, refreshToken: newRefreshToken };
  }

  async logout(
    adminId: string,
    refreshToken: string | undefined,
  ): Promise<void> {
    if (!refreshToken) {
      return;
    }

    const sessions = await this.sessionRepo
      .createQueryBuilder('session')
      .addSelect('session.hashedRefreshToken')
      .where('session.adminId = :adminId', { adminId })
      .andWhere('session.revokedAt IS NULL')
      .getMany();

    for (const session of sessions) {
      if (await bcrypt.compare(refreshToken, session.hashedRefreshToken)) {
        session.revokedAt = new Date();
        await this.sessionRepo.save(session);
        break;
      }
    }
  }

  /**
   * Mirrors the tenant side's AuthService.listSessions exactly —
   * `isCurrent` lets the Sessions UI badge "this device" and refuse to
   * let the caller revoke the session making the request via the
   * generic revoke button below.
   */
  async listSessions(
    adminId: string,
    currentSessionId?: string,
  ): Promise<(AdminSession & { isCurrent: boolean })[]> {
    const sessions = await this.sessionRepo.find({
      where: { adminId, revokedAt: IsNull() },
      order: { lastActiveAt: 'DESC' },
    });
    return sessions.map((session) => ({
      ...session,
      isCurrent: session.id === currentSessionId,
    }));
  }

  /**
   * Revoke one specific session by id — e.g. "sign out that other
   * device" from the Sessions UI. Revoking the session making THIS
   * request is rejected, same as the tenant side — Logout is the
   * correct action for that.
   */
  async revokeSession(
    adminId: string,
    sessionId: string,
    currentSessionId?: string,
  ): Promise<void> {
    if (sessionId === currentSessionId) {
      throw new BadRequestException(
        "You can't revoke your own current session this way — use Logout instead.",
      );
    }

    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, adminId, revokedAt: IsNull() },
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    session.revokedAt = new Date();
    await this.sessionRepo.save(session);
  }

  async me(adminId: string) {
    const admin = await this.adminRepo.findOne({
      where: { id: adminId },
      relations: { role: true },
    });
    if (!admin) {
      throw new UnauthorizedException();
    }
    // Not folded into toSafeProfile() — that method is reused by
    // AdminManagementService for responses about OTHER admins (list/
    // invite/change-role/deactivate), where "this admin's own effective
    // permissions" doesn't apply.
    const permissions = await this.adminRbacService.getEffectivePermissions(
      admin.roleId,
    );
    return { ...this.toSafeProfile(admin), permissions };
  }

  async changePassword(
    adminId: string,
    dto: AdminChangePasswordDto,
    currentSessionId?: string,
  ): Promise<void> {
    const admin = await this.adminRepo
      .createQueryBuilder('admin')
      .addSelect('admin.passwordHash')
      .where('admin.id = :id', { id: adminId })
      .getOne();

    if (!admin || !admin.passwordHash) {
      throw new UnauthorizedException();
    }

    const isMatch = await bcrypt.compare(
      dto.currentPassword,
      admin.passwordHash,
    );
    if (!isMatch) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    admin.passwordHash = await bcrypt.hash(
      dto.newPassword,
      ADMIN_BCRYPT_ROUNDS,
    );
    await this.adminRepo.save(admin);

    // Revoke every OTHER session — not the one making this request, same
    // fix and rationale as the tenant side (AuthService.changePassword):
    // forcing the caller to immediately re-login right after successfully
    // changing their own password is a bad, pointless UX.
    await this.sessionRepo.update(
      {
        adminId,
        revokedAt: IsNull(),
        ...(currentSessionId ? { id: Not(currentSessionId) } : {}),
      },
      { revokedAt: new Date() },
    );
  }

  /**
   * Mints the same 'pending' stage token login's step 1 does, for a
   * caller (AdminManagementService.acceptInvite) that just set a
   * password out-of-band rather than verifying one — a freshly
   * accepted invite lands in the exact same setup-mfa/verify-mfa flow
   * a first login does, no separate code path.
   */
  async issuePendingToken(
    admin: Pick<PlatformAdmin, 'id' | 'email' | 'roleId'>,
  ): Promise<string> {
    return this.signAccessToken(admin, 'pending');
  }

  /**
   * SUPER_ADMIN-only recovery path (gated by @AdminPermission in the
   * calling controller, not here) for an admin who lost their
   * authenticator — the only other way mfaEnabled can go back to false
   * once set. Clears the stored secret/replay-step and revokes every
   * session for that admin, so they must fully re-login and re-enroll
   * MFA from scratch. The caller is responsible for audit logging (the
   * global AdminAuditInterceptor covers this automatically since it's a
   * normal admin route).
   */
  async resetMfa(targetAdminId: string): Promise<void> {
    const admin = await this.adminRepo.findOne({
      where: { id: targetAdminId },
    });
    if (!admin) {
      throw new BadRequestException('Admin not found');
    }

    admin.mfaEnabled = false;
    admin.mfaSecret = null;
    admin.lastUsedTotpStep = null;
    await this.adminRepo.save(admin);

    await this.sessionRepo.update(
      { adminId: targetAdminId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }
}
