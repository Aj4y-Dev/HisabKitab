// Must run before any other import touches Date/pg — forces this
// process's system timezone to UTC. node-postgres formats an outgoing
// JS Date parameter bound to a `timestamp without time zone` column
// using the PROCESS's local timezone (confirmed empirically: on this
// sandbox, Asia/Kathmandu, UTC+5:45 — the exact root cause of the
// earlier 5h45m timestamp bug for any naive column whose value was set
// from application code rather than a DB DEFAULT). Every remaining
// timestamp column is now timestamptz (immune to this regardless), but
// this closes the loop for display/logging and defends against a
// future naive column being added by mistake.
process.env.TZ = 'UTC';

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AdminAccountsModule } from './admin-accounts/admin-accounts.module';
import { AdminAuditModule } from './admin-audit/admin-audit.module';
import { AdminAuthModule } from './admin-auth/admin-auth.module';
import { AdminDashboardModule } from './admin-dashboard/admin-dashboard.module';
import { AdminManagementModule } from './admin-management/admin-management.module';
import { AdminPaymentsModule } from './admin-payments/admin-payments.module';
import { AdminPlansModule } from './admin-plans/admin-plans.module';
import { AdminSubscriptionsModule } from './admin-subscriptions/admin-subscriptions.module';
import { AdminSystemModule } from './admin-system/admin-system.module';
import { AdminWorkspacesModule } from './admin-workspaces/admin-workspaces.module';

const SWAGGER_PATH = 'api/docs';
// A separate document restricted (via SwaggerModule's `include`) to only
// the admin-* feature modules — previously the admin API was just a
// Swagger *tag* ("Admin Auth", "Admin Accounts", etc.) inside the one
// shared /api/docs-json document, with no way to hand a platform-admin
// client the admin surface on its own (see admin-backend-gaps.md).
const ADMIN_SWAGGER_PATH = 'api/admin/docs';
const ADMIN_MODULES = [
  AdminAccountsModule,
  AdminAuditModule,
  AdminAuthModule,
  AdminDashboardModule,
  AdminManagementModule,
  AdminPaymentsModule,
  AdminPlansModule,
  AdminSubscriptionsModule,
  AdminSystemModule,
  AdminWorkspacesModule,
];

/**
 * Basic-auth gate in front of the Swagger routes only — used when Swagger
 * is explicitly enabled in production (SWAGGER_ENABLED=true). Requires
 * SWAGGER_USER/SWAGGER_PASSWORD; refuses to enable Swagger in production
 * without them rather than silently serving the API schema unprotected.
 */
function swaggerBasicAuth(username: string, password: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const reject = () => {
      res.setHeader('WWW-Authenticate', 'Basic realm="Swagger"');
      res.status(401).send('Authentication required');
    };

    if (!header?.startsWith('Basic ')) {
      return reject();
    }

    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const separatorIndex = decoded.indexOf(':');
    const user = decoded.slice(0, separatorIndex);
    const pass = decoded.slice(separatorIndex + 1);

    if (user !== username || pass !== password) {
      return reject();
    }

    next();
  };
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.getHttpAdapter().getInstance().set('trust proxy', 1); // trust first hop (your reverse proxy) — without this, x-forwarded-for is ignored and req.ip is wrong in production

  app.use(cookieParser());

  // The actual ValidationPipe registration now lives in AppModule as an
  // APP_PIPE provider, so it's active for every bootstrap path (this one
  // AND every e2e spec's TestingModule, which never runs this function).

  // Tenant and admin frontends are two separately-configurable origins
  // (ADMIN_FRONTEND_URL defaults to FRONTEND_URL — they're the same Next
  // app today, see admin-backend-gaps.md, but production may split them
  // onto different subdomains/deployments later) — previously this was
  // hardcoded to localhost:3000 only, which never actually allowed the
  // admin frontend's origin once deployed anywhere else.
  const tenantFrontendOrigin =
    process.env.FRONTEND_URL ?? 'http://localhost:3000';
  const adminFrontendOrigin =
    process.env.ADMIN_FRONTEND_URL ?? tenantFrontendOrigin;
  const allowedOrigins = Array.from(
    new Set([tenantFrontendOrigin, adminFrontendOrigin]),
  );

  app.enableCors({
    origin: allowedOrigins,
    // PATCH added — both the tenant and admin APIs already use it (e.g.
    // plan update, admin role change); without it a cross-origin PATCH
    // preflight was rejected.
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true, // Allow cookies to be sent
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const swaggerEnabled =
    !isProduction || process.env.SWAGGER_ENABLED === 'true';

  if (swaggerEnabled) {
    if (isProduction) {
      const swaggerUser = process.env.SWAGGER_USER;
      const swaggerPassword = process.env.SWAGGER_PASSWORD;
      if (!swaggerUser || !swaggerPassword) {
        throw new Error(
          'SWAGGER_ENABLED=true in production requires SWAGGER_USER and SWAGGER_PASSWORD to be set.',
        );
      }
      const auth = swaggerBasicAuth(swaggerUser, swaggerPassword);
      app.use(`/${SWAGGER_PATH}`, auth);
      app.use(`/${SWAGGER_PATH}-json`, auth);
      app.use(`/${ADMIN_SWAGGER_PATH}`, auth);
      app.use(`/${ADMIN_SWAGGER_PATH}-json`, auth);
    }

    const config = new DocumentBuilder()
      .setTitle('HisabKitab API')
      .setDescription(
        'API documentation for the HisabKitab shop-management backend',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth('refreshToken')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(SWAGGER_PATH, app, document);

    const adminConfig = new DocumentBuilder()
      .setTitle('HisabKitab Admin API')
      .setDescription(
        'API documentation for the HisabKitab platform-admin backend (/api/admin/v1/**)',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth('admin_refresh_token')
      .build();
    // `include` restricts this document to the admin-* feature modules
    // only — a platform-admin client can be pointed at
    // /api/admin/docs-json without ever seeing the tenant API surface.
    const adminDocument = SwaggerModule.createDocument(app, adminConfig, {
      include: ADMIN_MODULES,
    });
    SwaggerModule.setup(ADMIN_SWAGGER_PATH, app, adminDocument);
  }

  await app.listen(process.env.PORT ?? 4000);
}
bootstrap();
