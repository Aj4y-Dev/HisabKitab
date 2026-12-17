import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import {
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
} from '@nestjs/core';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { IS_ADMIN_ROUTE_KEY } from '../src/auth/decorators/admin-route.decorator';
import { ADMIN_NO_AUDIT_KEY } from '../src/admin-audit/decorators/admin-no-audit.decorator';
import { ADMIN_AUDIT_TARGET_KEY } from '../src/admin-audit/decorators/admin-audit-target.decorator';
import { ADMIN_AUDIT_NO_TARGET_KEY } from '../src/admin-audit/decorators/admin-audit-no-target.decorator';

/**
 * Extension of the route-walking idea in admin-route-guards.e2e-spec.ts,
 * but for metadata rather than auth behavior: every non-GET admin route
 * must declare WHERE its audit before/after should come from
 * (@AdminAuditTarget) or WHY it has none (@AdminAuditNoTarget) — this is
 * what stops "before is always null" from regressing silently the way
 * it did originally (a brand new mutation handler just... not setting
 * it, with nothing forcing anyone to notice).
 *
 * Discovers routes via Nest's own DiscoveryService/MetadataScanner
 * (real controller classes + handler functions), not Express's route
 * table — unlike collecting method+path strings, this needs the actual
 * function reference @SetMetadata decorated, which only Nest's
 * reflection APIs expose.
 */
describe('Admin audit target/no-target coverage (e2e)', () => {
  let app: INestApplication<App>;
  let discoveryService: DiscoveryService;
  const metadataScanner = new MetadataScanner();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    discoveryService = moduleFixture.get(DiscoveryService);
  });

  afterAll(async () => {
    await app.close();
  });

  interface RouteCheck {
    label: string;
    hasTarget: boolean;
    hasNoTargetReason: boolean;
    noAudit: boolean;
  }

  function collectAdminMutationRoutes(): RouteCheck[] {
    const results: RouteCheck[] = [];

    for (const wrapper of discoveryService.getControllers()) {
      const metatype = wrapper.metatype;
      const instance: unknown = wrapper.instance;
      if (!metatype || !instance) {
        continue;
      }

      const isAdminController = Reflect.getMetadata(
        IS_ADMIN_ROUTE_KEY,
        metatype,
      ) as boolean | undefined;
      if (!isAdminController) {
        continue;
      }

      const prototype = Object.getPrototypeOf(instance) as object;
      const methodNames = metadataScanner.getAllMethodNames(prototype);

      for (const methodName of methodNames) {
        const handler = (instance as Record<string, unknown>)[methodName] as (
          ...args: unknown[]
        ) => unknown;

        const httpMethod = Reflect.getMetadata(METHOD_METADATA, handler) as
          RequestMethod | undefined;
        // Not a route handler at all (a plain helper method on the
        // class) if this is unset.
        if (httpMethod === undefined) {
          continue;
        }
        if (
          httpMethod === RequestMethod.GET ||
          httpMethod === RequestMethod.HEAD
        ) {
          continue;
        }

        // getAllAndOverride's own merge rule: method-level metadata
        // wins over class-level — replicated by hand here since this
        // test uses raw Reflect, not an injected Reflector instance.
        const noAudit = Boolean(
          (Reflect.getMetadata(ADMIN_NO_AUDIT_KEY, handler) as
            boolean | undefined) ??
          (Reflect.getMetadata(ADMIN_NO_AUDIT_KEY, metatype) as
            boolean | undefined),
        );

        const target: unknown =
          Reflect.getMetadata(ADMIN_AUDIT_TARGET_KEY, handler) ??
          Reflect.getMetadata(ADMIN_AUDIT_TARGET_KEY, metatype);
        const noTargetReason = (Reflect.getMetadata(
          ADMIN_AUDIT_NO_TARGET_KEY,
          handler,
        ) ?? Reflect.getMetadata(ADMIN_AUDIT_NO_TARGET_KEY, metatype)) as
          string | undefined;

        results.push({
          label: `${RequestMethod[httpMethod]} ${metatype.name}.${methodName}`,
          hasTarget: target !== undefined,
          hasNoTargetReason:
            typeof noTargetReason === 'string' && noTargetReason.length > 0,
          noAudit,
        });
      }
    }

    return results;
  }

  it('discovers at least one non-GET admin route per feature controller (sanity check)', () => {
    const routes = collectAdminMutationRoutes();
    expect(routes.length).toBeGreaterThan(20);
  });

  it('every non-GET admin route not opted out via @AdminNoAudit() carries @AdminAuditTarget() or a reasoned @AdminAuditNoTarget()', () => {
    const violations = collectAdminMutationRoutes()
      .filter((route) => !route.noAudit)
      .filter((route) => !route.hasTarget && !route.hasNoTargetReason)
      .map((route) => route.label);

    expect(violations).toEqual([]);
  });
});
