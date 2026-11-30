import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import adminJwtConfiguration from '../src/config/admin-jwt.config';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { MailService } from '../src/common/mail/mail.service';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminAuditLog } from '../src/admin-audit/entities/admin-audit-log.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Two of the three "payment fixes and Phase 5 approved" fixes that
 * aren't payments-specific: admin send-password-reset must never leak
 * the real reset token (fix #2), and registering with an email that
 * belongs to a soft-deleted account must return a distinct, actionable
 * 409 (fix #3). Fix #1 (no network call while holding a DB lock) has
 * its own test in test/phase4-payments.e2e-spec.ts.
 */
describe('Admin + auth fixes (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;
  let mailService: MailService;

  let supportAdminRoleId: string;
  const createdUserIds: string[] = [];
  const createdAdminIds: string[] = [];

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

    const roleRepo = dataSource.getRepository(AdminRole);
    let role = await roleRepo.findOne({
      where: { name: AdminRoleName.SUPPORT },
    });
    if (!role) {
      role = await roleRepo.save(
        roleRepo.create({ name: AdminRoleName.SUPPORT }),
      );
    }
    supportAdminRoleId = role.id;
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
    if (createdUserIds.length) {
      await dataSource
        .getRepository(User)
        .delete(createdUserIds)
        .catch(() => undefined);
    }
    await app.close();
    await truncateTestDataStandalone();
  });

  async function createSupportAdminToken(): Promise<string> {
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: `fixes-support-${Date.now()}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: 'Fixes Test Support Admin',
        roleId: supportAdminRoleId,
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

  it('fix #2: admin send-password-reset never exposes the real token in the response or the audit log', async () => {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `fixes-user-${Date.now()}@example.com`,
        fullName: 'Fixes Test User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);

    let capturedResetUrl = '';
    jest
      .spyOn(mailService, 'sendForgetPassUrl')
      .mockImplementation((_email: string, url: string) => {
        capturedResetUrl = url;
        return Promise.resolve();
      });

    const adminToken = await createSupportAdminToken();
    const res = await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${user.id}/send-password-reset`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    expect(capturedResetUrl).toContain('token=');
    const realToken = new URL(capturedResetUrl).searchParams.get('token')!;
    expect(realToken.length).toBeGreaterThan(10);

    // Never in the HTTP response...
    const responseText = JSON.stringify(res.body);
    expect(responseText).not.toContain(realToken);
    expect(responseText.toLowerCase()).not.toContain('token');

    // ...and never in the admin_audit_logs row this action wrote,
    // either as the raw token or as an unredacted field named like one
    // (redactSensitive would replace a field literally named "token",
    // but the real guarantee is the raw value never appears at all).
    const auditRow = await dataSource
      .getRepository(AdminAuditLog)
      .createQueryBuilder('log')
      .where('log.target_id = :id', { id: user.id })
      .andWhere("log.action ILIKE '%send-password-reset%'")
      .orderBy('log.created_at', 'DESC')
      .getOne();

    expect(auditRow).not.toBeNull();
    const auditText = JSON.stringify(auditRow);
    expect(auditText).not.toContain(realToken);
  });

  it('fix #3: registering with an email that belongs to a soft-deleted account returns 409 ACCOUNT_DELETED_CONTACT_SUPPORT', async () => {
    const userRepo = dataSource.getRepository(User);
    const email = `fixes-deleted-${Date.now()}@example.com`;
    const user = await userRepo.save(
      userRepo.create({
        email,
        phone: `98${Date.now().toString().slice(-8)}`,
        fullName: 'Soon Deleted',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
        deletedAt: new Date(),
        deletedReason: 'test fixture',
      }),
    );
    createdUserIds.push(user.id);

    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        phone: `97${Date.now().toString().slice(-8)}`,
        email,
        fullName: 'New Registrant',
      });

    expect(res.status).toBe(409);
    expect((res.body as { code: string }).code).toBe(
      'ACCOUNT_DELETED_CONTACT_SUPPORT',
    );
  });
});
