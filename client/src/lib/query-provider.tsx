"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { getErrorBody, getErrorCode, isCanceledError, isRetryableError } from "@/api/errors";
import { publishApiError } from "@/lib/api-error-bus";
import GlobalErrorEffects from "@/components/ui/global-error-effects";

/**
 * One place every generated hook's errors pass through on their way out —
 * translates PLAN_LIMIT_REACHED / FEATURE_NOT_IN_PLAN / *_SUSPENDED codes
 * into the error bus, so GlobalErrorEffects can react without any page
 * wiring it up itself.
 */
function reportToErrorBus(error: unknown): void {
  if (isCanceledError(error)) return;
  const code = getErrorCode(error);
  if (!code) return;
  const body = getErrorBody(error);

  if (code === "PLAN_LIMIT_REACHED") {
    publishApiError({
      code,
      resource: body?.resource ?? "",
      limit: body?.limit ?? 0,
      used: body?.used ?? 0,
      planExpired: body?.planExpired ?? false,
    });
  } else if (code === "FEATURE_NOT_IN_PLAN") {
    publishApiError({
      code,
      feature: body?.feature ?? "",
      planExpired: body?.planExpired ?? false,
    });
  } else if (code === "ACCOUNT_SUSPENDED" || code === "WORKSPACE_SUSPENDED") {
    publishApiError({
      code,
      message: Array.isArray(body?.message) ? (body.message[0] ?? "") : (body?.message ?? ""),
    });
  }
}

/**
 * One QueryClient per browser session (useState, not a module-level
 * singleton) — avoids leaking cached data between users on the server
 * if this were ever rendered there, and avoids recreating it on every
 * re-render on the client.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: (failureCount, error) => failureCount < 2 && isRetryableError(error),
            retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
            refetchOnWindowFocus: false,
          },
          mutations: {
            // Never auto-retry non-idempotent mutations (POST/PATCH/DELETE).
            retry: false,
          },
        },
        queryCache: new QueryCache({ onError: reportToErrorBus }),
        mutationCache: new MutationCache({ onError: reportToErrorBus }),
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <GlobalErrorEffects>{children}</GlobalErrorEffects>
      {process.env.NODE_ENV !== "production" && (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
      )}
    </QueryClientProvider>
  );
}
