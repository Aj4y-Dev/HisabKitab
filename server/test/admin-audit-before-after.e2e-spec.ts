import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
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
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { AdminAuditLog } from '../src/admin-audit/entities/admin-audit-log.entity';
import { AdminAccountStatusFilter } from '../src/admin-accounts/dto/admin-account-query.dto';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Gap: admin_audit_logs.before was always null in practice — no
 * mutation handler ever set it (see admin-backend-gaps.md). Fixed by
 * having AdminAccountsService's mutations set `req.auditBefore`/
 * `req.auditAfter` (read by AdminAuditInterceptor) to a redacted
 * before/after snapshot, instead of only ever logging the raw response
 * body as "after" and nothing as "before".
 */
describe('Admin audit log before/after capture (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;

  let superAdminRoleId: string;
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

    const roleRepo = dataSource.getRepository(AdminRole);
    let role = await roleRepo.findOne({
      where: { name: AdminRoleName.SUPER_ADMIN },
    });
    if (!role) {
      role = await roleRepo.save(
        roleRepo.create({ name: AdminRoleName.SUPER_ADMIN }),
      );
    }
    superAdminRoleId = role.id;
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

  async function createSuperAdminToken(): Promise<string> {
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: `audit-before-after-${Date.now()}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: 'Audit Before/After Test Admin',
        roleId: superAdminRoleId,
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

  it('suspend account: audit row has before.status=active and after.status=suspended', async () => {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `audit-before-after-user-${Date.now()}@example.com`,
        fullName: 'Audit Before/After Test User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);

    const adminToken = await createSuperAdminToken();
    await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${user.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Suspended for audit before/after e2e coverage' })
      .expect(201);

    const auditRow = await dataSource
      .getRepository(AdminAuditLog)
      .createQueryBuilder('log')
      .where('log.target_id = :id', { id: user.id })
      .andWhere("log.action ILIKE '%suspend%'")
      .orderBy('log.created_at', 'DESC')
      .getOne();

    expect(auditRow).not.toBeNull();
    expect(auditRow!.before).not.toBeNull();
    expect(auditRow!.after).not.toBeNull();
    expect(auditRow!.before!.status).toBe(AdminAccountStatusFilter.ACTIVE);
    expect(auditRow!.after!.status).toBe(AdminAccountStatusFilter.SUSPENDED);
  });
});
