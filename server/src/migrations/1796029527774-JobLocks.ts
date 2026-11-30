import { MigrationInterface, QueryRunner } from 'typeorm';

export class JobLocks1796029527774 implements MigrationInterface {
  name = 'JobLocks1796029527774';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "job_locks" ("job_name" character varying NOT NULL, "locked_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_28dd818a614f25d49fe3030b35f" PRIMARY KEY ("job_name"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "job_locks"`);
  }
}
