import { mockRequest } from "./mockRequest";
import type { Profile } from "../types";

/**
 * TODO(api): PATCH /api/account/profile
 * Request body: Partial<Profile> (name, phone, language, timezone, avatarUrl).
 *   Email is intentionally excluded here — changing it should go through a
 *   separate verify-email flow, not this endpoint.
 * Response: 200 with the updated Profile object (including emailVerified).
 * Errors: 400 validation (field errors), 401 unauthenticated.
 */
export function updateProfile(profile: Profile): Promise<Profile> {
  return mockRequest(profile, { failRate: 0.1 });
}
