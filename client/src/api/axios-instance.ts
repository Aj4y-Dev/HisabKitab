import Axios, { AxiosHeaders, type AxiosError, type AxiosRequestConfig } from "axios";

export const ADMIN_API_PREFIX = "/api/admin/v1";

const ACCESS_TOKEN_KEY = "hisabkitab-access-token";
const USER_STORAGE_KEY = "hisabkitab-user";

// Admin (`/api/admin/v1/...`) is a fully separate identity system from
// tenant auth (own platform_admins/admin_sessions tables on the real
// backend — see docs/admin-overview.md) sharing this same app/instance,
// so it gets its own token storage key rather than overwriting the
// tenant session a browser tab might also be logged into.
const ADMIN_ACCESS_TOKEN_KEY = "hisabkitab-admin-access-token";
const ADMIN_PROFILE_STORAGE_KEY = "hisabkitab-admin-profile";

const DEFAULT_TIMEOUT_MS = 30_000;

function isAdminUrl(url: string | undefined): boolean {
  return !!url?.includes(`${ADMIN_API_PREFIX}/`);
}

function isAuthFlowUrl(url: string | undefined): boolean {
  if (!url) return false;
  return (
    url.includes("/auth/login") ||
    url.includes("/auth/refresh") ||
    url.includes("/auth/logout") ||
    url.includes("/auth/register") ||
    url.includes("/auth/verify-otp") ||
    url.includes("/auth/resend-otp") ||
    url.includes("/auth/choose-plan") ||
    url.includes("/auth/set-password") ||
    url.includes("/auth/forgot-password") ||
    url.includes("/auth/reset-password") ||
    url.includes("/auth/verify-mfa") ||
    url.includes("/auth/setup-mfa") ||
    url.includes("/admins/accept-invite")
  );
}

function isOnPublicAuthPage(pathname: string, admin: boolean): boolean {
  if (admin) {
    return (
      pathname.startsWith("/admin/login") ||
      pathname.startsWith("/admin/mfa") ||
      pathname.startsWith("/admin/invite")
    );
  }
  return (
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/invite")
  );
}

/**
 * The single axios instance every orval-generated hook (tenant or
 * admin) calls through (see orval.config.ts's `override.mutator`). MSW
 * intercepts requests at the network layer (fetch/XHR), so this same
 * instance is used whether mocking is on or off — nothing page-level
 * ever needs to know which one is active.
 */
export const AXIOS_INSTANCE = Axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  withCredentials: true, // the refresh token lives in an httpOnly cookie
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    Accept: "application/json",
  },
});

function getStoredToken(url: string | undefined): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(isAdminUrl(url) ? ADMIN_ACCESS_TOKEN_KEY : ACCESS_TOKEN_KEY);
}

function setStoredToken(token: string | null, admin: boolean): void {
  if (typeof window === "undefined") return;
  const key = admin ? ADMIN_ACCESS_TOKEN_KEY : ACCESS_TOKEN_KEY;
  if (token) window.localStorage.setItem(key, token);
  else window.localStorage.removeItem(key);
}

function clearStoredSession(admin: boolean): void {
  if (typeof window === "undefined") return;
  if (admin) {
    window.localStorage.removeItem(ADMIN_ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(ADMIN_PROFILE_STORAGE_KEY);
  } else {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(USER_STORAGE_KEY);
  }
}

AXIOS_INSTANCE.interceptors.request.use((config) => {
  // Respect an explicit Authorization header supplied by the caller
  // (e.g. pending MFA token during admin setup-mfa / verify-mfa) so a
  // stale session token in localStorage never overwrites it.
  const headers = AxiosHeaders.from(config.headers);
  if (!headers.has("Authorization")) {
    const token = getStoredToken(config.url);
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }
  config.headers = headers;
  return config;
});

// A single in-flight refresh is shared by every request that hits a 401
// at the same time, instead of each firing its own /auth/refresh call —
// tracked separately per identity so a tenant 401 and an admin 401
// in-flight at once don't share (and clobber) one refresh promise.
let refreshPromise: Promise<string | null> | null = null;
let adminRefreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(admin: boolean): Promise<string | null> {
  const url = admin ? `${ADMIN_API_PREFIX}/auth/refresh` : "/auth/refresh";
  const inFlight = admin ? adminRefreshPromise : refreshPromise;
  const promise =
    inFlight ??
    Axios.post<{ accessToken: string }>(
      url,
      {},
      {
        baseURL: process.env.NEXT_PUBLIC_API_URL,
        withCredentials: true,
        timeout: DEFAULT_TIMEOUT_MS,
      },
    )
      .then((res) => {
        const nextToken = res.data?.accessToken;
        if (!nextToken) {
          clearStoredSession(admin);
          return null;
        }
        setStoredToken(nextToken, admin);
        return nextToken;
      })
      .catch(() => {
        clearStoredSession(admin);
        return null;
      })
      .finally(() => {
        if (admin) adminRefreshPromise = null;
        else refreshPromise = null;
      });
  if (admin) adminRefreshPromise = promise;
  else refreshPromise = promise;
  return promise;
}

AXIOS_INSTANCE.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
    const admin = isAdminUrl(original?.url);

    if (
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !isAuthFlowUrl(original.url)
    ) {
      original._retried = true;
      const newToken = await refreshAccessToken(admin);
      if (newToken) {
        const headers = AxiosHeaders.from(original.headers as AxiosHeaders | undefined);
        headers.set("Authorization", `Bearer ${newToken}`);
        original.headers = headers;
        return AXIOS_INSTANCE(original);
      }
      if (typeof window !== "undefined") {
        const { pathname, search } = window.location;
        if (!isOnPublicAuthPage(pathname, admin)) {
          if (admin) {
            window.location.href = "/admin/login";
          } else {
            const redirectTarget = encodeURIComponent(`${pathname}${search}`);
            window.location.href = `/login?redirect=${redirectTarget}`;
          }
        }
      }
    }

    return Promise.reject(error);
  },
);

/**
 * The mutator orval's react-query generator calls for every request.
 * Attaches a `cancel()` method to the returned promise so React Query
 * can abort an in-flight request on unmount/refetch.
 */
export const customInstance = <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => {
  const controller = new AbortController();
  const promise = AXIOS_INSTANCE({
    ...config,
    ...options,
    signal: options?.signal ?? config.signal ?? controller.signal,
  }).then(({ data }) => data);

  // @ts-expect-error — orval's generated hooks read this to support
  // React Query's query-cancellation contract.
  promise.cancel = () => controller.abort();

  return promise;
};

export type ErrorType<Error> = AxiosError<Error>;
export type BodyType<BodyData> = BodyData;
