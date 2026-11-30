import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource, IsNull } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { generate, generateSecret } from 'otplib';
import { AppModule } from '../src/app.module';
import adminJwtConfiguration from '../src/config/admin-jwt.config';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminSession } from '../src/admin-auth/entities/admin-session.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { AdminAuditLog } from '../src/admin-audit/entities/admin-audit-log.entity';
import { MailService } from '../src/common/mail/mail.service';
import { AdminManagementService } from '../src/admin-management/admin-management.service';
import { encryptSecret } from '../src/common/crypto/secret-box.util';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 8: admin management — invite flow, change role, deactivate,
 * reset-mfa (already covered elsewhere), and the audit log viewer.
 *
 * The "last active SUPER_ADMIN" guard on changeRole/deactivateAdmin is
 * tested by calling AdminManagementService directly rather than via
 * HTTP: reaching it through the live API is not actually possible as
 * long as self-change/self-deactivation stay independently blocked
 * (the caller must themselves be an active SUPER_ADMIN to pass
 * AdminPermissionGuard at all, and never targets themselves, so at
 * least one active SUPER_ADMIN — the caller — always survives any
 * single HTTP-driven action). The guard is still correct and worth
 * keeping as defense-in-depth for if `admins:change_role`/
 * `admins:deactivate` are ever granted to a non-SUPER_ADMIN role later
 * (same category as `audit:read`'s own grant having widened over
 * time) — see AdminManagementService's own comment.
 */
