import { mockRequest } from "./mockRequest";
import type { TwoFactorStatus } from "../types";

/**
 * TODO(api): POST /api/account/password
 * Request body: { currentPassword: string; newPassword: string }.
 * Response: 204 No Content on success.
 * Errors: 400 { field: "currentPassword", message } if current password is
 *   wrong; 400 { field: "newPassword", message } if it fails server-side
 *   strength rules; 401 unauthenticated.
 */
export function changePassword(data: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  void data;
  return mockRequest(undefined, { failRate: 0.15, failMessage: "Current password is incorrect." });
}

/**
 * TODO(api): POST /api/account/two-factor/enable  or  /disable
 * Request body: none (enable would normally return a QR/secret to confirm
 *   with a TOTP code in a follow-up request — omitted here since the mock
 *   flow is a single toggle).
 * Response: 200 { status: "enabled" | "disabled" }.
 * Errors: 401 unauthenticated, 409 if already in the requested state.
 */
export function setTwoFactorStatus(next: TwoFactorStatus): Promise<TwoFactorStatus> {
  return mockRequest(next, { failRate: 0.1 });
}

/**
 * TODO(api): DELETE /api/account/sessions/:id
 * Response: 204 No Content.
 * Errors: 401 unauthenticated, 404 if the session no longer exists,
 *   400 if attempting to sign out the current session this way.
 */
export function signOutSession(sessionId: string): Promise<void> {
  void sessionId;
  return mockRequest(undefined, { failRate: 0.1 });
}

/**
 * TODO(api): POST /api/account/sessions/sign-out-others
 * Response: 200 { signedOutCount: number }.
 * Errors: 401 unauthenticated.
 */
export function signOutAllOtherSessions(): Promise<{ signedOutCount: number }> {
  return mockRequest({ signedOutCount: 0 }, { failRate: 0.1 });
}

/**
 * TODO(api): POST /api/account/delete
 * Request body: { confirmation: string } — server re-validates it matches
 *   the shop name, same as the client-side gate.
 * Response: 202 Accepted (account deletion queued, not necessarily
 *   synchronous).
 * Errors: 400 if confirmation text doesn't match, 401 unauthenticated.
 */
export function deleteAccount(confirmation: string): Promise<void> {
  void confirmation;
  return mockRequest(undefined, { failRate: 0.1 });
}
