import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { User } from 'src/auth/entities/auth.entity';
import { AccountSession } from 'src/auth/entities/account-session.entity';

@Injectable()
export class AdminAccountsService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(AccountSession)
    private readonly sessionRepo: Repository<AccountSession>,
  ) {}

  /**
   * Suspending an account must take effect immediately, not just on the
   * next token refresh — revoking every active session here is what lets
   * AccountStatusGuard's ~30s cache window (rather than the access
   * token's full expiry) be the actual upper bound before this account
   * is locked out everywhere.
   */
  async suspendAccount(
    id: string,
    adminId: string,
    reason: string,
  ): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }

    user.suspendedAt = new Date();
    user.suspendedReason = reason;
    user.suspendedBy = adminId;
    await this.userRepo.save(user);

    await this.sessionRepo.update(
      { userId: id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    return user;
  }

  async reactivateAccount(id: string): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }

    user.suspendedAt = null;
    user.suspendedReason = null;
    user.suspendedBy = null;
    return this.userRepo.save(user);
  }
}
