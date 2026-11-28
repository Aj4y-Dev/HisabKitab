import { mockRequest } from "./mockRequest";

/**
 * TODO(api): POST /api/account/activity/:id/review
 * Request body: { outcome: "confirmed" | "secure" }.
 * Response: 200 { reviewed: true }.
 * Errors: 401 unauthenticated, 404 if the event no longer exists.
 */
export function reviewActivityEvent(
  eventId: string,
  outcome: "confirmed" | "secure",
): Promise<void> {
  void eventId;
  void outcome;
  return mockRequest(undefined, { failRate: 0.1 });
}
