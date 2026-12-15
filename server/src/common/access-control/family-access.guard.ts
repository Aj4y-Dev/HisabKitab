import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { FamilyAccessService } from './family-access.service';
import { ALLOW_CHILD_WRITE_KEY } from './allow-child-write.decorator';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Applied to every controller nested under `families/:familyId/...`.
 * Mirrors BusinessAccessGuard exactly — see that file's comments.
 *
 * backend-gaps.md #28: besides the existing membership check, this now
 * also resolves the typed `Viewer` + the family's `privacyMode` in the
 * SAME query (`resolveAccessContext` — one DB round trip, not two) and
 * stashes both onto the request, so every family sub-resource
 * controller/service — and FamilyPrivacyInterceptor — can act on them
 * without a second lookup. It also enforces "child write access: none
 * except where explicitly allowed" directly here, since this guard
 * already runs on every one of those controllers: a `child` viewer's
 * mutating request (POST/PUT/PATCH/DELETE) is rejected unless the
 * route carries `@AllowChildWrite()`.
 */
@Injectable()
export class FamilyAccessGuard implements CanActivate {
  constructor(
    private readonly familyAccessService: FamilyAccessService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const familyId = request.params?.familyId as string | undefined;
    const user = request.user;

    if (!familyId) {
      return true;
    }

    if (!user?.id) {
      throw new ForbiddenException('Not authenticated');
    }

    const { viewer, privacyMode } =
      await this.familyAccessService.resolveAccessContext(familyId, user.id);

    request.familyRole =
      viewer.role === 'admin' && viewer.memberId === null
        ? 'OWNER'
        : viewer.role;
    request.familyViewer = viewer;
    request.familyPrivacyMode = privacyMode;

    if (viewer.role === 'child' && MUTATING_METHODS.has(request.method)) {
      const allowChildWrite = this.reflector.getAllAndOverride<boolean>(
        ALLOW_CHILD_WRITE_KEY,
        [context.getHandler(), context.getClass()],
      );
      if (!allowChildWrite) {
        throw new ForbiddenException(
          'A child member cannot make changes in this family workspace',
        );
      }
    }

    return true;
  }
}
