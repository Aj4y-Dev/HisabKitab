import { SetMetadata } from '@nestjs/common';

export const FAMILY_PRIVACY_RESOURCE_KEY = 'familyPrivacyResource';

/**
 * backend-gaps.md #28's per-resource viewer-scoped filtering rules
 * (src/common/access-control/family-privacy.util.ts), applied to a
 * response automatically by FamilyPrivacyInterceptor (registered
 * globally — see AccessControlModule) rather than copied into each
 * controller/service by hand. Put this on any GET route under a
 * FamilyAccessGuard-protected controller whose response is, or
 * contains at its top level, one of these resource's rows (a single
 * object from `findOne`, or an array from a list endpoint — the
 * interceptor handles both; for a single object filtered down to
 * nothing, it 404s rather than leaking "it exists but you can't see
 * it").
 */
export type FamilyPrivacyResourceKey =
  | 'income'
  | 'expense'
  | 'budget'
  | 'bill'
  | 'loan'
  | 'savingsGoal'
  | 'allowance'
  | 'member'
  | 'goalContribution';

export const FamilyPrivacyResource = (key: FamilyPrivacyResourceKey) =>
  SetMetadata(FAMILY_PRIVACY_RESOURCE_KEY, key);
