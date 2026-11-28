import { SetMetadata } from '@nestjs/common';

export const REQUIRE_BUSINESS_ROLE = 'requireBusinessRole';

/**
 * Restricts a route to specific business-level roles. Must be paired with
 * @UseGuards(BusinessAccessGuard, BusinessRoleGuard) — BusinessAccessGuard
 * populates request.businessRole ('OWNER', or the staff member's free-text
 * role) first; BusinessRoleGuard then checks it against this list.
 *
 * Staff.role is a free-text column (no enum in the schema), so the match
 * is a case-insensitive comparison against whatever string the business
 * owner assigned the staff member — 'OWNER' is always recognized since
 * BusinessAccessGuard sets it literally for the business's account owner.
 */
export const RequireBusinessRole = (...roles: string[]) =>
  SetMetadata(
    REQUIRE_BUSINESS_ROLE,
    roles.map((role) => role.toUpperCase()),
  );
