import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AdminAuditLog } from './entities/admin-audit-log.entity';
import { redactSensitive } from 'src/common/utils/redact.util';
import { AdminAuditHealthService } from './admin-audit-health.service';
import { AdminAuditQueryDto } from './dto/admin-audit-query.dto';
import { paginate } from 'src/common/pagination/paginated-result.interface';

interface LogAdminActionParams {
  adminId: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  outcome?: 'success' | 'failure' | null;
  statusCode?: number | null;
}

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 100;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

  constructor(
    @InjectRepository(AdminAuditLog)
    private readonly auditLogRepo: Repository<AdminAuditLog>,
    private readonly healthService: AdminAuditHealthService,
  ) {}

  /**
   * The only write path to admin_audit_logs. No update/delete method
   * exists on this service or anywhere else — append-only, enforced both
   * by convention here and at the DB-trigger level (see the
   * AdminAuditLogAppendOnly migration).
   *
   * Not fire-and-forget: this awaits the write, retrying up to
   * MAX_ATTEMPTS times with backoff before giving up. If every attempt
   * fails, the full (already-redacted) event is logged at error level
   * via Nest's Logger — so a failed audit write is never silently lost,
   * it just degrades to "visible in the logs instead of the audit
   * table" — and AdminAuditHealthService's counter is incremented so a
   * later health endpoint can surface that this is happening. The error
   * is swallowed after that: a broken audit pipeline must never take
   * down the real request it's trying to record.
   *
   * `manager`: pass the same EntityManager a caller's own
   * `dataSource.transaction()` block is using to make the audit row
   * commit/rollback atomically with the action it's recording. Nothing
   * in this phase's admin endpoints needs that yet (none of them use an
   * explicit transaction), but AdminAuditInterceptor/
   * AdminAuditExceptionFilter — which log everything else — call this
   * without one, since they run outside any specific handler's
   * transaction scope by nature.
   */
  async log(
    params: LogAdminActionParams,
    manager?: EntityManager,
  ): Promise<void> {
    const redactedBefore = params.before
      ? (redactSensitive(params.before) as Record<string, unknown>)
      : null;
    const redactedAfter = params.after
      ? (redactSensitive(params.after) as Record<string, unknown>)
      : null;

    const entryData = {
      adminId: params.adminId,
      action: params.action,
      targetType: params.targetType ?? null,
      targetId: params.targetId ?? null,
      before: redactedBefore,
      after: redactedAfter,
      reason: params.reason ?? null,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ?? null,
      outcome: params.outcome ?? null,
      statusCode: params.statusCode ?? null,
    };

    const repo = manager
      ? manager.getRepository(AdminAuditLog)
      : this.auditLogRepo;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        await repo.save(repo.create(entryData));
        return;
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) {
          this.logger.error(
            `Admin audit write failed after ${MAX_ATTEMPTS} attempts — event: ${JSON.stringify(
              entryData,
            )}`,
            err instanceof Error ? err.stack : String(err),
          );
          this.healthService.incrementFailedWrite();
          return;
        }
        await sleep(BASE_DELAY_MS * 2 ** (attempt - 1));
      }
    }
  }

  /**
   * Read-only viewer for the admin audit log — filters by admin,
   * action (partial match), target type/id, outcome, and a createdAt
   * date range. No update/delete counterpart exists, by design (see
   * this class's own top comment).
   */
  async findAll(query: AdminAuditQueryDto) {
    const {
      page,
      limit,
      search,
      from,
      to,
      adminId,
      action,
      targetType,
      targetId,
      outcome,
    } = query;
    const qb = this.auditLogRepo.createQueryBuilder('log');

    if (adminId) {
      qb.andWhere('log.adminId = :adminId', { adminId });
    }
    if (action) {
      qb.andWhere('log.action ILIKE :action', { action: `%${action}%` });
    }
    if (targetType) {
      qb.andWhere('log.targetType = :targetType', { targetType });
    }
    if (targetId) {
      qb.andWhere('log.targetId = :targetId', { targetId });
    }
    if (outcome) {
      qb.andWhere('log.outcome = :outcome', { outcome });
    }
    if (from) {
      qb.andWhere('log.createdAt >= :from', { from });
    }
    if (to) {
      qb.andWhere('log.createdAt <= :to', { to });
    }
    if (search) {
      qb.andWhere(
        '(log.action ILIKE :search OR log.targetType ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    qb.orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return paginate(rows, total, page, limit);
  }
}
