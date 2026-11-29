import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AdminAuditLog } from '../src/admin-audit/entities/admin-audit-log.entity';

/**
 * Item 5: a DB-level trigger (migration AdminAuditLogAppendOnly) blocks
 * UPDATE and DELETE on admin_audit_logs regardless of who's connected —
 * this isn't just "no update/delete method on AdminAuditService", it's
 * enforced even for a raw query using the app's own DB credentials.
 */
describe('admin_audit_logs append-only enforcement (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects UPDATE on an existing row', async () => {
    const repo = dataSource.getRepository(AdminAuditLog);
    const row = repo.create({
      adminId: null,
      action: 'TEST append-only probe',
      ipAddress: null,
      userAgent: null,
    });
    const saved = await repo.save(row);

    await expect(
      dataSource.query(
        `UPDATE admin_audit_logs SET action = 'tampered' WHERE id = $1`,
        [saved.id],
      ),
    ).rejects.toThrow(/append-only/i);
  });

  it('rejects DELETE on an existing row', async () => {
    const repo = dataSource.getRepository(AdminAuditLog);
    const row = repo.create({
      adminId: null,
      action: 'TEST append-only probe (delete)',
      ipAddress: null,
      userAgent: null,
    });
    const saved = await repo.save(row);

    await expect(
      dataSource.query(`DELETE FROM admin_audit_logs WHERE id = $1`, [
        saved.id,
      ]),
    ).rejects.toThrow(/append-only/i);
  });
});
