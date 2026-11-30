import { SetMetadata } from '@nestjs/common';
import { ResourceType } from 'src/plans/enums';

export const REQUIRES_ENTITLEMENT_KEY = 'requiresEntitlement';

/**
 * Marks a route as subject to a plan limit check. Must be paired with
 * @UseGuards(EntitlementGuard) (applied once at controller level is
 * fine — the guard no-ops on any route without this metadata, same
 * pattern as RequireBusinessRole/BusinessRoleGuard).
 */
export const RequiresEntitlement = (resource: ResourceType) =>
  SetMetadata(REQUIRES_ENTITLEMENT_KEY, resource);
