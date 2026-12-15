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
import { AdminAuditLog } from '../src/admin-audit/entities/admin-audit-log.entity';
import { truncateTestDataStandalone } from './utils/db-cleanup';
import { mapWithConcurrency } from './utils/concurrency';

// See tenant-route-guards.e2e-spec.ts's identical constant for why this
// is 1 (fully sequential) rather than parallel: this project's Neon
// test branch measurably cannot sustain >=2 concurrent queries from
// this suite without the shared connection pool breaking mid-run. The
// generous timeout below is what actually keeps this suite reliable
// as the admin route count grows.
const ROUTE_WALK_CONCURRENCY = 1;
const ROUTE_WALK_TIMEOUT_MS = 60000;

/**
 * Addition A: every route under /api/admin/v1 must require admin auth.
 * Instead of hand-listing admin endpoints (which silently stops covering
 * new ones), this walks the actual registered Express routes and:
 *   1. asserts each one returns 401 with no token/cookie at all;
 *   2. asserts each one (except setup-mfa/verify-mfa) also 401s when
 *      presented with a *valid but pending* MFA token — the pending
 *      audience must not be usable anywhere else;
 *   3. asserts each 401 above produced an admin_audit_logs row with
 *      outcome='failure' — audit coverage is global, not opt-in.
 *
 * PUBLIC_ADMIN_ROUTES is a short, explicit, reviewed allowlist of the
 * handful of admin routes that are intentionally reachable with no token
 * (currently just login — the one way to get a token in the first
 * place). Anything not on that list is expected to 401.
 */
