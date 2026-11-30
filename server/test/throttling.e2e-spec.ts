import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import adminJwtConfiguration from '../src/config/admin-jwt.config';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Every other e2e suite runs with NODE_ENV=test, which the global
 * ThrottlerModule config skips entirely (see app.module.ts) — otherwise a
 * suite that calls /auth/login a dozen times to test sessions would 429
 * itself. This is the one suite that proves the limiter is actually wired
 * up and enforcing something, by flipping THROTTLE_E2E_TEST=1 for the
 * duration of its own assertions only (skipIf is evaluated per-request,
 * so this doesn't leak into any other suite in the run).
 */
describe('Rate limiting (e2e, throttler enabled)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;

  const createdUserIds: string[] = [];
  const createdAdminIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    adminJwtConfig = moduleFixture.get(adminJwtConfiguration.KEY);
    process.env.THROTTLE_E2E_TEST = '1';
  });

  afterAll(async () => {
    delete process.env.THROTTLE_E2E_TEST;
    if (createdUserIds.length) {
      await dataSource
        .getRepository(User)
        .delete(createdUserIds)
        .catch(() => undefined);
    }
    if (createdAdminIds.length) {
      await dataSource
        .getRepository(PlatformAdmin)
        .delete(createdAdminIds)
        .catch(() => undefined);
    }
    await app.close();
    await truncateTestDataStandalone();
  });

  it('tenant /auth/login returns 429 after 5 requests in the window', async () => {
    const email = `throttle-tenant-${Date.now()}@example.com`;
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email,
        fullName: 'Throttle Test User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ identifier: email, password: 'wrong-password' });
      statuses.push(res.status);
    }

    // First 5 are real auth attempts (401, wrong password) — the 6th is
    // the limiter itself, before the handler even runs.
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it('admin /api/admin/v1/auth/login returns 429 after 5 requests in the window', async () => {
    const email = `throttle-admin-${Date.now()}@hisabkitab.local`;
    const roleRepo = dataSource.getRepository(AdminRole);
    let role = await roleRepo.findOne({
      where: { name: AdminRoleName.SUPER_ADMIN },
    });
    if (!role) {
      role = await roleRepo.save(
        roleRepo.create({ name: AdminRoleName.SUPER_ADMIN }),
      );
    }
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email,
        passwordHash: await bcrypt.hash('irrelevant-wrong-pw-used', 12),
        fullName: 'Throttle Test Admin',
        roleId: role.id,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    createdAdminIds.push(admin.id);

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/admin/v1/auth/login')
        .send({ email, password: 'wrong-password' });
      statuses.push(res.status);
    }

    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it('admin verify-mfa returns 429 after its own (stricter, 5-per-5min) limit', async () => {
    const email = `throttle-mfa-${Date.now()}@hisabkitab.local`;
    const roleRepo = dataSource.getRepository(AdminRole);
    let role = await roleRepo.findOne({
      where: { name: AdminRoleName.SUPER_ADMIN },
    });
    if (!role) {
      role = await roleRepo.save(
        roleRepo.create({ name: AdminRoleName.SUPER_ADMIN }),
      );
    }
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email,
        passwordHash: await bcrypt.hash('irrelevant-not-used-by-this-test', 12),
        fullName: 'Throttle MFA Test Admin',
        roleId: role.id,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    createdAdminIds.push(admin.id);

    // Minted directly rather than via the real /login endpoint — login()
    // has its own 5-req/60s bucket keyed by the same test-harness IP, and
    // the previous test in this file already spent that bucket within
    // the same window. This test only cares about verify-mfa's own
    // (separate, stricter) bucket, so there's no need to go through
    // login() again here.
    const preAuthToken = await jwtService.signAsync(
      {
        sub: admin.id,
        email: admin.email,
        roleId: admin.roleId,
        stage: 'pending',
      },
      {
        secret: adminJwtConfig.accessSecret,
        expiresIn: '5m',
        audience: adminJwtConfig.pendingAudience,
        issuer: adminJwtConfig.issuer,
        algorithm: 'HS256',
      },
    );

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/admin/v1/auth/verify-mfa')
        .set('Authorization', `Bearer ${preAuthToken}`)
        .send({ code: '000000' });
      statuses.push(res.status);
    }

    // Wrong code each time (no MFA secret set up yet) -> 400, until the
    // limiter itself kicks in on the 6th.
    expect(statuses.slice(0, 5).every((s) => s === 400)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});
