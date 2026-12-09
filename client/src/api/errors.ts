import type { AxiosError } from "axios";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

/** The shape every backend error response takes (see scenario-responses.ts). */
export interface BackendErrorBody {
  statusCode: number;
  message: string | string[];
  errors?: Record<string, string>;
  code?: string;
  // Present alongside specific codes — PLAN_LIMIT_REACHED / FEATURE_NOT_IN_PLAN.
  resource?: string;
  limit?: number;
  used?: number;
  feature?: string;
  planExpired?: boolean;
}

export function getErrorBody(error: unknown): BackendErrorBody | undefined {
  return (error as AxiosError<BackendErrorBody> | undefined)?.response?.data;
}

export function getErrorStatus(error: unknown): number | undefined {
  return (error as AxiosError | undefined)?.response?.status;
}

export function getErrorCode(error: unknown): string | undefined {
  return getErrorBody(error)?.code;
}

export function getErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  const body = getErrorBody(error);
  if (!body?.message) return fallback;
  return Array.isArray(body.message) ? (body.message[0] ?? fallback) : body.message;
}

/** The per-field message map a 400/409 error body carries, if any. */
export function getErrorFields(error: unknown): Record<string, string> | undefined {
  return getErrorBody(error)?.errors;
}

/**
 * Maps a 400 validation error's per-field messages onto a react-hook-form
 * instance ("Backend-style 400 errors mapped to fields"). Returns true
 * when field errors were found and applied, so the caller knows whether
 * it still needs to show a top-level message itself.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
): boolean {
  const fields = getErrorFields(error);
  if (!fields) return false;
  for (const [field, message] of Object.entries(fields)) {
    setError(field as Path<T>, { type: "server", message });
  }
  return true;
}

/**
 * Form-kit's name for {@link applyFieldErrors} — same contract, bind it to
 * a react-hook-form `setError` from `onError` to map a 400's per-field
 * messages onto the form. Returns false when the caller still needs to
 * show its own top-level message (no `errors` map on the response).
 */
export const mapServerErrors = applyFieldErrors;
