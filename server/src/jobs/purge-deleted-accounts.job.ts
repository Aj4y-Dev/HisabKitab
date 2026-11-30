import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThan, Repository } from 'typeorm';
import { createHash } from 'crypto';
import { User } from 'src/auth/entities/auth.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { PurgeReminderSent } from './entities/purge-reminder-sent.entity';
import { AdminAccountsService } from 'src/admin-accounts/admin-accounts.service';
import { MailService } from 'src/common/mail/mail.service';
import { JobOutcome } from './job-runner.service';
import {
  getAccountPurgeDays,
  PURGE_REMINDER_DAYS_BEFORE,
} from './account-purge.config';

const MAX_ACCOUNTS_PER_RUN = 50;

interface PurgeAccountResult {
  accountIdHash: string;
  purged: boolean;
  dryRun?: boolean;
  reason?: string;
  counts: {
    businesses: number;
    families: number;
    staff: number;
    products: number;
    invoices: number;
    members: number;
  };
}

/**
 * One-way hash only — job_runs.details must never contain a raw
 * account id (close enough to PII once joined against other data) or
 * anything else identifying. Not reversible, not meant to be; purely
 * so two rows for the same account across runs are recognizable as
 * the same account without storing the id itself.
 */
function hashAccountId(id: string): string {
  return createHash('sha256').update(id).digest('hex').slice(0, 16);
}

/**
 * Two independent, separately-scheduled steps (see SchedulerService —
 * reminders run in the 9am user-facing window, the purge sweep in the
 * 2-3am maintenance window):
 *  1. executeReminders(): the one 7-day-before-purge reminder (owner
 *     email + re-notify affected staff/family members) for accounts
 *     about to hit the threshold — deduped via PurgeReminderSent.
 *  2. execute(): hard-purge accounts already past ACCOUNT_PURGE_DAYS
 *     since soft-delete, up to MAX_ACCOUNTS_PER_RUN per run, each in
 *     its own transaction (never one transaction for the whole batch
 *     — a failure on one account must never roll back another's). Its
 *     lease is long (see job-lease.config.ts) and it renews between
 *     accounts regardless, since a slow run must never let the lease
 *     expire mid-batch and let a second run start purging
 *     concurrently.
 *
 * See the approved purge plan: owned businesses/families are
 * hard-deleted (cascading their full existing tree); audit_logs and
 * subscription_events are anonymized, not deleted; subscriptions and
 * payments are kept for accounting, anonymized via their own
 * ON DELETE SET NULL (see the PurgeDeletedAccountsSchema migration) —
 * no explicit action needed for those two here.
 */
@Injectable()
export class PurgeDeletedAccountsJob {
  private readonly logger = new Logger(PurgeDeletedAccountsJob.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
    @InjectRepository(PurgeReminderSent)
    private readonly purgeReminderRepo: Repository<PurgeReminderSent>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly adminAccountsService: AdminAccountsService,
    private readonly mailService: MailService,
  ) {}

  async execute(
    dryRun = false,
    renew?: () => Promise<void>,
  ): Promise<JobOutcome> {
    const purgeResults = await this.purgeEligibleAccounts(dryRun, renew);
    const purgedCount = purgeResults.filter((r) => r.purged).length;

    return {
      rowsAffected: purgedCount,
      details: {
        dryRun,
        checked: purgeResults.length,
        purged: purgeResults,
      },
    };
  }

  async executeReminders(): Promise<JobOutcome> {
    const remindersSent = await this.sendReminders();
    return { rowsAffected: remindersSent, details: { remindersSent } };
  }

