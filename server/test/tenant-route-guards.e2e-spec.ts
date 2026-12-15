import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import jwtConfiguration from '../src/config/jwt.config';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import {
  Business,
  BusinessStatus,
} from '../src/businesses/entities/business.entity';
import { Family, FamilyStatus } from '../src/families/entities/family.entity';
import { Staff, StaffStatus } from '../src/staff/entities/staff.entity';
import { FamilyMember } from '../src/family-members/entities/family-member.entity';
import {
  SavingsGoal,
  SavingsGoalStatus,
} from '../src/savings-goal/entities/savings-goal.entity';
import { truncateTestDataStandalone } from './utils/db-cleanup';
import { mapWithConcurrency } from './utils/concurrency';

// Deliberately 1 (fully sequential), not higher: measured directly
// against this project's Neon test branch, any concurrency >= 2 here
// reliably breaks the shared TypeORM connection pool mid-run
// ("TypeORMError: Driver not Connected" cascading into every
// subsequent query, surfaced to supertest as ECONNRESET) — this
// pooled endpoint doesn't tolerate even two requests in flight at
// once from this test process. mapWithConcurrency is still used (with
// this limit) rather than a bare for-loop so bumping it back up is a
// one-line change if a future test DB branch handles concurrency
// better.
const ROUTE_WALK_CONCURRENCY = 1;
// Generous relative to the default 20s: route count grows over time,
// and this suite — unlike most — intentionally hits every registered
// workspace route, not a fixed handful.
const ROUTE_WALK_TIMEOUT_MS = 60000;

/**
 * Phase 2.5 item 3: every tenant route nested under :businessId, :familyId,
 * :staffId, or :goalId must reject an authenticated user who doesn't own
 * that workspace (403/404), and reject everyone (owner included) when the
 * workspace is suspended (403). Same route-walking approach as
 * admin-route-guards.e2e-spec.ts, so a controller added later without its
 * guard fails this test instead of silently shipping unprotected.
 *
 * Deliberately does NOT try to craft a valid "other tenant's real
 * sub-resource" for every route type (invoices, products, etc.) — the
 * access-control guards reject based solely on the workspace param
 * (businessId/familyId) before the handler ever looks up anything else,
 * so an arbitrary placeholder for any other :param in the path is enough
 * to exercise the guard. staffId/goalId routes resolve through a parent
 * lookup first, so those two get a real row to resolve correctly.
 */
