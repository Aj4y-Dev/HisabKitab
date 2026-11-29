import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { FamilyAccessService } from './family-access.service';

/**
 * Applied to every controller nested under `families/:familyId/...`.
 * Mirrors BusinessAccessGuard exactly — see that file's comments.
 */
@Injectable()
export class FamilyAccessGuard implements CanActivate {
  constructor(private readonly familyAccessService: FamilyAccessService) {}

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

    request.familyRole = await this.familyAccessService.assertAccess(
      familyId,
      user.id,
    );
    return true;
  }
}
