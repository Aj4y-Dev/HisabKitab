/**
 * Plain pub/sub, not a React context — react-query's QueryCache/MutationCache
 * `onError` callbacks run outside the React tree (registered once when the
 * QueryClient is constructed), so they can't call a hook. They publish here
 * instead; `GlobalErrorEffects` (mounted once, see query-provider.tsx)
 * subscribes and turns events into UI (the upgrade dialog, the feature-locked
 * overlay, the suspended flag `SuspendedGuard` reads).
 */

export type ApiErrorEvent =
  | {
      code: "PLAN_LIMIT_REACHED";
      resource: string;
      limit: number;
      used: number;
      planExpired: boolean;
    }
  | {
      code: "FEATURE_NOT_IN_PLAN";
      feature: string;
      planExpired: boolean;
    }
  | {
      code: "ACCOUNT_SUSPENDED" | "WORKSPACE_SUSPENDED";
      message: string;
    };

type Listener = (event: ApiErrorEvent) => void;

const listeners = new Set<Listener>();

export function publishApiError(event: ApiErrorEvent): void {
  listeners.forEach((listen) => listen(event));
}

export function subscribeApiErrors(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
