/** True for an API error whose HTTP status is 404 — works for both the
 * axios error shape (orval-generated hooks) and a plain Response. */
export function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const status = (error as { response?: { status?: number }; status?: number })
    .response?.status ?? (error as { status?: number }).status;
  return status === 404;
}
