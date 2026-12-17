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
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { AdminAuditLog } from '../src/admin-audit/entities/admin-audit-log.entity';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanType } from '../src/subscription/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Covers the generic @AdminAuditTarget({ entity, idParam }) mechanism
 * (AdminAuditInterceptor auto-loads + redacts the target entity before
 * and after a mutation, with no per-service snapshot code) on two
 * routes that get it purely from the decorator — neither
 * AdminPlansService.update nor AdminManagementService.changeRole sets
 * req.auditBefore/auditAfter themselves.
 */
describe('Admin audit automatic before/after via @AdminAuditTarget (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;

  const roleIds = new Map<AdminRoleName, string>();
  const createdAdminIds: string[] = [];
  const createdPlanIds: string[] = [];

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
    for (const roleName of Object.values(AdminRoleName)) {
      let role = await roleRepo.findOne({ where: { name: roleName } });
      if (!role) {
        role = await roleRepo.save(roleRepo.create({ name: roleName }));
      }
      roleIds.set(roleName, role.id);
    }
  });

  afterAll(async () => {
    if (createdPlanIds.length) {
      await dataSource
        .getRepository(Plan)
        .delete(createdPlanIds)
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

  async function createAdminToken(roleName: AdminRoleName): Promise<string> {
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: `audit-target-${roleName.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: `Audit Target Test ${roleName} Admin`,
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

  async function latestAuditRowFor(
    targetId: string,
    actionSubstring: string,
  ): Promise<AdminAuditLog | null> {
    return dataSource
      .getRepository(AdminAuditLog)
      .createQueryBuilder('log')
      .where('log.target_id = :id', { id: targetId })
      .andWhere('log.action ILIKE :action', {
        action: `%${actionSubstring}%`,
      })
      .orderBy('log.created_at', 'DESC')
      .getOne();
  }

  it('plan price change: audit row has before/after priceMonthly, loaded automatically from @AdminAuditTarget({ entity: Plan })', async () => {
    const superToken = await createAdminToken(AdminRoleName.SUPER_ADMIN);

    const planRepo = dataSource.getRepository(Plan);
    const plan = await planRepo.save(
      planRepo.create({
        type: PlanType.ENTERPRISE,
        name: 'Audit Target Test Plan',
        priceMonthly: 5000,
        priceYearly: 50000,
      }),
    );
    createdPlanIds.push(plan.id);

    await request(app.getHttpServer())
      .patch(`/api/admin/v1/plans/${plan.id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ priceMonthly: 7500 })
      .expect(200);

    const auditRow = await latestAuditRowFor(plan.id, 'plans');
    expect(auditRow).not.toBeNull();
    expect(auditRow!.before).not.toBeNull();
    expect(auditRow!.after).not.toBeNull();
    expect(Number(auditRow!.before!.priceMonthly)).toBe(5000);
    expect(Number(auditRow!.after!.priceMonthly)).toBe(7500);
  });

  it('admin role change: audit row has before/after roleId, loaded automatically from @AdminAuditTarget({ entity: PlatformAdmin })', async () => {
    const superToken = await createAdminToken(AdminRoleName.SUPER_ADMIN);

    const targetAdminRepo = dataSource.getRepository(PlatformAdmin);
    const targetAdmin = await targetAdminRepo.save(
      targetAdminRepo.create({
        email: `audit-target-role-change-${Date.now()}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: 'Audit Target Role-Change Test Admin',
        roleId: roleIds.get(AdminRoleName.SUPPORT)!,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    createdAdminIds.push(targetAdmin.id);

    const billingRoleId = roleIds.get(AdminRoleName.BILLING)!;
    await request(app.getHttpServer())
      .patch(`/api/admin/v1/admins/${targetAdmin.id}/role`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ roleId: billingRoleId })
      .expect(200);

    const auditRow = await latestAuditRowFor(targetAdmin.id, '/role');
    expect(auditRow).not.toBeNull();
    expect(auditRow!.before).not.toBeNull();
    expect(auditRow!.after).not.toBeNull();
    expect(auditRow!.before!.roleId).toBe(roleIds.get(AdminRoleName.SUPPORT));
    expect(auditRow!.after!.roleId).toBe(billingRoleId);
  });
});
