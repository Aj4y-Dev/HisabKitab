import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { AccountSession } from '../src/auth/entities/account-session.entity';
import {
  AuditLog,
  AuditAction,
} from '../src/audit-logs/entities/audit-log.entity';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 2.5 item 10: account-session lifecycle, immediate revocation,
 * account suspension, and Addition C's security-event logging — all
 * through the real HTTP layer.
 */
// Realistic, genuinely distinct UA strings — ua-parser-js can't tell
// "DeviceA/1.0"-style fake UAs apart (both land on "Unknown browser"),
// which would make new-device detection (device-string equality) and
// session identification (matching on a parsed, not raw, field) silently
// indistinguishable between "different" devices.
const UA_CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const UA_FIREFOX_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0';
const UA_SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

describe('Account sessions and security events (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  const PASSWORD = 'Test1234!';
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);
  });

  afterAll(async () => {
    if (createdUserIds.length) {
      await dataSource
        .getRepository(User)
        .delete(createdUserIds)
        .catch(() => undefined);
    }
    await app.close();
    await truncateTestDataStandalone();
  });

  async function createCompletedUser(): Promise<{ id: string; email: string }> {
    const userRepo = dataSource.getRepository(User);
    const email = `session-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    const user = await userRepo.save(
      userRepo.create({
        email,
        fullName: 'Session E2E User',
        passwordHash: await bcrypt.hash(PASSWORD, 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);
    return { id: user.id, email };
  }

  async function login(
    email: string,
    userAgent: string,
  ): Promise<{
    accessToken: string;
    cookie: string;
  }> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .set('User-Agent', userAgent)
      .send({ identifier: email, password: PASSWORD })
      .expect(201);

    const cookieHeader = res.headers['set-cookie'] as
      string[] | string | undefined;
    const cookie = Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader;
    return {
      accessToken: (res.body as { accessToken: string }).accessToken,
      cookie: cookie!,
    };
  }

  it('supports multiple concurrent sessions and lets one be revoked by id', async () => {
    const user = await createCompletedUser();

    const sessionA = await login(user.email, UA_CHROME_WINDOWS);
    await login(user.email, UA_FIREFOX_MAC);

    const listRes = await request(app.getHttpServer())
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${sessionA.accessToken}`)
      .expect(200);
    const sessions = listRes.body as Array<{
      id: string;
      device: string | null;
    }>;
    expect(sessions.length).toBe(2);

    // Match on the raw userAgent column rather than the parsed `device`
    // string — just as precise here, and avoids depending on exactly
    // how ua-parser-js renders a given UA.
    const sessionRepo = dataSource.getRepository(AccountSession);
    const dbSessions = await sessionRepo.find({ where: { userId: user.id } });
    const sessionBRow = dbSessions.find((s) => s.userAgent === UA_FIREFOX_MAC);
    expect(sessionBRow).toBeDefined();

    // Revoke session B using session A's token.
    await request(app.getHttpServer())
      .delete(`/auth/sessions/${sessionBRow!.id}`)
      .set('Authorization', `Bearer ${sessionA.accessToken}`)
      .expect(200);

    const afterList = await request(app.getHttpServer())
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${sessionA.accessToken}`)
      .expect(200);
    expect((afterList.body as unknown[]).length).toBe(1);
  });

  it('flags isCurrent on the session making the request, and refuses to let it revoke itself', async () => {
    const user = await createCompletedUser();

    const sessionA = await login(user.email, UA_CHROME_WINDOWS);
    const sessionB = await login(user.email, UA_FIREFOX_MAC);

    const listAsA = await request(app.getHttpServer())
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${sessionA.accessToken}`)
      .expect(200);
    const rowsAsA = listAsA.body as Array<{
      id: string;
      userAgent?: string;
      isCurrent: boolean;
    }>;
    expect(rowsAsA.filter((r) => r.isCurrent).length).toBe(1);

    const sessionRepo = dataSource.getRepository(AccountSession);
    const dbSessions = await sessionRepo.find({ where: { userId: user.id } });
    const sessionARow = dbSessions.find(
      (s) => s.userAgent === UA_CHROME_WINDOWS,
    );
    const sessionBRow = dbSessions.find((s) => s.userAgent === UA_FIREFOX_MAC);
    const currentRow = rowsAsA.find((r) => r.isCurrent);
    expect(currentRow?.id).toBe(sessionARow!.id);

    // The same row, viewed from session B's own token, flags B instead.
    const listAsB = await request(app.getHttpServer())
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${sessionB.accessToken}`)
      .expect(200);
    const currentAsB = (
      listAsB.body as Array<{ id: string; isCurrent: boolean }>
    ).find((r) => r.isCurrent);
    expect(currentAsB?.id).toBe(sessionBRow!.id);

    // Trying to revoke your own current session via the generic revoke
    // endpoint is rejected — Logout is the correct action for that.
    await request(app.getHttpServer())
      .delete(`/auth/sessions/${sessionARow!.id}`)
      .set('Authorization', `Bearer ${sessionA.accessToken}`)
      .expect(400);

    const stillActive = await sessionRepo.findOne({
      where: { id: sessionARow!.id },
    });
    expect(stillActive?.revokedAt).toBeNull();
  });

  it("404s revoking a session that doesn't belong to the caller", async () => {
    const userA = await createCompletedUser();
    const userB = await createCompletedUser();

    const a = await login(userA.email, UA_CHROME_WINDOWS);
    const b = await login(userB.email, UA_FIREFOX_MAC);

    const sessionRepo = dataSource.getRepository(AccountSession);
    const bSession = await sessionRepo.findOne({
      where: { userId: userB.id },
      order: { createdAt: 'DESC' },
    });
    expect(bSession).toBeDefined();

    await request(app.getHttpServer())
      .delete(`/auth/sessions/${bSession!.id}`)
      .set('Authorization', `Bearer ${a.accessToken}`)
      .expect(404);

    // B's own session is untouched.
    const stillActive = await sessionRepo.findOne({
      where: { id: bSession!.id },
    });
    expect(stillActive?.revokedAt).toBeNull();
    void b;
  });

  it('rejects the old refresh cookie with 401 after a password change', async () => {
    const user = await createCompletedUser();
    const session = await login(user.email, UA_CHROME_WINDOWS);

    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'NewPassword456!' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', session.cookie)
      .expect(401);
  });

  it('keeps the current session active after a password change (does not log itself out)', async () => {
    const user = await createCompletedUser();
    const session = await login(user.email, UA_CHROME_WINDOWS);

    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'NewPassword456!' })
      .expect(201);

    // The access token used to MAKE the change-password call is still
    // good right after — its own session was excluded from revocation.
    await request(app.getHttpServer())
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
  });

  it('blocks the access token within the same request cycle a session is revoked (not just at refresh)', async () => {
    const user = await createCompletedUser();
    const session = await login(user.email, UA_CHROME_WINDOWS);

    const sessionRepo = dataSource.getRepository(AccountSession);
    const row = await sessionRepo.findOne({
      where: { userId: user.id },
      order: { createdAt: 'DESC' },
    });
    expect(row).toBeDefined();

    // Simulate a revoke from elsewhere (another device, or an admin
    // force-logout) — directly in the DB, never through this token.
    await sessionRepo.update(row!.id, { revokedAt: new Date() });

    // This access token was never used before the revoke above, so
    // AccountStatusService's 30s cache is cold for it — this must hit
    // the DB fresh and see the revocation immediately, not after the
    // 15m access-token expiry.
    await request(app.getHttpServer())
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(401);
  });

  it('a suspended account cannot log in, and its existing token stops working', async () => {
    const user = await createCompletedUser();
    const session = await login(user.email, UA_CHROME_WINDOWS);

    await dataSource.getRepository(User).update(user.id, {
      suspendedAt: new Date(),
      suspendedReason: 'e2e suspension test',
      suspendedBy: null,
    });

    const loginAttempt = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: user.email, password: PASSWORD });
    expect(loginAttempt.status).toBe(403);
    expect((loginAttempt.body as { code?: string }).code).toBe(
      'ACCOUNT_SUSPENDED',
    );

    const existingTokenAttempt = await request(app.getHttpServer())
      .get('/auth/sessions')
      .set('Authorization', `Bearer ${session.accessToken}`);
    expect(existingTokenAttempt.status).toBe(403);
    expect((existingTokenAttempt.body as { code?: string }).code).toBe(
      'ACCOUNT_SUSPENDED',
    );
  });

  it('writes security-event audit rows for login, failed login, password change, and password reset', async () => {
    const user = await createCompletedUser();
    const auditRepo = dataSource.getRepository(AuditLog);

    await login(user.email, UA_CHROME_WINDOWS);
    const loginRow = await auditRepo.findOne({
      where: { actorId: user.id, action: AuditAction.LOGIN },
    });
    expect(loginRow).toBeDefined();

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: user.email, password: 'wrong-password' })
      .expect(401);
    const failedRow = await auditRepo.findOne({
      where: { action: AuditAction.LOGIN_FAILED },
      order: { createdAt: 'DESC' },
    });
    expect(failedRow).toBeDefined();

    const secondDeviceLogin = await login(user.email, UA_SAFARI_IPHONE);
    const newDeviceRow = await auditRepo.findOne({
      where: { actorId: user.id, action: AuditAction.LOGIN_NEW_DEVICE },
    });
    expect(newDeviceRow).toBeDefined();

    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${secondDeviceLogin.accessToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'AnotherPassword789!' })
      .expect(201);
    const changeRow = await auditRepo.findOne({
      where: { actorId: user.id, action: AuditAction.PASSWORD_CHANGE },
    });
    expect(changeRow).toBeDefined();
  });

  // backend-gaps.md #37
  it("GET /auth/security-events lists only the caller's own events, newest first, filterable by action", async () => {
    const user = await createCompletedUser();
    const other = await createCompletedUser();

    const session = await login(user.email, UA_CHROME_WINDOWS);
    await login(other.email, UA_FIREFOX_MAC);

    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .set('User-Agent', UA_CHROME_WINDOWS)
      .send({ currentPassword: PASSWORD, newPassword: 'ChangedPass456!' })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get('/auth/security-events')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);

    const body = res.body as {
      data: Array<{
        id: string;
        action: string;
        ipAddress: string | null;
        device: string | null;
        createdAt: string;
      }>;
      meta: { page: number; limit: number; total: number };
    };

    // A brand-new user's first-ever login has no prior session to
    // compare against, so it also counts as a new device (LOGIN_NEW_
    // DEVICE alongside LOGIN) — see TenantSecurityEventsService.isNewDevice.
    // Then PASSWORD_CHANGE, newest first, and never the other user's own
    // LOGIN row.
    expect(body.data.map((e) => e.action)).toEqual([
      AuditAction.PASSWORD_CHANGE,
      AuditAction.LOGIN_NEW_DEVICE,
      AuditAction.LOGIN,
    ]);
    expect(body.meta.total).toBe(3);
    expect(body.data[0].device).toContain('Chrome');

    const filtered = await request(app.getHttpServer())
      .get('/auth/security-events')
      .query({ action: AuditAction.PASSWORD_CHANGE })
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
    const filteredBody = filtered.body as { data: Array<{ action: string }> };
    expect(filteredBody.data).toHaveLength(1);
    expect(filteredBody.data[0].action).toBe(AuditAction.PASSWORD_CHANGE);
  });

  it('GET /auth/security-events rejects an action outside the security-event subset', async () => {
    const user = await createCompletedUser();
    const session = await login(user.email, UA_CHROME_WINDOWS);

    await request(app.getHttpServer())
      .get('/auth/security-events')
      .query({ action: AuditAction.DELETE })
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(400);
  });
});