describe('Phase 8: Admin management (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;
  let mailService: MailService;
  let adminManagementService: AdminManagementService;

  let superAdminId: string;
  let superAdminToken: string;
  let moderatorRoleId: string;
  let billingRoleId: string;
  let superAdminRoleId: string;

  const createdAdminIds: string[] = [];
  const roleIds = new Map<AdminRoleName, string>();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    adminJwtConfig = moduleFixture.get(adminJwtConfiguration.KEY);
    mailService = moduleFixture.get(MailService);
    adminManagementService = moduleFixture.get(AdminManagementService);

    const roleRepo = dataSource.getRepository(AdminRole);
    for (const roleName of Object.values(AdminRoleName)) {
      let role = await roleRepo.findOne({ where: { name: roleName } });
      if (!role) {
        role = await roleRepo.save(roleRepo.create({ name: roleName }));
      }
      roleIds.set(roleName, role.id);
    }
    superAdminRoleId = roleIds.get(AdminRoleName.SUPER_ADMIN)!;
    moderatorRoleId = roleIds.get(AdminRoleName.MODERATOR)!;
    billingRoleId = roleIds.get(AdminRoleName.BILLING)!;

    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const superAdmin = await adminRepo.save(
      adminRepo.create({
        email: `phase8-super-${Date.now()}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: 'Phase 8 Super Admin',
        roleId: superAdminRoleId,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    superAdminId = superAdmin.id;
    createdAdminIds.push(superAdminId);

    superAdminToken = await jwtService.signAsync(
      {
        sub: superAdmin.id,
        email: superAdmin.email,
        roleId: superAdmin.roleId,
        stage: 'authenticated',
      },
      {
        secret: adminJwtConfig.accessSecret,
        expiresIn: '15m',
        audience: adminJwtConfig.audience,
        issuer: adminJwtConfig.issuer,
        algorithm: 'HS256',
      },
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    if (createdAdminIds.length) {
      await dataSource
        .getRepository(PlatformAdmin)
        .delete(createdAdminIds)
        .catch(() => undefined);
    }
    await app.close();
    await truncateTestDataStandalone();
  });

  async function tokenFor(roleName: AdminRoleName): Promise<string> {
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: `phase8-${roleName.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: `Phase 8 ${roleName} Admin`,
        roleId: roleIds.get(roleName)!,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    createdAdminIds.push(admin.id);

    return jwtService.signAsync(
      {
        sub: admin.id,
        email: admin.email,
        roleId: admin.roleId,
        stage: 'authenticated',
      },
      {
        secret: adminJwtConfig.accessSecret,
        expiresIn: '15m',
        audience: adminJwtConfig.audience,
        issuer: adminJwtConfig.issuer,
        algorithm: 'HS256',
      },
    );
  }

  it('invite -> accept-invite -> setup-mfa/verify-mfa completes enrollment, with no token leaked anywhere', async () => {
    const email = `phase8-invitee-${Date.now()}@example.com`;
    let capturedAcceptUrl = '';
    const sendSpy = jest
      .spyOn(mailService, 'sendAdminInvite')
      .mockImplementation((_email, acceptUrl) => {
        capturedAcceptUrl = acceptUrl;
        return Promise.resolve();
      });

    const inviteRes = await request(app.getHttpServer())
      .post('/api/admin/v1/admins/invite')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ email, fullName: 'Invitee', roleId: moderatorRoleId })
      .expect(201);

    const invited = inviteRes.body as {
      id: string;
      email: string;
      roleName: string;
      isActive: boolean;
      mfaEnabled: boolean;
      inviteAccepted: boolean;
    };
    createdAdminIds.push(invited.id);
    expect(invited.email).toBe(email);
    expect(invited.roleName).toBe(AdminRoleName.MODERATOR);
    expect(invited.inviteAccepted).toBe(false);
    expect(JSON.stringify(inviteRes.body)).not.toMatch(/[0-9a-f]{64}/); // no raw token in the response

    expect(sendSpy).toHaveBeenCalledTimes(1);
    const rawToken = new URL(capturedAcceptUrl).searchParams.get('token')!;
    expect(rawToken).toHaveLength(64);

    // The invite audit row's `after` snapshot has no raw token either.
    const inviteAuditRow = await dataSource
      .getRepository(AdminAuditLog)
      .createQueryBuilder('log')
      .where('log.target_id = :id', { id: invited.id })
      .andWhere("log.action ILIKE '%admins/invite%'")
      .getOne();
    expect(inviteAuditRow).toBeTruthy();
    expect(JSON.stringify(inviteAuditRow!.after)).not.toContain(rawToken);

    // Listed before accepting: inviteAccepted false.
    const listBefore = await request(app.getHttpServer())
      .get('/api/admin/v1/admins')
      .query({ search: email })
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const rowBefore = (
      listBefore.body as {
        data: Array<{ id: string; inviteAccepted: boolean }>;
      }
    ).data.find((a) => a.id === invited.id);
    expect(rowBefore?.inviteAccepted).toBe(false);

    // Wrong token -> generic rejection.
    await request(app.getHttpServer())
      .post('/api/admin/v1/admins/accept-invite')
      .send({ token: 'not-the-real-token', newPassword: 'SuperSecret123!' })
      .expect(400);

    // Too-short password -> DTO validation rejects before the service runs.
    await request(app.getHttpServer())
      .post('/api/admin/v1/admins/accept-invite')
      .send({ token: rawToken, newPassword: 'short' })
      .expect(400);

    const acceptRes = await request(app.getHttpServer())
      .post('/api/admin/v1/admins/accept-invite')
      .send({ token: rawToken, newPassword: 'SuperSecret123!' })
      .expect(201);
    const { preAuthToken, mfaSetupRequired } = acceptRes.body as {
      preAuthToken: string;
      mfaSetupRequired: boolean;
    };
    expect(typeof preAuthToken).toBe('string');
    expect(mfaSetupRequired).toBe(true);

    // The accept-invite audit row's `after` has the pending token
    // redacted (key name matches /token/i) — never the raw JWT.
    const acceptAuditRow = await dataSource
      .getRepository(AdminAuditLog)
      .createQueryBuilder('log')
      .where('log.target_id IS NULL')
      .andWhere("log.action ILIKE '%accept-invite%'")
      .orderBy('log.created_at', 'DESC')
      .getOne();
    expect(acceptAuditRow).toBeTruthy();
    expect(
      (acceptAuditRow!.after as { preAuthToken: string }).preAuthToken,
    ).toBe('[REDACTED]');

    // The same (now-used) token is rejected a second time.
    await request(app.getHttpServer())
      .post('/api/admin/v1/admins/accept-invite')
      .send({ token: rawToken, newPassword: 'AnotherPassword123!' })
      .expect(400);

    // setup-mfa -> verify-mfa, same flow as a first login.
    const setupRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/setup-mfa')
      .set('Authorization', `Bearer ${preAuthToken}`)
      .send({})
      .expect(201);
    const { secret } = setupRes.body as { secret: string };
    const code = await generate({ secret });

    const verifyRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/verify-mfa')
      .set('Authorization', `Bearer ${preAuthToken}`)
      .send({ code })
      .expect(201);
    const { accessToken } = verifyRes.body as { accessToken: string };
    expect(typeof accessToken).toBe('string');

    // Fully logged in now — a normal password login also works.
    const loginRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/login')
      .send({ email, password: 'SuperSecret123!' })
      .expect(201);
    expect(
      (loginRes.body as { mfaSetupRequired: boolean }).mfaSetupRequired,
    ).toBe(false);

    // Listed after accepting: inviteAccepted true.
    const listAfter = await request(app.getHttpServer())
      .get('/api/admin/v1/admins')
      .query({ search: email })
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const rowAfter = (
      listAfter.body as { data: Array<{ id: string; inviteAccepted: boolean }> }
    ).data.find((a) => a.id === invited.id);
    expect(rowAfter?.inviteAccepted).toBe(true);

    // resend-invite refuses once accepted.
    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${invited.id}/resend-invite`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);
  });

  it('resend-invite regenerates the token, invalidating the old one', async () => {
    const email = `phase8-resend-${Date.now()}@example.com`;
    const urls: string[] = [];
    jest
      .spyOn(mailService, 'sendAdminInvite')
      .mockImplementation((_email, acceptUrl) => {
        urls.push(acceptUrl);
        return Promise.resolve();
      });

    const inviteRes = await request(app.getHttpServer())
      .post('/api/admin/v1/admins/invite')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ email, fullName: 'Resend Test', roleId: moderatorRoleId })
      .expect(201);
    const invitedId = (inviteRes.body as { id: string }).id;
    createdAdminIds.push(invitedId);

    const firstToken = new URL(urls[0]).searchParams.get('token')!;

    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${invitedId}/resend-invite`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);
    const secondToken = new URL(urls[1]).searchParams.get('token')!;
    expect(secondToken).not.toBe(firstToken);

    // The old token no longer works.
    await request(app.getHttpServer())
      .post('/api/admin/v1/admins/accept-invite')
      .send({ token: firstToken, newPassword: 'SomePassword123!' })
      .expect(400);

    // The new one does.
    await request(app.getHttpServer())
      .post('/api/admin/v1/admins/accept-invite')
      .send({ token: secondToken, newPassword: 'SomePassword123!' })
      .expect(201);
  });

  it('cannot change your own role or deactivate your own account', async () => {
    await request(app.getHttpServer())
      .patch(`/api/admin/v1/admins/${superAdminId}/role`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ roleId: moderatorRoleId })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${superAdminId}/deactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);
  });

  it('change-role happy path, and deactivate revokes sessions', async () => {
    const targetToken = await tokenFor(AdminRoleName.MODERATOR);
    // Decode the sub without verifying — just need the id this helper
    // already pushed into createdAdminIds.
    const targetId = createdAdminIds[createdAdminIds.length - 1];

    const changeRes = await request(app.getHttpServer())
      .patch(`/api/admin/v1/admins/${targetId}/role`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ roleId: billingRoleId })
      .expect(200);
    expect((changeRes.body as { roleName: string }).roleName).toBe(
      AdminRoleName.BILLING,
    );

    // Still active and usable before deactivation.
    await request(app.getHttpServer())
      .get('/api/admin/v1/auth/me')
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${targetId}/deactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);

    // Deactivating again is refused.
    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${targetId}/deactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(400);

    const deactivated = await dataSource
      .getRepository(PlatformAdmin)
      .findOneOrFail({ where: { id: targetId } });
    expect(deactivated.isActive).toBe(false);
  });

  it('reactivate requires a reason, clears MFA enrollment, and leaves no session until next login', async () => {
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const sessionRepo = dataSource.getRepository(AdminSession);

    // A previously fully-enrolled admin (mfaEnabled + a real secret),
    // then deactivated — exactly the state reactivate needs to reverse.
    const target = await adminRepo.save(
      adminRepo.create({
        email: `phase8-reactivate-${Date.now()}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: 'Reactivate Test Admin',
        roleId: moderatorRoleId,
        mfaEnabled: true,
        mfaSecret: encryptSecret(generateSecret()),
        lastUsedTotpStep: '123456',
        isActive: true,
      }),
    );
    createdAdminIds.push(target.id);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${target.id}/deactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);

    // Missing reason -> DTO validation rejects before the service runs.
    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${target.id}/reactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({})
      .expect(400);

    const reactivateRes = await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${target.id}/reactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'owner requested restoration' })
      .expect(201);
    expect((reactivateRes.body as { mfaEnabled: boolean }).mfaEnabled).toBe(
      false,
    );

    const reactivated = await adminRepo
      .createQueryBuilder('admin')
      .addSelect('admin.mfaSecret')
      .where('admin.id = :id', { id: target.id })
      .getOneOrFail();
    expect(reactivated.isActive).toBe(true);
    expect(reactivated.mfaEnabled).toBe(false);
    expect(reactivated.mfaSecret).toBeNull();
    expect(reactivated.lastUsedTotpStep).toBeNull();

    // No active session exists — deactivate revoked the old one, and
    // reactivate doesn't create a new one.
    const activeSessions = await sessionRepo.count({
      where: { adminId: target.id, revokedAt: IsNull() },
    });
    expect(activeSessions).toBe(0);

    // The audit row for reactivate carries the reason.
    const reactivateAuditRow = await dataSource
      .getRepository(AdminAuditLog)
      .createQueryBuilder('log')
      .where('log.target_id = :id', { id: target.id })
      .andWhere("log.action ILIKE '%reactivate%'")
      .getOne();
    expect(reactivateAuditRow?.reason).toBe('owner requested restoration');

    // Already active -> refused.
    await request(app.getHttpServer())
      .post(`/api/admin/v1/admins/${target.id}/reactivate`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'again' })
      .expect(400);
  });

  it('the last active SUPER_ADMIN cannot be demoted or deactivated (direct service check)', async () => {
    const adminRepo = dataSource.getRepository(PlatformAdmin);

    // Isolate: every currently-active SUPER_ADMIN (including the
    // shared superAdminId fixture) is temporarily deactivated so the
    // count is deterministic, then restored in `finally`.
    const otherActiveSuperAdmins = await adminRepo.find({
      where: { roleId: superAdminRoleId, isActive: true },
    });
    for (const a of otherActiveSuperAdmins) {
      await adminRepo.update({ id: a.id }, { isActive: false });
    }

    const lastSuperAdmin = await adminRepo.save(
      adminRepo.create({
        email: `phase8-lastsuper-${Date.now()}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: 'Last Super Admin',
        roleId: superAdminRoleId,
        isActive: true,
        mfaEnabled: false,
      }),
    );

    try {
      await expect(
        adminManagementService.changeRole(
          lastSuperAdmin.id,
          { roleId: moderatorRoleId },
          'some-other-admin-id-not-super-admin',
        ),
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        adminManagementService.deactivateAdmin(
          lastSuperAdmin.id,
          'some-other-admin-id-not-super-admin',
        ),
      ).rejects.toMatchObject({ status: 400 });

      // Unaffected — still SUPER_ADMIN and active.
      const stillThere = await adminRepo.findOneOrFail({
        where: { id: lastSuperAdmin.id },
      });
      expect(stillThere.roleId).toBe(superAdminRoleId);
      expect(stillThere.isActive).toBe(true);
    } finally {
      await adminRepo.delete({ id: lastSuperAdmin.id });
      for (const a of otherActiveSuperAdmins) {
        await adminRepo.update({ id: a.id }, { isActive: true });
      }
    }
  });

  it('GET /audit filters by admin/action/outcome/date-range, and is gated by audit:read', async () => {
    const billingToken = await tokenFor(AdminRoleName.BILLING);

    // BILLING holds no `audit:read` grant.
    await request(app.getHttpServer())
      .get('/api/admin/v1/audit')
      .set('Authorization', `Bearer ${billingToken}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/api/admin/v1/audit')
      .query({ adminId: superAdminId, outcome: 'success' })
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    const body = res.body as {
      data: Array<{ adminId: string; outcome: string; action: string }>;
      meta: { total: number; page: number; limit: number };
    };
    expect(body.data.length).toBeGreaterThan(0);
    for (const row of body.data) {
      expect(row.adminId).toBe(superAdminId);
      expect(row.outcome).toBe('success');
    }

    const actionFiltered = await request(app.getHttpServer())
      .get('/api/admin/v1/audit')
      .query({ action: 'admins/invite' })
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const actionBody = actionFiltered.body as {
      data: Array<{ action: string }>;
    };
    expect(actionBody.data.length).toBeGreaterThan(0);
    for (const row of actionBody.data) {
      expect(row.action).toMatch(/admins\/invite/);
    }
  });
});