describe('Tenant workspace route guard coverage (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;

  const createdUserIds: string[] = [];
  const createdBusinessIds: string[] = [];
  const createdFamilyIds: string[] = [];

  let ownerAToken: string;
  let businessA: Business;
  let familyA: Family;
  let businessB: Business;
  let familyB: Family;
  let staffOfB: Staff;
  let goalOfFamilyB: SavingsGoal;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    jwtConfig = moduleFixture.get(jwtConfiguration.KEY);

    async function createUser(): Promise<{ id: string; token: string }> {
      const userRepo = dataSource.getRepository(User);
      const user = await userRepo.save(
        userRepo.create({
          email: `route-guard-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
          fullName: 'Route Guard Test User',
          passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
          isVerified: true,
          isActive: true,
          registrationStatus: RegistrationStatus.COMPLETED,
        }),
      );
      createdUserIds.push(user.id);
      const token = await jwtService.signAsync(
        { sub: user.id, iss: 'hisabkitab-api', aud: 'hisabkitab-client' },
        {
          secret: jwtConfig.accessSecret,
          expiresIn: jwtConfig.accessExpiresIn,
          algorithm: 'HS256',
        },
      );
      return { id: user.id, token };
    }

    const ownerA = await createUser();
    const ownerB = await createUser();
    ownerAToken = ownerA.token;

    const businessRepo = dataSource.getRepository(Business);
    businessA = await businessRepo.save(
      businessRepo.create({ accountId: ownerA.id, name: 'Business A' }),
    );
    businessB = await businessRepo.save(
      businessRepo.create({ accountId: ownerB.id, name: 'Business B' }),
    );
    createdBusinessIds.push(businessA.id, businessB.id);

    const familyRepo = dataSource.getRepository(Family);
    familyA = await familyRepo.save(
      familyRepo.create({ accountId: ownerA.id, name: 'Family A' }),
    );
    familyB = await familyRepo.save(
      familyRepo.create({ accountId: ownerB.id, name: 'Family B' }),
    );
    createdFamilyIds.push(familyA.id, familyB.id);

    const staffRepo = dataSource.getRepository(Staff);
    staffOfB = await staffRepo.save(
      staffRepo.create({
        businessId: businessB.id,
        name: 'Staff of B',
        status: StaffStatus.ACTIVE,
      }),
    );

    const memberRepo = dataSource.getRepository(FamilyMember);
    const memberOfB = await memberRepo.save(
      memberRepo.create({
        family_id: familyB.id,
        account_id: ownerB.id,
        name: 'Member of B',
      }),
    );

    const goalRepo = dataSource.getRepository(SavingsGoal);
    goalOfFamilyB = await goalRepo.save(
      goalRepo.create({
        familyId: familyB.id,
        name: 'Goal of family B',
        targetAmount: 1000,
        ownerId: memberOfB.id,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );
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

  interface Route {
    method: string;
    path: string;
  }

  function collectTenantWorkspaceRoutes(): Route[] {
    /* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
    const expressApp: any = app.getHttpAdapter().getInstance();
    const topStack: any[] =
      expressApp.router?.stack ?? expressApp._router?.stack ?? [];

    const found: Route[] = [];

    const walk = (layers: any[]) => {
      for (const layer of layers) {
        if (layer.route) {
          const routePath: string = layer.route.path;
          const methods: string[] = Object.keys(
            layer.route.methods || {},
          ).filter((m) => m !== '_all');
          const isWorkspaceScoped =
            typeof routePath === 'string' &&
            !routePath.startsWith('/api/admin/v1') &&
            (routePath.includes(':businessId') ||
              routePath.includes(':familyId') ||
              routePath.includes(':staffId') ||
              routePath.includes(':goalId'));
          if (isWorkspaceScoped) {
            for (const method of methods) {
              found.push({ method: method.toUpperCase(), path: routePath });
            }
          }
        } else if (layer.handle?.stack) {
          walk(layer.handle.stack);
        }
      }
    };

    walk(topStack);
    /* eslint-enable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
    return found;
  }

  // :businessId/:familyId/:staffId/:goalId get the real "someone else's
  // workspace" id; any other :param (e.g. :id) gets a syntactically-valid
  // but nonexistent UUID — the guard rejects before the handler would
  // ever look that one up.
  function toOtherTenantPath(routePath: string): string {
    return routePath
      .replace(/:businessId/g, businessB.id)
      .replace(/:familyId/g, familyB.id)
      .replace(/:staffId/g, staffOfB.id)
      .replace(/:goalId/g, goalOfFamilyB.id)
      .replace(/:[A-Za-z0-9_]+/g, '00000000-0000-4000-8000-000000000000');
  }

  function toOwnTenantPath(
    routePath: string,
    ids: { businessId?: string; familyId?: string },
  ): string {
    return routePath
      .replace(/:businessId/g, ids.businessId ?? businessA.id)
      .replace(/:familyId/g, ids.familyId ?? familyA.id)
      .replace(/:[A-Za-z0-9_]+/g, '00000000-0000-4000-8000-000000000000');
  }

  function sendTo(method: string, path: string, token: string): request.Test {
    const server = app.getHttpServer();
    const agent = request(server) as unknown as {
      [m: string]: (p: string) => request.Test;
    };
    const m = method.toLowerCase();
    const req =
      typeof agent[m] === 'function'
        ? agent[m](path)
        : request(server).get(path);
    return req.set('Authorization', `Bearer ${token}`);
  }

  it('discovers at least the known workspace-scoped routes', () => {
    const routes = collectTenantWorkspaceRoutes();
    expect(routes.length).toBeGreaterThan(10);
    expect(routes).toEqual(
      expect.arrayContaining([
        { method: 'GET', path: '/businesses/:businessId/products' },
        { method: 'GET', path: '/families/:familyId/members' },
        { method: 'GET', path: '/families/:familyId/budgets' },
        { method: 'GET', path: '/goals/:goalId/contributions' },
      ]),
    );
  });

  it(
    "every workspace-scoped route 403/404s a caller who doesn't own that workspace",
    async () => {
      const routes = collectTenantWorkspaceRoutes();

      const failures = (
        await mapWithConcurrency(
          routes,
          ROUTE_WALK_CONCURRENCY,
          async (route) => {
            const path = toOtherTenantPath(route.path);
            const res = await sendTo(route.method, path, ownerAToken).send({});

            if (![403, 404].includes(res.status)) {
              return `${route.method} ${route.path} -> expected 403/404 for a non-owner, got ${res.status}`;
            }
            return null;
          },
        )
      ).filter((f): f is string => f !== null);

      expect(failures).toEqual([]);
    },
    ROUTE_WALK_TIMEOUT_MS,
  );

  it(
    'a suspended business blocks every :businessId route, even for its owner',
    async () => {
      const businessRepo = dataSource.getRepository(Business);
      await businessRepo.update(businessA.id, {
        status: BusinessStatus.SUSPENDED,
        suspendedAt: new Date(),
        suspendedReason: 'e2e suspension test — internal note, must not leak',
      });

      try {
        const routes = collectTenantWorkspaceRoutes().filter((r) =>
          r.path.includes(':businessId'),
        );

        const failures = (
          await mapWithConcurrency(
            routes,
            ROUTE_WALK_CONCURRENCY,
            async (route) => {
              const path = toOwnTenantPath(route.path, {
                businessId: businessA.id,
              });
              const res = await sendTo(route.method, path, ownerAToken).send(
                {},
              );
              const routeFailures: string[] = [];

              if (res.status !== 403) {
                routeFailures.push(
                  `${route.method} ${route.path} -> expected 403 for a suspended business, got ${res.status}`,
                );
                return routeFailures;
              }
              const body = res.body as { code?: string; message?: string };
              if (body.code !== 'WORKSPACE_SUSPENDED') {
                routeFailures.push(
                  `${route.method} ${route.path} -> missing WORKSPACE_SUSPENDED code`,
                );
              }
              if (body.message?.includes('internal note')) {
                routeFailures.push(
                  `${route.method} ${route.path} -> leaked the admin's internal suspension reason`,
                );
              }
              return routeFailures;
            },
          )
        ).flat();

        expect(failures).toEqual([]);
      } finally {
        await businessRepo.update(businessA.id, {
          status: BusinessStatus.ACTIVE,
          suspendedAt: null,
          suspendedReason: null,
        });
      }
    },
    ROUTE_WALK_TIMEOUT_MS,
  );

  it(
    'a suspended family blocks every :familyId route, even for its owner',
    async () => {
      const familyRepo = dataSource.getRepository(Family);
      await familyRepo.update(familyA.id, {
        status: FamilyStatus.SUSPENDED,
        suspendedAt: new Date(),
        suspendedReason: 'e2e suspension test — internal note, must not leak',
      });

      try {
        const routes = collectTenantWorkspaceRoutes().filter((r) =>
          r.path.includes(':familyId'),
        );

        const failures = (
          await mapWithConcurrency(
            routes,
            ROUTE_WALK_CONCURRENCY,
            async (route) => {
              const path = toOwnTenantPath(route.path, {
                familyId: familyA.id,
              });
              const res = await sendTo(route.method, path, ownerAToken).send(
                {},
              );
              const routeFailures: string[] = [];

              if (res.status !== 403) {
                routeFailures.push(
                  `${route.method} ${route.path} -> expected 403 for a suspended family, got ${res.status}`,
                );
                return routeFailures;
              }
              const body = res.body as { code?: string; message?: string };
              if (body.code !== 'WORKSPACE_SUSPENDED') {
                routeFailures.push(
                  `${route.method} ${route.path} -> missing WORKSPACE_SUSPENDED code`,
                );
              }
              if (body.message?.includes('internal note')) {
                routeFailures.push(
                  `${route.method} ${route.path} -> leaked the admin's internal suspension reason`,
                );
              }
              return routeFailures;
            },
          )
        ).flat();

        expect(failures).toEqual([]);
      } finally {
        await familyRepo.update(familyA.id, {
          status: FamilyStatus.ACTIVE,
          suspendedAt: null,
          suspendedReason: null,
        });
      }
    },
    ROUTE_WALK_TIMEOUT_MS,
  );
});
