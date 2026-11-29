import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import { Request } from 'express';
import { AdminAuditService } from '../admin-audit.service';
import { ADMIN_AUDIT_TARGET_KEY } from '../decorators/admin-audit-target.decorator';
import { ADMIN_NO_AUDIT_KEY } from '../decorators/admin-no-audit.decorator';
import { IS_ADMIN_ROUTE_KEY } from 'src/auth/decorators/admin-route.decorator';
import { extractRequestMeta } from 'src/common/utils/request-meta.util';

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
 * "before" state: a handler/service may set `request.auditBefore = {...}`
 * synchronously during its own execution — read once the handler's
 * Observable resolves. Nothing yet sets it (no account/workspace
 * mutations exist yet); later phases' mutations will.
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
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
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

    const targetType =
      this.reflector.getAllAndOverride<string>(ADMIN_AUDIT_TARGET_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? context.getClass().name.replace(/Controller$/, '');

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
    const paramId = (req.params as Record<string, string>)?.id;

    // Nest hasn't written the real HTTP status by the time a success
    // tap() fires (that happens in Nest's own subscriber, after every
    // interceptor), so res.statusCode can't be trusted here — replicate
    // Nest's own rule instead: @HttpCode() override, else 201 for POST,
    // else 200.
    const successStatus =
      this.reflector.get<number>(HTTP_CODE_METADATA, context.getHandler()) ??
      (req.method === 'POST' ? HttpStatus.CREATED : HttpStatus.OK);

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

        await this.adminAuditService.log({
          adminId,
          action,
          targetType,
          targetId,
          before: (req as Request & { auditBefore?: unknown }).auditBefore,
          after: responseBody,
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
