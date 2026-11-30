import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { EntitlementService } from 'src/entitlements/entitlement.service';
import { UsageSnapshot } from './entities/usage-snapshot.entity';

/**
 * One row per (account, resource) per day, via
 * EntitlementService.getUsageSummary — the exact same source
 * GET /subscription/me reads from, so a snapshot and a live read taken
 * at the same moment always agree. Upserts (rather than always
 * inserting) so a manual re-run on the same day replaces today's
 * numbers instead of duplicating them.
 */
@Injectable()
export class UsageSnapshotsJob {
  private readonly logger = new Logger(UsageSnapshotsJob.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(UsageSnapshot)
    private readonly snapshotRepo: Repository<UsageSnapshot>,
    private readonly entitlementService: EntitlementService,
  ) {}

  async execute(): Promise<number> {
    const rows = await this.subscriptionRepo
      .createQueryBuilder('sub')
      .select('DISTINCT sub.accountId', 'accountId')
      .getRawMany<{ accountId: string }>();

    const today = new Date().toISOString().slice(0, 10);
    let written = 0;

    for (const { accountId } of rows) {
      try {
        const usage = await this.entitlementService.getUsageSummary(accountId);
        for (const u of usage) {
          const existing = await this.snapshotRepo.findOne({
            where: { accountId, resource: u.resource, snapshotDate: today },
          });
          if (existing) {
            existing.used = u.used;
            existing.limit = u.limit;
            await this.snapshotRepo.save(existing);
          } else {
            await this.snapshotRepo.save(
              this.snapshotRepo.create({
                accountId,
                resource: u.resource,
                used: u.used,
                limit: u.limit,
                snapshotDate: today,
              }),
            );
          }
          written++;
        }
      } catch (err) {
        this.logger.error(
          `Failed to snapshot usage for account ${accountId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return written;
  }
}
