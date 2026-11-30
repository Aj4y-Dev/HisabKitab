import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { EmalOtp } from 'src/auth/entities/email-otp.entity';
import { User } from 'src/auth/entities/auth.entity';
import { AccountSession } from 'src/auth/entities/account-session.entity';
import { AdminSession } from 'src/admin-auth/entities/admin-session.entity';

const SESSION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Housekeeping only — never touches anything still potentially valid.
 * Four independent sweeps, each counted separately into one total:
 *  - email_otps already past their own short expiry.
 *  - users.passwordResetToken/Expires cleared once past their own
 *    15-minute expiry (the row itself is untouched).
 *  - account_sessions / admin_sessions revoked more than 30 days ago —
 *    never a still-active session, revoked or not.
 */
@Injectable()
export class CleanupJob {
  constructor(
    @InjectRepository(EmalOtp)
    private readonly emailOtpRepo: Repository<EmalOtp>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(AccountSession)
    private readonly accountSessionRepo: Repository<AccountSession>,
    @InjectRepository(AdminSession)
    private readonly adminSessionRepo: Repository<AdminSession>,
  ) {}

  async execute(): Promise<number> {
    const now = new Date();
    const sessionCutoff = new Date(Date.now() - SESSION_RETENTION_MS);

    const otpResult = await this.emailOtpRepo.delete({
      expiresAt: LessThan(now),
    });

    const resetTokenResult = await this.userRepo
      .createQueryBuilder()
      .update(User)
      .set({ passwordResetToken: null, passwordResetExpires: null })
      .where('passwordResetExpires < :now', { now })
      .execute();

    const accountSessionResult = await this.accountSessionRepo
      .createQueryBuilder()
      .delete()
      .where('revoked_at IS NOT NULL')
      .andWhere('revoked_at < :cutoff', { cutoff: sessionCutoff })
      .execute();

    const adminSessionResult = await this.adminSessionRepo
      .createQueryBuilder()
      .delete()
      .where('revoked_at IS NOT NULL')
      .andWhere('revoked_at < :cutoff', { cutoff: sessionCutoff })
      .execute();

    return (
      (otpResult.affected ?? 0) +
      (resetTokenResult.affected ?? 0) +
      (accountSessionResult.affected ?? 0) +
      (adminSessionResult.affected ?? 0)
    );
  }
}