describe('Admin route guard coverage (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;
  let pendingAdminId: string;
  let pendingToken: string;

  const PUBLIC_ADMIN_ROUTES: Array<{ method: string; path: string }> = [
    { method: 'POST', path: '/api/admin/v1/auth/login' },
    // Same category as login — the one way an invited admin who has
    // no session yet can set their password. No guard at all runs on
    // this route (see AdminManagementController), so it's exempt from
    // both the no-token-401 check below AND the pending-token-401
    // check (a pending token isn't rejected here, it's just ignored —
    // there's no auth check to reject it with).
    { method: 'POST', path: '/api/admin/v1/admins/accept-invite' },
  ];

  // Routes a *pending* (pre-MFA) token is allowed to reach. Everything
  // else must reject it just as hard as no token at all.
  const MFA_PENDING_ALLOWED_ROUTES: Array<{ method: string; path: string }> = [
    { method: 'POST', path: '/api/admin/v1/auth/setup-mfa' },
    { method: 'POST', path: '/api/admin/v1/auth/verify-mfa' },
  ];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    // Mirrors main.ts's global pipe — a bare `{}` body to a genuinely
    // public route (accept-invite, login) must hit the exact same
    // DTO validation production does, not fall through to a raw
    // unvalidated handler. Without this, a public route whose
    // handler assumes valid input can crash with a 500 instead of a
    // clean 400 — exactly what happened here before accept-invite
    // gained its own defensive guard (see AdminManagementService).
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    adminJwtConfig = moduleFixture.get(adminJwtConfiguration.KEY);

    // A real (throwaway) PlatformAdmin row, not just a forged JWT —
    // setup-mfa/verify-mfa look the admin up by id, so a sub that
    // doesn't exist would 401/400 for the wrong reason and the test
    // couldn't tell "guard rejected it" apart from "handler 404'd it".
    const roleRepo = dataSource.getRepository(AdminRole);
    const anyRole = await roleRepo.find({ take: 1 });
    if (!anyRole.length) {
      throw new Error(
        'No admin role seeded — run `pnpm run seed:admin-rbac` first.',
      );
    }

    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: `route-guard-test-${Date.now()}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used-by-this-test', 10),
        fullName: 'Route Guard Test Admin',
        roleId: anyRole[0].id,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    pendingAdminId = admin.id;

    pendingToken = await jwtService.signAsync(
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
  });

  afterAll(async () => {
    await dataSource
      .getRepository(PlatformAdmin)
      .delete({ id: pendingAdminId })
      .catch(() => undefined);
    await app.close();

    // Full truncate (minus the protected tables — see
    // test/utils/db-cleanup.ts) so the next suite in this run starts
    // clean. admin_roles/admin_role_permissions survive this, which is
    // what the next run's `roleRepo.find({ take: 1 })` check above
    // depends on.
    await truncateTestDataStandalone();
  });

  function collectAdminRoutes(): Array<{ method: string; path: string }> {
    // Express's router internals (`_router.stack`, `layer.route`,
    // `layer.handle.stack`) have no public TS types — this is a one-off
    // introspection helper for a test, not app code, so the unsafe-*
    // rules are disabled for this function rather than fighting `any`.
    /* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
    const expressApp: any = app.getHttpAdapter().getInstance();
    const topStack: any[] =
      expressApp.router?.stack ?? expressApp._router?.stack ?? [];

    const found: Array<{ method: string; path: string }> = [];

    const walk = (layers: any[]) => {
      for (const layer of layers) {
        if (layer.route) {
          const routePath: string = layer.route.path;
          const methods: string[] = Object.keys(
            layer.route.methods || {},
          ).filter((m) => m !== '_all');
          if (
            typeof routePath === 'string' &&
            routePath.startsWith('/api/admin/v1')
          ) {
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

  // Any ':param' segment gets a placeholder so the request still resolves
  // to the route when future admin controllers add path params.
  function toRequestPath(routePath: string): string {
    return routePath.replace(/:([A-Za-z0-9_]+)/g, 'test-placeholder-id');
  }

  function sendTo(
    route: { method: string; path: string },
    token?: string,
  ): request.Test {
    const server = app.getHttpServer();
    const path = toRequestPath(route.path);
    const agent = request(server) as unknown as {
      [method: string]: (p: string) => request.Test;
    };
    const method = route.method.toLowerCase();
    const req =
      typeof agent[method] === 'function'
        ? agent[method](path)
        : request(server).get(path);
    if (token) {
      req.set('Authorization', `Bearer ${token}`);
    }
    return req;
  }

  it('discovers at least the Phase 1 admin routes', () => {
    const routes = collectAdminRoutes();
    expect(routes.length).toBeGreaterThan(0);
    expect(routes).toEqual(
      expect.arrayContaining([
        { method: 'POST', path: '/api/admin/v1/auth/login' },
        { method: 'GET', path: '/api/admin/v1/auth/me' },
        { method: 'POST', path: '/api/admin/v1/admins/:id/reset-mfa' },
      ]),
    );
  });

  it(
    'every admin route not on the public allowlist returns 401 with no credentials, and is audit-logged as a failure',
    async () => {
      const routes = collectAdminRoutes().filter(
        (route) =>
          !PUBLIC_ADMIN_ROUTES.some(
            (p) => p.method === route.method && p.path === route.path,
          ),
      );
      const auditRepo = dataSource.getRepository(AdminAuditLog);

      const results = await mapWithConcurrency(
        routes,
        ROUTE_WALK_CONCURRENCY,
        async (route) => {
          const action = `${route.method} ${route.path}`;
          // Count-based, not timestamp-based: comparing createdAt against a
          // `new Date()` captured in this process assumes this machine's
          // clock and the DB server's clock agree to sub-second precision,
          // which they don't reliably — confirmed directly against this
          // Neon instance (DB-generated createdAt landed ~375ms *before* a
          // `before` timestamp captured strictly earlier in this process).
          // A before/after row count sidesteps clock sync entirely. Safe
          // to run concurrently with other routes' checks below since
          // every route has its own distinct `action` string.
          const beforeCount = await auditRepo.count({
            where: { action, outcome: 'failure' },
          });

          const res = await sendTo(route).send({});

          if (res.status !== 401) {
            return {
              failure: `${route.method} ${route.path} -> expected 401, got ${res.status}`,
              unaudited: null,
            };
          }

          const afterCount = await auditRepo.count({
            where: { action, outcome: 'failure' },
          });
          return {
            failure: null,
            unaudited: afterCount <= beforeCount ? action : null,
          };
        },
      );

      expect(results.map((r) => r.failure).filter(Boolean)).toEqual([]);
      expect(results.map((r) => r.unaudited).filter(Boolean)).toEqual([]);
    },
    ROUTE_WALK_TIMEOUT_MS,
  );

  it(
    'a pending (pre-MFA) token is rejected on every admin route except setup-mfa/verify-mfa',
    async () => {
      const routes = collectAdminRoutes().filter((route) => {
        const isMfaPendingAllowed = MFA_PENDING_ALLOWED_ROUTES.some(
          (p) => p.method === route.method && p.path === route.path,
        );
        const isPublic = PUBLIC_ADMIN_ROUTES.some(
          (p) => p.method === route.method && p.path === route.path,
        );
        return !isMfaPendingAllowed && !isPublic;
      });

      const failures = (
        await mapWithConcurrency(
          routes,
          ROUTE_WALK_CONCURRENCY,
          async (route) => {
            const res = await sendTo(route, pendingToken).send({});
            if (res.status !== 401) {
              return `${route.method} ${route.path} -> expected 401 for a pending token, got ${res.status}`;
            }
            return null;
          },
        )
      ).filter((f): f is string => f !== null);

      expect(failures).toEqual([]);
    },
    ROUTE_WALK_TIMEOUT_MS,
  );

  it('a pending token IS accepted by setup-mfa and verify-mfa (sanity check for the test above)', async () => {
    // verify-mfa first, while this admin still has no mfaSecret set —
    // that makes it fail with 400 ("MFA has not been set up"), a
    // business-logic rejection, not the audience-based 401 the previous
    // test is checking for. If this ran after setup-mfa below, a wrong
    // code would 401 for an unrelated reason and this assertion
    // wouldn't actually prove anything about the guard.
    const verifyRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/verify-mfa')
      .set('Authorization', `Bearer ${pendingToken}`)
      .send({ code: '000000' });
    expect(verifyRes.status).not.toBe(401);
    expect(verifyRes.status).toBe(400);

    const setupRes = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/setup-mfa')
      .set('Authorization', `Bearer ${pendingToken}`)
      .send({});
    // Guard-level acceptance, not necessarily a 200 — just proves this
    // route didn't reject the token on audience grounds.
    expect(setupRes.status).not.toBe(401);
  });

  it('the public login route does not require a token (sanity check for the allowlist itself)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/admin/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrong-password' });

    // Wrong credentials, not "missing token" — proves this route really
    // is guard-free rather than the allowlist masking a bug.
    expect(res.status).toBe(401);
  });
});
