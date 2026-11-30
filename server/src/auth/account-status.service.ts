import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/auth.entity';
import { AccountSession } from './entities/account-session.entity';
import { throwAccountSuspended } from './account-suspended.util';

const CACHE_TTL_MS = 30_000;

/**
 * Backs AccountStatusGuard. Without this, a revoked session or a
 * suspended account would stay usable for up to the access token's full
 * expiry (JWT_ACCESS_EXPIRES_IN, 15m by default) — nothing re-checked the
 * DB on a per-request basis before this existed. Positive results
 * ("still fine") are cached per (userId, sessionId) for up to 30s to
 * avoid a DB round-trip on every single request; a negative result is
 * never cached, so suspension/revocation always takes effect on the
 * very next request after it happens, well inside the 30s target.
 */
@Injectable()
export class AccountStatusService {
  private readonly okUntil = new Map<string, number>();

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(AccountSession)
    private readonly sessionRepo: Repository<AccountSession>,
  ) {}

  async assertActive(userId: string, sessionId?: string): Promise<void> {
    const cacheKey = `${userId}:${sessionId ?? ''}`;
    const cachedUntil = this.okUntil.get(cacheKey);
    if (cachedUntil !== undefined && cachedUntil > Date.now()) {
      return;
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.deletedAt) {
      // Same message either way — a soft-deleted account should be
      // indistinguishable from one that never existed, from the
      // caller's side.
      throw new UnauthorizedException('Account no longer exists.');
    }

    if (user.suspendedAt) {
      throwAccountSuspended();
    }

    // sessionId is absent for the registration-token flow's intermediate
    // steps, which never had a session to begin with — only a real
    // access token (minted post-login) carries one.
    if (sessionId) {
      const session = await this.sessionRepo.findOne({
        where: { id: sessionId, userId },
      });
      if (!session || session.revokedAt) {
        throw new UnauthorizedException(
          'Session has been revoked — please log in again.',
        );
      }
    }

    this.okUntil.set(cacheKey, Date.now() + CACHE_TTL_MS);
  }
}
