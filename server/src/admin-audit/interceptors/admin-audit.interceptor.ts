import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityTarget, ObjectLiteral } from 'typeorm';
import { Observable } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import { Request } from 'express';
import { AdminAuditService } from '../admin-audit.service';
import {
  ADMIN_AUDIT_TARGET_KEY,
  AdminAuditTargetOptions,
} from '../decorators/admin-audit-target.decorator';
import { ADMIN_NO_AUDIT_KEY } from '../decorators/admin-no-audit.decorator';
import { IS_ADMIN_ROUTE_KEY } from 'src/auth/decorators/admin-route.decorator';
import { extractRequestMeta } from 'src/common/utils/request-meta.util';
import { redactSensitive } from 'src/common/utils/redact.util';
import type { AuditableRequest } from '../types/auditable-request.type';

function entityName(entity: EntityTarget<ObjectLiteral>): string {
  if (typeof entity === 'function') {
    return entity.name;
  }
  return typeof entity === 'string' ? entity : 'Entity';
}

/**
 * Registered globally (APP_INTERCEPTOR, see AdminAuditModule) rather than
 * applied per-controller — a new admin controller gets audit coverage
 * automatically just by carrying @AdminRoute(). The @AdminRoute() check
 * below is what keeps this a no-op for every tenant request.
 *
 * SUCCESS path only. Failures — including ones thrown by Guards, which
 * never reach an interceptor at all since Guards run before Interceptors
 * in Nest's pipeline — are logged by AdminAuditExceptionFilter instead
 * (registered globally alongside this). Splitting it this way avoids
 * double-logging a handler-thrown failure through both paths.
 *
 * Skipped for GET/HEAD successes (routine reads aren't audit events) —
 * failures on those still get logged, just by the filter, not here.
 *
 * "before"/"after" state, two ways:
 *
 *  1. Automatic — a route carrying @AdminAuditTarget({ entity, idParam })
 *     gets its target entity loaded (by primary key, then redacted) once
 *     before the handler runs and again after it succeeds. This is the
 *     default for every admin mutation now; no per-service snapshot code
 *     needed.
 *  2. Manual override — a handler/service may still set
 *     `request.auditBefore`/`request.auditAfter` itself (synchronously
 *     during its own execution, read once the handler's Observable
 *     resolves), which wins over the automatic load every time.
 *     AdminAccountsService does this because it needs a computed
 *     `status` field the raw User row doesn't have — see
 *     AuditableRequest's own doc comment.
 *
 * `auditAfter` (manual or automatic) is optional on top of both of the
 * above; when neither applies, the raw response body is logged as
 * `after` instead (the original behavior, still correct for a handler
 * whose response is already the right shape to log).
 *
 * Not fire-and-forget: `concatMap` awaits AdminAuditService.log() (which
 * itself retries with backoff) before the response is allowed to
 * resolve, instead of `tap`'s synchronous callback firing the write and
 * moving on regardless of whether it succeeds.
 */
