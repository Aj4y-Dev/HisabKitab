import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLogService } from 'src/audit-logs/audit-logs.service';
import { AuditAction } from 'src/audit-logs/entities/audit-log.entity';
import { NotificationsService } from 'src/notifications/notifications.service';
import { AccountSession } from './entities/account-session.entity';

export interface SecurityEventMeta {
  ipAddress: string | null;
  deviceInfo: string | null;
}

/**
 * Addition C: automatically writes audit_logs (and, for the subset that
 * actually warrants interrupting someone, notifications) for tenant
 * account security events — without relying on @Audit()/
 * AuditInterceptor, since login/password-reset/etc. either happen
 * before a successful authenticated response exists at all, or aren't
 * tied to a single workspace the interceptor's decorator pattern
 * assumes.
 *
 * Deliberately NOT every event creates a notification — audit_logs
 * gets all of them (that's what feeds the Settings > Activity Log
 * page), but only genuinely alert-worthy ones (new device, password
 * change/reset, a session being revoked, email change) also create a
 * notification row. Plain login success/failure would just be noise
 * in a notification bell.
 *
 * No tenant 2FA exists yet (only platform admins have MFA) — no
 * recordTwoFaChange method; AuditAction.TWO_FA_CHANGE is reserved for
 * whenever that ships.
 */
@Injectable()
export class TenantSecurityEventsService {
  constructor(
    private readonly auditLogService: AuditLogService,
    private readonly notificationsService: NotificationsService,
    @InjectRepository(AccountSession)
    private readonly sessionRepo: Repository<AccountSession>,
  ) {}

  /**
   * Must be called BEFORE the new session row for this login is
   * created, so "has this device been seen before" doesn't just match
   * against itself. Returns whether this was a new device, so the
   * caller can decide what else to do with that (nothing else needed
   * right now — this method already logs/notifies).
   */
  async recordLoginSuccess(
    userId: string,
    meta: SecurityEventMeta,
  ): Promise<boolean> {
    await this.auditLogService.log({
      actorId: userId,
      action: AuditAction.LOGIN,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });

    const isNewDevice = await this.isNewDevice(userId, meta.deviceInfo);
    if (isNewDevice) {
      await this.auditLogService.log({
        actorId: userId,
        action: AuditAction.LOGIN_NEW_DEVICE,
        ipAddress: meta.ipAddress,
        deviceInfo: meta.deviceInfo,
      });
      await this.notificationsService.create({
        recipientId: userId,
        eventType: AuditAction.LOGIN_NEW_DEVICE,
        title: 'New device login',
        body: this.describeDevice(
          'A new login to your account was detected from',
          meta,
        ),
      });
    }

    return isNewDevice;
  }

  async recordLoginFailed(meta: SecurityEventMeta): Promise<void> {
    // No actorId — which account was targeted isn't recorded here
    // (same reasoning as the admin side: a failed attempt shouldn't
    // let an audit-log reader learn which email exists). ip/device are
    // still useful for abuse monitoring.
    await this.auditLogService.log({
      actorId: null,
      action: AuditAction.LOGIN_FAILED,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
  }

  async recordPasswordChange(
    userId: string,
    meta: SecurityEventMeta,
  ): Promise<void> {
    await this.auditLogService.log({
      actorId: userId,
      action: AuditAction.PASSWORD_CHANGE,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
    await this.notificationsService.create({
      recipientId: userId,
      eventType: AuditAction.PASSWORD_CHANGE,
      title: 'Password changed',
      body: this.describeDevice('Your password was changed from', meta),
    });
  }

  async recordPasswordReset(
    userId: string,
    meta: SecurityEventMeta,
  ): Promise<void> {
    await this.auditLogService.log({
      actorId: userId,
      action: AuditAction.PASSWORD_RESET,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
    await this.notificationsService.create({
      recipientId: userId,
      eventType: AuditAction.PASSWORD_RESET,
      title: 'Password reset',
      body: this.describeDevice('Your password was reset from', meta),
    });
  }

  async recordSessionRevoked(
    userId: string,
    meta: SecurityEventMeta,
  ): Promise<void> {
    await this.auditLogService.log({
      actorId: userId,
      action: AuditAction.SESSION_REVOKED,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
    await this.notificationsService.create({
      recipientId: userId,
      eventType: AuditAction.SESSION_REVOKED,
      title: 'A session was signed out',
      body: this.describeDevice('A login session was revoked from', meta),
    });
  }

  async recordEmailChange(
    userId: string,
    meta: SecurityEventMeta,
  ): Promise<void> {
    await this.auditLogService.log({
      actorId: userId,
      action: AuditAction.EMAIL_CHANGE,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
    await this.notificationsService.create({
      recipientId: userId,
      eventType: AuditAction.EMAIL_CHANGE,
      title: 'Account email changed',
      body: this.describeDevice('Your account email was changed from', meta),
    });
  }

  /**
   * No notification — there's no one left to show it to (sessions are
   * already revoked by the time this is called) and the account itself
   * is now locked out like a soft-deleted one; the audit row alone is
   * what GET /auth/security-events would have surfaced had the caller
   * not just deleted the account that reads it.
   */
  async recordAccountDeletion(
    userId: string,
    meta: SecurityEventMeta,
  ): Promise<void> {
    await this.auditLogService.log({
      actorId: userId,
      action: AuditAction.ACCOUNT_DELETED,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
    });
  }

  private async isNewDevice(
    userId: string,
    deviceInfo: string | null,
  ): Promise<boolean> {
    if (!deviceInfo) {
      // Can't fingerprint it — don't claim it's new (would notify on
      // every login from a client with no/odd User-Agent).
      return false;
    }
    const existing = await this.sessionRepo.findOne({
      where: { userId, device: deviceInfo },
    });
    return !existing;
  }

  private describeDevice(prefix: string, meta: SecurityEventMeta): string {
    const device = meta.deviceInfo ?? 'an unknown device';
    const ip = meta.ipAddress ? ` (${meta.ipAddress})` : '';
    return `${prefix} ${device}${ip}. If this wasn't you, reset your password immediately.`;
  }
}
