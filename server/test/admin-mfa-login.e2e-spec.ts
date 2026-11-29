import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { generate } from 'otplib';
import { AppModule } from '../src/app.module';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 2.5 item 11: the full admin TOTP login flow against a real,
 * known secret — login -> setup-mfa -> verify-mfa -> protected route ->
 * replay rejection. Everything through the real HTTP layer, no service
 * methods called directly, so this exercises the actual guard/strategy
 * wiring, not just the business logic in isolation.
 */
describe('Admin TOTP login (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  const PASSWORD = 'correct-horse-battery-staple-12';
  let adminId: string;
  let adminEmail: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    dataSource = moduleFixture.get(DataSource);

    const roleRepo = dataSource.getRepository(AdminRole);
    let role = await roleRepo.findOne({
      where: { name: AdminRoleName.SUPER_ADMIN },
    });
    if (!role) {
      role = await roleRepo.save(
        roleRepo.create({ name: AdminRoleName.SUPER_ADMIN }),
      );
    }

    adminEmail = `totp-e2e-${Date.now()}@hisabkitab.local`;
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: adminEmail,
        passwordHash: await bcrypt.hash(PASSWORD, 12),
        fullName: 'TOTP E2E Admin',
        roleId: role.id,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    adminId = admin.id;
  });

  afterAll(async () => {
    await dataSource
      .getRepository(PlatformAdmin)
      .delete({ id: adminId })
      .catch(() => undefined);
    await app.close();
    await truncateTestDataStandalone();
  });

  it('completes login -> setup-mfa -> verify-mfa -> protected route, and rejects a replayed code', async () => {
    // 1. Password step.
    const loginRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/login')
      .send({ email: adminEmail, password: PASSWORD })
      .expect(201);

    const { preAuthToken } = loginRes.body as { preAuthToken: string };
    expect(typeof preAuthToken).toBe('string');

    // 2. First-time MFA enrollment.
    const setupRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/setup-mfa')
      .set('Authorization', `Bearer ${preAuthToken}`)
      .send({})
      .expect(201);

    const { secret } = setupRes.body as { secret: string; otpauthUrl: string };
    expect(typeof secret).toBe('string');

    // 3. Compute a REAL TOTP code from the secret the server just
    // issued — no mocking of otplib, this is the actual algorithm.
    const code = await generate({ secret });

    const verifyRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/verify-mfa')
      .set('Authorization', `Bearer ${preAuthToken}`)
      .send({ code })
      .expect(201);

    const { accessToken } = verifyRes.body as { accessToken: string };
    expect(typeof accessToken).toBe('string');

    // 4. The resulting access token actually works on a protected route.
    const meRes = await request(app.getHttpServer())
      .get('/api/admin/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect((meRes.body as { email: string }).email).toBe(adminEmail);

    // 5. Replay: a fresh login cycle presenting the SAME already-used
    // code must be rejected, even though it's otherwise still within
    // otplib's own validity window (no delay between steps 3 and this).
    const secondLoginRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/login')
      .send({ email: adminEmail, password: PASSWORD })
      .expect(201);
    const secondPreAuthToken = (secondLoginRes.body as { preAuthToken: string })
      .preAuthToken;

    await request(app.getHttpServer())
      .post('/api/admin/v1/auth/verify-mfa')
      .set('Authorization', `Bearer ${secondPreAuthToken}`)
      .send({ code })
      .expect(401);
  });
});
