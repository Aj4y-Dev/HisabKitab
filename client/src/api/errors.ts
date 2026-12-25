import Axios, { type AxiosError } from "axios";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

/** The shape every backend error response takes (NestJS HttpException / custom payloads). */
export interface BackendErrorBody {
  statusCode?: number;
  error?: string;
  message?: string | string[];
  errors?: Record<string, string>;
  code?: string;
  // Present alongside specific codes — PLAN_LIMIT_REACHED / FEATURE_NOT_IN_PLAN.
  resource?: string;
  limit?: number;
  used?: number;
  feature?: string;
  planExpired?: boolean;
}

const DEFAULT_FALLBACK = "Something went wrong. Please try again.";

const STATUS_FALLBACK_MESSAGES: Record<number, string> = {
  400: "The request was invalid. Please check your input and try again.",
  401: "Your session has expired. Please sign in again.",
  403: "You do not have permission to perform this action.",
  404: "The requested resource could not be found.",
  408: "The request timed out. Please try again.",
  409: "This action conflicts with the current state. Please refresh and try again.",
  413: "The uploaded data is too large.",
  422: "Please review the highlighted fields and try again.",
  423: "This account is temporarily locked. Please try again later.",
  429: "Too many requests. Please wait a moment and try again.",
  500: "A server error occurred. Please try again shortly.",
  502: "The server is temporarily unavailable. Please try again shortly.",
  503: "This service is temporarily unavailable. Please try again later.",
  504: "The server took too long to respond. Please try again.",
};

/** True when a request was intentionally aborted (unmount, navigation, query cancellation). */
export function isCanceledError(error: unknown): boolean {
  if (Axios.isCancel(error)) return true;
  if (error instanceof DOMException && error.name === "AbortError") return true;
  const code = (error as AxiosError | undefined)?.code;
  return code === "ERR_CANCELED";
}

/** True when the HTTP request timed out before receiving a response. */
export function isTimeoutError(error: unknown): boolean {
  const code = (error as AxiosError | undefined)?.code;
  return code === "ECONNABORTED" || code === "ETIMEDOUT";
}

/** True when no HTTP response was received (offline, DNS/TLS error, server down, CORS blocked). */
export function isNetworkError(error: unknown): boolean {
  if (isCanceledError(error) || isTimeoutError(error)) return false;
  if (!Axios.isAxiosError(error)) return false;
  return !error.response;
}

/**
 * Determines whether React Query should automatically retry a failed query.
 * Never retries aborted requests or 4xx client errors (auth, validation, RBAC, not found).
 * Retries transient network errors, timeouts, and 5xx server failures (excluding 501).
 */
export function isRetryableError(error: unknown): boolean {
  if (isCanceledError(error)) return false;
  if (isNetworkError(error) || isTimeoutError(error)) return true;
  const status = getErrorStatus(error);
  if (status === undefined) return false;
  if (status >= 400 && status < 500) return false;
  if (status === 501) return false;
  return status >= 500;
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

/** Returns all backend error messages as a normalized non-empty array. */
export function getErrorMessages(error: unknown): string[] {
  const body = getErrorBody(error);
  if (body?.message) {
    const list = Array.isArray(body.message) ? body.message : [body.message];
    const cleaned = list.map((m) => m?.trim()).filter((m): m is string => Boolean(m));
    if (cleaned.length > 0) return cleaned;
  }
  if (body?.errors) {
    const fieldMsgs = Object.values(body.errors)
      .map((m) => m?.trim())
      .filter((m): m is string => Boolean(m));
    if (fieldMsgs.length > 0) return fieldMsgs;
  }
  return [];
}

export function getErrorMessage(
  error: unknown,
  fallback = DEFAULT_FALLBACK,
): string {
  if (isCanceledError(error)) {
    return "Request was cancelled.";
  }
  if (isTimeoutError(error)) {
    return "The request timed out. Please check your connection and try again.";
  }
  if (isNetworkError(error)) {
    return "Unable to reach the server. Please check your internet connection and try again.";
  }

  const messages = getErrorMessages(error);
  if (messages.length > 0) {
    return messages[0];
  }

  const status = getErrorStatus(error);
  if (status && STATUS_FALLBACK_MESSAGES[status]) {
    return fallback !== DEFAULT_FALLBACK ? fallback : STATUS_FALLBACK_MESSAGES[status];
  }

  if (error instanceof Error && error.message && !Axios.isAxiosError(error)) {
    return error.message;
  }

  return fallback || (status ? STATUS_FALLBACK_MESSAGES[status] : undefined) || DEFAULT_FALLBACK;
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
  if (!fields || Object.keys(fields).length === 0) return false;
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
