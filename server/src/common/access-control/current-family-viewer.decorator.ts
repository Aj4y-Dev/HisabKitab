import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { FamilyViewer } from './family-access.service';
import { PrivacyMode } from 'src/families/entities/family.entity';

/**
 * Injects the `Viewer` FamilyAccessGuard/GoalAccessGuard already
 * resolved onto `request.familyViewer` — for a controller/service that
 * needs viewer-aware logic beyond what FamilyPrivacyInterceptor's
 * generic response filtering covers (a summary/aggregate endpoint
 * whose computation itself must respect privacy, or a nested-data
 * concern like a savings goal's embedded contributions).
 */
export const CurrentFamilyViewer = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): FamilyViewer | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    return request.familyViewer;
  },
);

/** Same idea as CurrentFamilyViewer, for the family's own privacyMode. */
export const CurrentFamilyPrivacyMode = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PrivacyMode | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    return request.familyPrivacyMode;
  },
);
