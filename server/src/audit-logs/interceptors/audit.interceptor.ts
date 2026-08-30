import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request } from 'express';
import { AuditLogService } from '../audit-logs.service';
import {
  AUDIT_METADATA_KEY,
  AuditOptions,
} from '../decorators/audit.decorator';
import { extractRequestMeta } from 'src/common/utils/request-meta.util';

/**
 * Reads @Audit() metadata off the matched route and, if present, writes an
 * audit log entry once the handler completes successfully. Runs AFTER the
 * response is produced (via tap in the success path), so a logging
 * failure never blocks or corrupts the actual response — it fires and
 * forgets, matching AuditLogService.log()'s intended usage.
 *
 * Register this globally in main.ts or AppModule so every @Audit()-
 * decorated route across all your existing modules gets picked up without
 * importing anything extra into those modules.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditLogService: AuditLogService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const options = this.reflector.get<AuditOptions>(
      AUDIT_METADATA_KEY,
      context.getHandler(),
    );

    if (!options) {
      return next.handle(); // no @Audit() on this route — skip entirely
    }

    const req = context.switchToHttp().getRequest<Request>();
    const { ipAddress, deviceInfo } = extractRequestMeta(req);
    const actorId = (req as any).user?.id ?? null; // adjust to match your JwtPayload field

    return next.handle().pipe(
      tap((responseBody) => {
        const workspaceId = req.params[options.workspaceParam];
        const resolvedWorkspaceId = Array.isArray(workspaceId)
          ? workspaceId[0]
          : workspaceId;

        if (!resolvedWorkspaceId) return; // route param missing/misconfigured — don't write a broken log entry

        const rawEntityId =
          (options.entityIdParam && req.params[options.entityIdParam]) ||
          responseBody?.id ||
          undefined;
        const entityId = Array.isArray(rawEntityId)
          ? rawEntityId[0]
          : rawEntityId;

        this.auditLogService
          .log({
            workspaceType: options.workspaceType,
            workspaceId: resolvedWorkspaceId,
            actorId,
            action: options.action,
            entityType: options.entityType,
            entityId,
            ipAddress,
            deviceInfo,
          })
          .catch((err) => {
            console.error('Audit log write failed:', err);
          });
      }),
    );
  }
}
