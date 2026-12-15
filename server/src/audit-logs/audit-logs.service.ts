import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, WorkspaceType } from './entities/audit-log.entity';
import { QueryAuditLogDto } from './dto/query-audit-log.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

interface LogParams {
  // Optional as of Phase 2 — account-level security events (login,
  // password change, etc.) have no single workspace. Every existing
  // caller that acts on a specific business/family still passes both.
  workspaceType?: WorkspaceType | null;
  workspaceId?: string | null;
  actorId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  ipAddress?: string | null;
  deviceInfo?: string | null;
}

@Injectable()
export class AuditLogService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
  ) {}

  /**
   * The single write path for every audit entry. Called by the
   * AuditInterceptor automatically for most routes, and directly by
   * services for events an interceptor can't see (e.g. LOGIN_FAILED,
   * which happens before/without a successful authenticated response).
   *
   * Never await this inside a business transaction — call it after the
   * main operation commits, not inside it, so a slow/failed audit write
   * never blocks or rolls back real work.
   */
  async log(params: LogParams): Promise<void> {
    const entry = this.auditLogRepo.create({
      workspaceType: params.workspaceType ?? null,
      workspaceId: params.workspaceId ?? null,
      actorId: params.actorId ?? null,
      action: params.action,
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
      ipAddress: params.ipAddress ?? null,
      deviceInfo: params.deviceInfo ?? null,
    });

    await this.auditLogRepo.save(entry);
  }

  async findForWorkspace(
    workspaceType: WorkspaceType,
    workspaceId: string,
    query: QueryAuditLogDto,
  ): Promise<PaginatedResult<AuditLog>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const qb = this.auditLogRepo
      .createQueryBuilder('log')
      .where('log.workspace_type = :workspaceType', { workspaceType })
      .andWhere('log.workspace_id = :workspaceId', { workspaceId })
      .orderBy('log.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.actorId)
      qb.andWhere('log.actor_id = :actorId', { actorId: query.actorId });
    if (query.action)
      qb.andWhere('log.action = :action', { action: query.action });
    if (query.entityType)
      qb.andWhere('log.entity_type = :entityType', {
        entityType: query.entityType,
      });
    if (query.entityId)
      qb.andWhere('log.entity_id = :entityId', { entityId: query.entityId });
    if (query.from)
      qb.andWhere('log.created_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('log.created_at <= :to', { to: query.to });

    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, page, limit);
  }

  async findForEntity(
    entityType: string,
    entityId: string,
  ): Promise<AuditLog[]> {
    return this.auditLogRepo.find({
      where: { entityType, entityId },
      order: { createdAt: 'DESC' },
    });
  }
}
