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
  Business,
  BusinessStatus,
} from '../src/businesses/entities/business.entity';
import { Family, FamilyStatus } from '../src/families/entities/family.entity';
import { Staff, StaffStatus } from '../src/staff/entities/staff.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import {
  AuditLog,
  AuditAction,
} from '../src/audit-logs/entities/audit-log.entity';
import {
  SYSTEM_ACTOR_ID,
  SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
} from '../src/common/constants/system-actor.const';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * backend-gaps.md #38: tenant self-service "delete my account" — same
 * soft-delete mechanics as AdminAccountsService.softDelete (see
 * src/common/utils/suspend-owned-workspaces.util.ts, shared by both),
 * just triggered by the account holder via password + typed email
 * confirmation instead of an admin action.
 */
describe('Tenant self-delete account (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  const PASSWORD = 'Test1234!';
  const createdUserIds: string[] = [];
  const createdBusinessIds: string[] = [];
  const createdFamilyIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);
  });

  afterAll(async () => {
    if (createdBusinessIds.length) {
      await dataSource
        .getRepository(Business)
        .delete(createdBusinessIds)
        .catch(() => undefined);
    }
    if (createdFamilyIds.length) {
      await dataSource
        .getRepository(Family)
        .delete(createdFamilyIds)
        .catch(() => undefined);
    }
    if (createdUserIds.length) {
      await dataSource
        .getRepository(User)
        .delete(createdUserIds)
        .catch(() => undefined);
    }
    await app.close();
    await truncateTestDataStandalone();
  });

  async function createUserAndLogin(
    emailPrefix: string,
  ): Promise<{ user: User; accessToken: string }> {
    const userRepo = dataSource.getRepository(User);
    const email = `${emailPrefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    const user = await userRepo.save(
      userRepo.create({
        email,
        fullName: 'Self Delete Test User',
        passwordHash: await bcrypt.hash(PASSWORD, 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: email, password: PASSWORD })
      .expect(201);

    return {
      user,
      accessToken: (loginRes.body as { accessToken: string }).accessToken,
    };
  }

  it('rejects the wrong password with 401 and makes no changes', async () => {
    const { user, accessToken } = await createUserAndLogin('self-delete-badpw');

    await request(app.getHttpServer())
      .post('/auth/delete-account')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: user.email, password: 'WrongPassword!' })
      .expect(401);

    const reread = await dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: user.id } });
    expect(reread.deletedAt).toBeNull();
  });

  it("rejects a confirmation email that doesn't match the caller's own, with 400", async () => {
    const { user, accessToken } = await createUserAndLogin(
      'self-delete-bademail',
    );

    await request(app.getHttpServer())
      .post('/auth/delete-account')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: 'someone-else@example.com', password: PASSWORD })
      .expect(400);

    const reread = await dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: user.id } });
    expect(reread.deletedAt).toBeNull();
  });

  it('soft-deletes on correct password + email, revokes all sessions, suspends owned workspaces, notifies members, and writes an audit row', async () => {
    const { user, accessToken } = await createUserAndLogin('self-delete-ok');

    // A second session for the same account — must also be revoked.
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: user.email, password: PASSWORD })
      .expect(201);

    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: user.id,
        name: 'Self-Delete Owned Business',
      }),
    );
    createdBusinessIds.push(business.id);
    const staffOwnAccount = await createUserAndLogin('self-delete-staff');
    await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: business.id,
        accountId: staffOwnAccount.user.id,
        name: 'Notified Staff',
        status: StaffStatus.ACTIVE,
      }),
    );

    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: user.id,
        name: 'Self-Delete Owned Family',
      }),
    );
    createdFamilyIds.push(family.id);

    const res = await request(app.getHttpServer())
      .post('/auth/delete-account')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: user.email, password: PASSWORD })
      .expect(201);
    expect((res.body as { message: string }).message).toContain('deleted');

    const reread = await dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: user.id } });
    expect(reread.deletedAt).not.toBeNull();
    expect(reread.deletedBy).toBe(user.id);

    // Every session — including the second login above — is revoked.
    const sessions = await dataSource
      .getRepository(AccountSession)
      .find({ where: { userId: user.id } });
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);

    const businessAfter = await dataSource
      .getRepository(Business)
      .findOneOrFail({ where: { id: business.id } });
    expect(businessAfter.status).toBe(BusinessStatus.SUSPENDED);
    expect(businessAfter.suspendedBy).toBe(SYSTEM_ACTOR_ID);
    expect(businessAfter.suspendedReason).toBe(
      SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
    );

    const familyAfter = await dataSource
      .getRepository(Family)
      .findOneOrFail({ where: { id: family.id } });
    expect(familyAfter.status).toBe(FamilyStatus.SUSPENDED);

    const staffNotification = await dataSource
      .getRepository(Notification)
      .findOne({
        where: {
          recipientId: staffOwnAccount.user.id,
          eventType: 'WORKSPACE_SUSPENDED_ACCOUNT_DELETED',
        },
      });
    expect(staffNotification).toBeDefined();

    const auditRow = await dataSource.getRepository(AuditLog).findOne({
      where: { actorId: user.id, action: AuditAction.ACCOUNT_DELETED },
    });
    expect(auditRow).toBeDefined();

    // The now-deleted account can't log in again — a fresh login always
    // checks the DB directly (unlike a request on an existing token,
    // which can briefly ride AccountStatusService's 30s positive-result
    // cache — see the next test).
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: user.email, password: PASSWORD })
      .expect(401);
  });

  it('rejects a repeat delete-account call on the same token with 400, not a second deletion', async () => {
    const { user, accessToken } = await createUserAndLogin('self-delete-twice');

    await request(app.getHttpServer())
      .post('/auth/delete-account')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: user.email, password: PASSWORD })
      .expect(201);

    // The session this token belongs to is revoked at the DB level by
    // now, but AccountStatusGuard's ~30s positive-result cache means
    // this same token can still reach the handler within that window —
    // it must be rejected as "already deleted", not re-run the whole
    // deletion a second time.
    await request(app.getHttpServer())
      .post('/auth/delete-account')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: user.email, password: PASSWORD })
      .expect(400);
  });
});
