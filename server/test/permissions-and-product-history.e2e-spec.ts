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
import { Business } from '../src/businesses/entities/business.entity';
import { Staff, StaffStatus } from '../src/staff/entities/staff.entity';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanEntitlement } from '../src/plans/entities/plan-entitlement.entity';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import { ResourceType } from '../src/plans/enums';
import {
  AuditLog,
  AuditAction,
  WorkspaceType,
} from '../src/audit-logs/entities/audit-log.entity';
import jwtConfiguration from '../src/config/jwt.config';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Covers backend-gaps.md #3 (PermissionGuard enforcement + GET
 * /permissions/catalog + GET /me/permissions) and #16 (product delete
 * history check). #17 (/subscription/me features) is a one-line sanity
 * check tacked on since it shares the same owner/business fixture.
 */
describe('Permission enforcement, product delete history, and subscription features (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;
  let enterprisePlan: Plan;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    jwtConfig = moduleFixture.get(jwtConfiguration.KEY);

    const planRepo = dataSource.getRepository(Plan);
    const entitlementRepo = dataSource.getRepository(PlanEntitlement);
    enterprisePlan =
      (await planRepo.findOne({ where: { type: PlanType.ENTERPRISE } })) ??
      (await planRepo.save(
        planRepo.create({
          type: PlanType.ENTERPRISE,
          name: PlanType.ENTERPRISE,
          priceMonthly: 0,
          priceYearly: 0,
        }),
      ));
    for (const resource of Object.values(ResourceType)) {
      const exists = await entitlementRepo.findOne({
        where: { planId: enterprisePlan.id, resource },
      });
      if (!exists) {
        await entitlementRepo.save(
          entitlementRepo.create({
            planId: enterprisePlan.id,
            resource,
            limit: null,
          }),
        );
      }
    }
  });

  afterAll(async () => {
    await app.close();
    await truncateTestDataStandalone();
  });

  async function mintAccessToken(userId: string): Promise<string> {
    return jwtService.signAsync(
      { sub: userId, iss: 'hisabkitab-api', aud: 'hisabkitab-client' },
      {
        secret: jwtConfig.accessSecret,
        expiresIn: jwtConfig.accessExpiresIn,
        algorithm: 'HS256',
      },
    );
  }

  async function createUser(label: string): Promise<User> {
    return dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email: `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: label,
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
  }

  /** Owner (with an unlimited ENTERPRISE subscription) + their business, and an ACTIVE staff member with no permission grants yet. */
  async function createOwnerBusinessAndStaff(): Promise<{
    ownerToken: string;
    businessId: string;
    staffId: string;
    staffToken: string;
  }> {
    const owner = await createUser('Owner');
    await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: owner.id,
        planId: enterprisePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }),
    );
    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Permissions E2E Business',
      }),
    );

    const staffUser = await createUser('StaffMember');
    const staff = await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: business.id,
        accountId: staffUser.id,
        name: 'Staff Member',
        role: 'STAFF',
        status: StaffStatus.ACTIVE,
      }),
    );

    return {
      ownerToken: await mintAccessToken(owner.id),
      businessId: business.id,
      staffId: staff.id,
      staffToken: await mintAccessToken(staffUser.id),
    };
  }

  it('GET /permissions/catalog is public and lists the products resource', async () => {
    const res = await request(app.getHttpServer())
      .get('/permissions/catalog')
      .expect(200);
    const body = res.body as {
      resources: { key: string; actions: { key: string }[] }[];
    };
    const products = body.resources.find((r) => r.key === 'products');
    expect(products).toBeDefined();
    expect(products!.actions.map((a) => a.key)).toEqual(
      expect.arrayContaining(['view', 'create', 'edit', 'delete']),
    );
  });

  it('a staff member with no granted permissions is denied products:view and products:create (403)', async () => {
    const { businessId, staffToken } = await createOwnerBusinessAndStaff();

    await request(app.getHttpServer())
      .get(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Should be denied' })
      .expect(403);
  });

  it('the OWNER is never blocked by PermissionGuard, regardless of Permission rows', async () => {
    const { businessId, ownerToken } = await createOwnerBusinessAndStaff();

    await request(app.getHttpServer())
      .get(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Owner can always create' })
      .expect(201);
  });

  it('once the OWNER grants products:view, the staff member can list products but still cannot create one', async () => {
    const { businessId, staffId, ownerToken, staffToken } =
      await createOwnerBusinessAndStaff();

    await request(app.getHttpServer())
      .post(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ staffId, resource: 'products', action: 'view', granted: true })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Still denied' })
      .expect(403);
  });

  it('a staff member cannot manage Permission rows at all, even their own (prevents self-escalation)', async () => {
    const { staffId, staffToken } = await createOwnerBusinessAndStaff();

    await request(app.getHttpServer())
      .post(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ staffId, resource: 'products', action: 'delete', granted: true })
      .expect(403);

    await request(app.getHttpServer())
      .get(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });

  // backend-gaps.md #25
  it('PUT /staff/:staffId/permissions replaces the whole grant set; the staff member can act immediately, and a re-read from the DB matches', async () => {
    const { businessId, staffId, ownerToken, staffToken } =
      await createOwnerBusinessAndStaff();

    await request(app.getHttpServer())
      .put(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        permissions: [
          { resource: 'products', action: 'view', granted: true },
          { resource: 'products', action: 'create', granted: true },
        ],
      })
      .expect(200);

    // Takes effect immediately — no cache to invalidate, every
    // PermissionGuard check already re-reads the DB on every request.
    await request(app.getHttpServer())
      .get(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Granted via PUT' })
      .expect(201);

    const rows = await dataSource.getRepository(Staff).findOneOrFail({
      where: { id: staffId },
      relations: { permissions: true },
    });
    const granted = rows.permissions
      .filter((p) => p.granted)
      .map((p) => `${p.resource}:${p.action}`)
      .sort();
    expect(granted).toEqual(['products:create', 'products:view']);

    // Revoking (PUT again without products:create) takes effect right
    // away too — confirmed by both the HTTP response and a fresh DB read.
    await request(app.getHttpServer())
      .put(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        permissions: [{ resource: 'products', action: 'view', granted: true }],
      })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Should be denied now' })
      .expect(403);

    const reread = await dataSource.getRepository(Staff).findOneOrFail({
      where: { id: staffId },
      relations: { permissions: true },
    });
    const rereadGranted = reread.permissions
      .filter((p) => p.granted)
      .map((p) => `${p.resource}:${p.action}`);
    expect(rereadGranted).toEqual(['products:view']);
  });

  it('PUT /staff/:staffId/permissions rejects an unknown resource:action pair with 400, and changes nothing', async () => {
    const { staffId, ownerToken } = await createOwnerBusinessAndStaff();

    await request(app.getHttpServer())
      .put(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        permissions: [
          { resource: 'products', action: 'teleport', granted: true },
        ],
      })
      .expect(400);

    const rows = await dataSource.getRepository(Staff).findOneOrFail({
      where: { id: staffId },
      relations: { permissions: true },
    });
    expect(rows.permissions).toEqual([]);
  });

  it('PUT /staff/:staffId/permissions is still OWNER-only — a staff member with staff:edit cannot use it to escalate their own access', async () => {
    const { staffId, ownerToken, staffToken } =
      await createOwnerBusinessAndStaff();

    // Grant the broadest plausible delegation first — even "staff:edit"
    // must not open this specific route, since editing permissions IS
    // the escalation path (see PermissionController's own guard comment).
    await request(app.getHttpServer())
      .put(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        permissions: [{ resource: 'staff', action: 'edit', granted: true }],
      })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        permissions: [{ resource: 'staff', action: 'delete', granted: true }],
      })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/staff/${staffId}/permissions/reset-to-role-defaults`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });

  it("POST /staff/:staffId/permissions/reset-to-role-defaults applies the preset for the staff member's role, with an audit entry recording the before/after diff", async () => {
    const { businessId, staffId, ownerToken, staffToken } =
      await createOwnerBusinessAndStaff();
    await dataSource
      .getRepository(Staff)
      .update({ id: staffId }, { role: 'Cashier' });

    const res = await request(app.getHttpServer())
      .post(`/staff/${staffId}/permissions/reset-to-role-defaults`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    const granted = (
      res.body as Array<{ resource: string; action: string; granted: boolean }>
    )
      .filter((p) => p.granted)
      .map((p) => `${p.resource}:${p.action}`)
      .sort();
    // Cashier preset: invoices view+create, products/categories/stock/
    // khata view, customers view+create — never staff or purchases.
    expect(granted).toEqual(
      [
        'customers:create',
        'customers:view',
        'invoices:create',
        'invoices:view',
        'khata:view',
        'products:view',
        'categories:view',
        'stock:view',
      ].sort(),
    );

    await request(app.getHttpServer())
      .get(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/businesses/${businessId}/staff`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    const auditRow = await dataSource.getRepository(AuditLog).findOne({
      where: {
        workspaceType: WorkspaceType.BUSINESS,
        workspaceId: businessId,
        entityType: 'Staff',
        entityId: staffId,
        action: AuditAction.PERMISSION_CHANGE,
      },
      order: { createdAt: 'DESC' },
    });
    expect(auditRow).toBeDefined();
    expect((auditRow!.after as { granted: string[] }).granted).toEqual(
      expect.arrayContaining(['invoices:view', 'invoices:create']),
    );
  });

  it('POST /staff/:staffId/permissions/reset-to-role-defaults 400s when the role has no known preset', async () => {
    const { staffId, ownerToken } = await createOwnerBusinessAndStaff();
    // The fixture's staff member has role 'STAFF', not a known preset name.
    await request(app.getHttpServer())
      .post(`/staff/${staffId}/permissions/reset-to-role-defaults`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(400);
  });

  it('GET /me/permissions returns the full catalog for the OWNER and only granted rows for staff', async () => {
    const { businessId, staffId, ownerToken, staffToken } =
      await createOwnerBusinessAndStaff();

    const ownerPerms = (
      await request(app.getHttpServer())
        .get('/me/permissions')
        .query({ businessId })
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
    ).body as Record<string, string[]>;
    expect(ownerPerms.products).toEqual(
      expect.arrayContaining(['view', 'create', 'edit', 'delete']),
    );
    expect(ownerPerms.reports).toEqual(['view']);

    await request(app.getHttpServer())
      .post(`/staff/${staffId}/permissions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ staffId, resource: 'products', action: 'view', granted: true })
      .expect(201);

    const staffPerms = (
      await request(app.getHttpServer())
        .get('/me/permissions')
        .query({ businessId })
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200)
    ).body as Record<string, string[]>;
    expect(staffPerms).toEqual({ products: ['view'] });
  });

  it('product delete: 409 once it has invoice history, 204 for a history-free product', async () => {
    const { businessId, ownerToken } = await createOwnerBusinessAndStaff();

    const productWithHistory = (
      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/products`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Has history', sellingPrice: 10, currentStock: 5 })
        .expect(201)
    ).body as { id: string };

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        paymentMethod: 'CASH',
        items: [{ productId: productWithHistory.id, quantity: 1 }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/businesses/${businessId}/products/${productWithHistory.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(409);

    const freshProduct = (
      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/products`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'No history yet' })
        .expect(201)
    ).body as { id: string };

    await request(app.getHttpServer())
      .delete(`/businesses/${businessId}/products/${freshProduct.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(204);
  });

  it('GET /subscription/me includes a features map with the known FeatureKeys', async () => {
    const { ownerToken } = await createOwnerBusinessAndStaff();

    const res = await request(app.getHttpServer())
      .get('/subscription/me')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const body = res.body as {
      features: Record<string, boolean>;
    };
    expect(body.features).toEqual(
      expect.objectContaining({
        family_module_enabled: expect.any(Boolean),
        reports_enabled: expect.any(Boolean),
        export_enabled: expect.any(Boolean),
      }),
    );
  });
});
