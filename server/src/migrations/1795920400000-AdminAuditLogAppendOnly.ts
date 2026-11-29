import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Enforces append-only at the database level: admin_audit_logs must only
 * ever grow via INSERT. AdminAuditService already has no update/delete
 * method and is the only app-level writer, but that's a convention, not
 * a guarantee — this trigger makes an UPDATE or DELETE against this
 * table fail even from a direct DB session (psql, another service,
 * anyone with the app's own DB credentials), not just from this codebase.
 *
 * A trigger (not a REVOKE on the app's DB role) because this app
 * connects as a single role that also needs INSERT/SELECT on this same
 * table — revoking UPDATE/DELETE at the grant level would need a second,
 * more-privileged role for migrations to run as, which this project
 * doesn't have. The trigger achieves the same outcome without that.
 */
export class AdminAuditLogAppendOnly1795920400000 implements MigrationInterface {
  name = 'AdminAuditLogAppendOnly1795920400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION admin_audit_logs_prevent_update_delete()
      RETURNS TRIGGER AS $$
      BEGIN
        RAISE EXCEPTION 'admin_audit_logs is append-only: % is not permitted', TG_OP;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryRunner.query(`
      CREATE TRIGGER admin_audit_logs_no_update
      BEFORE UPDATE ON admin_audit_logs
      FOR EACH ROW EXECUTE FUNCTION admin_audit_logs_prevent_update_delete();
    `);

    await queryRunner.query(`
      CREATE TRIGGER admin_audit_logs_no_delete
      BEFORE DELETE ON admin_audit_logs
      FOR EACH ROW EXECUTE FUNCTION admin_audit_logs_prevent_update_delete();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS admin_audit_logs_no_delete ON admin_audit_logs`,
    );
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS admin_audit_logs_no_update ON admin_audit_logs`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS admin_audit_logs_prevent_update_delete()`,
    );
  }
}
