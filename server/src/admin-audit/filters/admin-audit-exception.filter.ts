import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import type { Request } from 'express';
import { AdminAuditService } from '../admin-audit.service';
import { extractRequestMeta } from 'src/common/utils/request-meta.util';

const ADMIN_PATH_PREFIX = '/api/admin/v1';

/**
 * Why this exists separately from AdminAuditInterceptor: Nest's request
 * pipeline runs Guards BEFORE Interceptors. A Guard that throws (missing
 * token, permission denied, IP not allowed) never reaches any
 * interceptor's catchError — execution jumps straight to exception
 * filters instead. That means the most security-relevant failures
 * (failed login, failed MFA, lockout, 403 permission-denied) wouldn't be
 * auditable from an interceptor alone, since several of them ARE guard
 * rejections. This filter is @Catch() (everything), registered
 * globally, and is the single place every admin-route failure — guard or
 * handler — gets logged. AdminAuditInterceptor stays responsible for
 * the success path only, so nothing is logged twice.
 *
 * `catch()` is async and awaits the audit write (which itself retries
 * with backoff — see AdminAuditService.log) before calling
 * super.catch(), so the write completes before the error response is
 * sent — not fire-and-forget. Nest doesn't require a filter's catch()
 * to be synchronous; it's fine for it to return a Promise.
 *
 * Route-metadata caveat: an exception filter's ArgumentsHost does not
 * expose getHandler()/getClass() the way an ExecutionContext does (that
 * was tried and confirmed not to work reliably against this Nest
 * version — it throws rather than returning undefined cleanly), so this
 * can't read @AdminRoute()/@AdminAuditTarget()/@AdminNoAudit() metadata
 * the way the interceptor does. Instead it keys off the URL prefix
 * every admin controller already uses by convention
 * (/api/admin/v1/...), which the other e2e test (every admin route
 * 401s with no token) indirectly keeps honest. Known limitation:
 * @AdminNoAudit() is only honored on the success path (the interceptor);
 * a route marked with it would still get a failure row logged here. No
 * route uses that decorator today.
 */
@Catch()
export class AdminAuditExceptionFilter extends BaseExceptionFilter {
  constructor(
    private readonly adminAuditService: AdminAuditService,
    httpAdapterHost: HttpAdapterHost,
  ) {
    super(httpAdapterHost.httpAdapter);
  }

  // BaseExceptionFilter's catch() is typed to return void, but Nest does
  // not require filters to be synchronous — this intentionally returns
  // a Promise so the caller (ExceptionsHandler) awaits it like any other
  // async handler result.
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    await this.logIfAdminRoute(exception, host);
    super.catch(exception, host);
  }

  private async logIfAdminRoute(
    exception: unknown,
    host: ArgumentsHost,
  ): Promise<void> {
    try {
      if (host.getType() !== 'http') {
        return;
      }

      const ctx = host.switchToHttp();
      const req = ctx.getRequest<Request>();

      if (!req.path?.startsWith(ADMIN_PATH_PREFIX)) {
        return;
      }

      const statusCode =
        exception instanceof HttpException
          ? exception.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR;
      const message =
        exception instanceof Error ? exception.message : 'Unknown error';
      const { ipAddress, deviceInfo } = extractRequestMeta(req);
      const adminId = req.adminUser?.id ?? req.adminRefreshUser?.id ?? null;
      // req.route is loosely typed (any) by @types/express — it's only
      // populated once Express has matched a route, which is exactly
      // the case this cares about distinguishing from a bare req.path.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment
      const routePath: string | undefined = req.route?.path;
      const action = `${req.method} ${routePath ?? req.path}`;
      const paramId = (req.params as Record<string, string>)?.id ?? null;

      // AdminAuditService.log() never rejects (it retries, then logs +
      // swallows on final failure) — awaiting it here just means the
      // response doesn't go out until that's done, not that this needs
      // its own try/catch around the call.
      await this.adminAuditService.log({
        adminId,
        action,
        targetType: 'Unknown',
        targetId: paramId,
        after: { error: message },
        ipAddress,
        userAgent: deviceInfo,
        outcome: 'failure',
        statusCode,
      });
    } catch (loggingErr) {
      // Never let the audit-logging path itself break error handling —
      // this only catches something going wrong *before* log() (e.g.
      // extractRequestMeta throwing on a malformed request).
      console.error('AdminAuditExceptionFilter logging failed:', loggingErr);
    }
  }
}
