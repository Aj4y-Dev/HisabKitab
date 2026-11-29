import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AdminAuditLog } from '../src/admin-audit/entities/admin-audit-log.entity';

/**
 * AdminAuditExceptionFilter is registered as the global APP_FILTER for
 * the WHOLE app (it has to be — it needs to see guard-thrown exceptions
 * on admin routes, and there's no way to scope an APP_FILTER to a path
 * prefix). It extends BaseExceptionFilter and calls super.catch() after
 * its own (no-op, for non-admin routes) logging, which should mean
 * every tenant error response looks exactly as it did before this
 * filter existed. This locks that in: a tenant 400 (validation) and a
 * tenant 404 (unmatched route) must have the same shape Nest's default
 * filter has always produced.
 */
describe('AdminAuditExceptionFilter tenant passthrough (e2e)', () => {
  let app: INestApplication<App>;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('a tenant validation error (400) keeps the standard Nest shape', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ phone: '' }); // missing email/fullName, empty phone

    const body = res.body as {
      statusCode: number;
      error: string;
      message: string[];
    };
    expect(res.status).toBe(400);
    expect(body).toHaveProperty('statusCode', 400);
    expect(body).toHaveProperty('error', 'Bad Request');
    expect(Array.isArray(body.message)).toBe(true);
    expect(body.message.length).toBeGreaterThan(0);
  });

  it('an unmatched tenant route (404) keeps the standard Nest shape', async () => {
    const res = await request(app.getHttpServer()).get(
      '/this-route-does-not-exist-anywhere',
    );

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      message: 'Cannot GET /this-route-does-not-exist-anywhere',
      error: 'Not Found',
      statusCode: 404,
    });
  });

  it('a tenant request never gets an admin_audit_logs row (the filter is a true no-op for it)', async () => {
    // Belt-and-suspenders on top of the shape checks above: hitting a
    // tenant route must not write to the admin audit table at all.
    const dataSource = app.get(DataSource);
    const auditRepo = dataSource.getRepository(AdminAuditLog);

    // Unique, never-reused action string — no clock comparison needed
    // (see admin-route-guards.e2e-spec.ts for why that'd be fragile
    // anyway): zero rows for this exact action proves the tenant
    // request never got logged, full stop.
    await request(app.getHttpServer()).get(
      '/this-route-does-not-exist-anywhere-2',
    );

    const rows = await auditRepo.find({
      where: { action: 'GET /this-route-does-not-exist-anywhere-2' },
    });
    expect(rows).toEqual([]);
  });
});