@Injectable()
export class AdminAuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly adminAuditService: AdminAuditService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /**
   * Loads one row of `options.entity` by primary key and redacts it —
   * used for both the before (pre-mutation) and after (post-mutation)
   * automatic snapshots. Never throws: a lookup failure (bad id, entity
   * renamed, whatever) degrades to a `null` snapshot rather than ever
   * breaking the real request it's riding along with — same principle
   * as AdminAuditService.log's own retry-then-swallow.
   */
  private async loadAuditSnapshot(
    entity: EntityTarget<ObjectLiteral>,
    id: string | undefined,
  ): Promise<Record<string, unknown> | null> {
    if (!id) {
      return null;
    }
    try {
      const repo = this.dataSource.getRepository(entity);
      const row = await repo.findOne({ where: { id } });
      return row ? redactSensitive(row) : null;
    } catch {
      return null;
    }
  }

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const isAdminRoute = this.reflector.getAllAndOverride<boolean>(
      IS_ADMIN_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!isAdminRoute) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();

    if (req.method === 'GET' || req.method === 'HEAD') {
      return next.handle();
    }

    const skip = this.reflector.getAllAndOverride<boolean>(ADMIN_NO_AUDIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return next.handle();
    }

    const auditTarget = this.reflector.getAllAndOverride<
      AdminAuditTargetOptions | undefined
    >(ADMIN_AUDIT_TARGET_KEY, [context.getHandler(), context.getClass()]);
    const targetType =
      auditTarget?.targetType ??
      (auditTarget ? entityName(auditTarget.entity) : undefined) ??
      context.getClass().name.replace(/Controller$/, '');

    const { ipAddress, deviceInfo } = extractRequestMeta(req);
    // adminUser is set by AdminJwtGuard/AdminMfaPendingGuard;
    // adminRefreshUser by the separate AdminRefreshGuard on
    // /auth/refresh — fall back to it so a token refresh is still
    // attributed to the right admin.
    const adminId = req.adminUser?.id ?? req.adminRefreshUser?.id ?? null;
    // req.route is loosely typed (any) by @types/express.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment
    const routePath: string | undefined = req.route?.path;
    const action = `${req.method} ${routePath ?? req.path}`;
    const reason =
      typeof req.body === 'object' && req.body && 'reason' in req.body
        ? String((req.body as Record<string, unknown>).reason)
        : null;
    const idParamName = auditTarget?.idParam ?? 'id';
    const paramId = (req.params as Record<string, string>)?.[idParamName];

    // Nest hasn't written the real HTTP status by the time a success
    // tap() fires (that happens in Nest's own subscriber, after every
    // interceptor), so res.statusCode can't be trusted here — replicate
    // Nest's own rule instead: @HttpCode() override, else 201 for POST,
    // else 200.
    const successStatus =
      this.reflector.get<number>(HTTP_CODE_METADATA, context.getHandler()) ??
      (req.method === 'POST' ? HttpStatus.CREATED : HttpStatus.OK);

    const auditableReq = req as AuditableRequest;

    // Automatic "before" — loaded now, ahead of the handler running, so
    // it reflects the row's state strictly pre-mutation. A no-op if the
    // route carries no @AdminAuditTarget(), or if the handler/service
    // already set auditBefore itself (manual wins — see this class's
    // own doc comment).
    if (auditTarget && paramId && auditableReq.auditBefore === undefined) {
      auditableReq.auditBefore = await this.loadAuditSnapshot(
        auditTarget.entity,
        paramId,
      );
    }

    return next.handle().pipe(
      concatMap(async (responseBody: unknown) => {
        const bodyId =
          responseBody && typeof responseBody === 'object'
            ? (responseBody as Record<string, unknown>).id
            : undefined;
        const targetId =
          paramId ??
          (typeof bodyId === 'string' || typeof bodyId === 'number'
            ? String(bodyId)
            : null);

        // Automatic "after" — same entity, re-read post-mutation. Uses
        // targetId (falls back to the response body's own `id` for a
        // creation route with no :id param, e.g. admin invite) rather
        // than paramId alone. Gated on targetId being resolvable at
        // all: a route with neither a :id param nor an `id` in its
        // response body (e.g. accept-invite) has nothing for this to
        // key off, and must fall through to logging the raw response
        // body instead — not silently claim `auditAfter` as `null`,
        // which would erase that fallback.
        if (auditTarget && targetId && auditableReq.auditAfter === undefined) {
          auditableReq.auditAfter = await this.loadAuditSnapshot(
            auditTarget.entity,
            targetId,
          );
        }

        await this.adminAuditService.log({
          adminId,
          action,
          targetType,
          targetId,
          before: auditableReq.auditBefore,
          after:
            'auditAfter' in auditableReq
              ? auditableReq.auditAfter
              : responseBody,
          reason,
          ipAddress,
          userAgent: deviceInfo,
          outcome: 'success',
          statusCode: successStatus,
        });

        return responseBody;
      }),
    );
  }
}