  private async sendReminders(): Promise<number> {
    const purgeDays = getAccountPurgeDays();
    const reminderAfterDays = purgeDays - PURGE_REMINDER_DAYS_BEFORE;
    if (reminderAfterDays < 0) {
      return 0;
    }

    const dayStart = new Date();
    dayStart.setUTCDate(dayStart.getUTCDate() - reminderAfterDays);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const candidates = await this.userRepo
      .createQueryBuilder('u')
      .where('u.deletedAt >= :dayStart', { dayStart })
      .andWhere('u.deletedAt < :dayEnd', { dayEnd })
      .getMany();

    let sent = 0;
    for (const user of candidates) {
      try {
        const alreadySent = await this.purgeReminderRepo.findOne({
          where: { accountId: user.id },
        });
        if (alreadySent) {
          continue;
        }

        const purgeDate = new Date(
          user.deletedAt!.getTime() + purgeDays * 24 * 60 * 60 * 1000,
        );

        if (user.email) {
          await this.mailService.sendAccountPurgeWarning(user.email, purgeDate);
        }
        await this.adminAccountsService.sendPurgeReminderNotifications(
          user.id,
          purgeDate,
        );

        await this.purgeReminderRepo.save(
          this.purgeReminderRepo.create({ accountId: user.id }),
        );
        sent++;
      } catch (err) {
        this.logger.error(
          `Failed to send purge reminder for account ${hashAccountId(user.id)}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return sent;
  }

  private async purgeEligibleAccounts(
    dryRun: boolean,
    renew?: () => Promise<void>,
  ): Promise<PurgeAccountResult[]> {
    const purgeDays = getAccountPurgeDays();
    const cutoff = new Date(Date.now() - purgeDays * 24 * 60 * 60 * 1000);

    const candidates = await this.userRepo.find({
      where: { deletedAt: LessThan(cutoff) },
      take: MAX_ACCOUNTS_PER_RUN,
      order: { deletedAt: 'ASC' },
    });

    const results: PurgeAccountResult[] = [];
    for (const user of candidates) {
      // Renew between accounts, not just once up front — a batch of
      // up to 50 transactional purges must never let the lease expire
      // mid-run even if a handful of accounts are unusually slow.
      await renew?.();
      try {
        results.push(await this.purgeOneAccount(user.id, cutoff, dryRun));
      } catch (err) {
        this.logger.error(
          `Failed to purge account ${hashAccountId(user.id)}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        results.push({
          accountIdHash: hashAccountId(user.id),
          purged: false,
          reason: 'error',
          counts: {
            businesses: 0,
            families: 0,
            staff: 0,
            products: 0,
            invoices: 0,
            members: 0,
          },
        });
      }
    }

    return results;
  }

  /** One transaction per account — never one for the whole batch. */
  private async purgeOneAccount(
    userId: string,
    cutoff: Date,
    dryRun: boolean,
  ): Promise<PurgeAccountResult> {
    return this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);
      const businessRepo = manager.getRepository(Business);
      const familyRepo = manager.getRepository(Family);

      const user = await userRepo.findOne({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      const accountIdHash = hashAccountId(userId);
      const emptyCounts = {
        businesses: 0,
        families: 0,
        staff: 0,
        products: 0,
        invoices: 0,
        members: 0,
      };

      if (!user) {
        return {
          accountIdHash,
          purged: false,
          reason: 'not_found',
          counts: emptyCounts,
        };
      }

      // Re-check eligibility under the lock — the account may have
      // been restored (or just deleted recently enough it no longer
      // qualifies) since the outer candidate list was read.
      if (!user.deletedAt || user.deletedAt >= cutoff) {
        return {
          accountIdHash,
          purged: false,
          reason: 'no_longer_eligible',
          counts: emptyCounts,
        };
      }

      const businesses = await businessRepo.find({
        where: { accountId: userId },
      });
      const families = await familyRepo.find({ where: { accountId: userId } });
      const businessIds = businesses.map((b) => b.id);
      const familyIds = families.map((f) => f.id);

      const staffCount = businessIds.length
        ? await manager
            .getRepository(Staff)
            .count({ where: { businessId: In(businessIds) } })
        : 0;
      const productCount = businessIds.length
        ? await manager
            .getRepository(Product)
            .count({ where: { businessId: In(businessIds) } })
        : 0;
      const invoiceCount = businessIds.length
        ? await manager
            .getRepository(Invoice)
            .count({ where: { businessId: In(businessIds) } })
        : 0;
      const memberCount = familyIds.length
        ? await manager
            .getRepository(FamilyMember)
            .count({ where: { family_id: In(familyIds) } })
        : 0;

      const counts = {
        businesses: businesses.length,
        families: families.length,
        staff: staffCount,
        products: productCount,
        invoices: invoiceCount,
        members: memberCount,
      };

      if (dryRun) {
        return { accountIdHash, purged: false, dryRun: true, counts };
      }

      // Anonymize audit_logs and subscription_events — kept, never
      // deleted, just unlinked from the person.
      await manager
        .getRepository(AuditLog)
        .update({ actorId: userId }, { actorId: null });
      await manager.query(
        'UPDATE subscription_events SET account_id = NULL WHERE account_id = $1',
        [userId],
      );

      // Owned businesses/families: hard-deleted, cascading their full
      // existing tree (staff/products/invoices/customers, or
      // members/incomes/expenses/budgets/bills/loans/goals/allowances
      // — all already ON DELETE CASCADE from Business/Family).
      if (businessIds.length) {
        await businessRepo.delete(businessIds);
      }
      if (familyIds.length) {
        await familyRepo.delete(familyIds);
      }

      // The user row itself — Subscription.account and Payment.account
      // are ON DELETE SET NULL (not CASCADE), so billing/accounting
      // history survives this, anonymized.
      await userRepo.delete(userId);

      return { accountIdHash, purged: true, counts };
    });
  }
}
