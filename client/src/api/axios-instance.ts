import Axios, { type AxiosError, type AxiosRequestConfig } from "axios";

const ACCESS_TOKEN_KEY = "hisabkitab-access-token";
// Admin (`/admin/v1/...`) is a fully separate identity system from
// tenant auth (own platform_admins/admin_sessions tables on the real
// backend — see docs/admin-overview.md) sharing this same app/instance,
// so it gets its own token storage key rather than overwriting the
// tenant session a browser tab might also be logged into.
const ADMIN_ACCESS_TOKEN_KEY = "hisabkitab-admin-access-token";

function isAdminUrl(url: string | undefined): boolean {
  return !!url?.includes("/admin/v1/");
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

AXIOS_INSTANCE.interceptors.request.use((config) => {
  const token = getStoredToken(config.url);
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

// A single in-flight refresh is shared by every request that hits a 401
// at the same time, instead of each firing its own /auth/refresh call —
// tracked separately per identity so a tenant 401 and an admin 401
// in-flight at once don't share (and clobber) one refresh promise.
let refreshPromise: Promise<string | null> | null = null;
let adminRefreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(admin: boolean): Promise<string | null> {
  const url = admin ? "/admin/v1/auth/refresh" : "/auth/refresh";
  const inFlight = admin ? adminRefreshPromise : refreshPromise;
  const promise =
    inFlight ??
    Axios.post<{ accessToken: string }>(
      url,
      {},
      { baseURL: process.env.NEXT_PUBLIC_API_URL, withCredentials: true },
    )
      .then((res) => {
        setStoredToken(res.data.accessToken, admin);
        return res.data.accessToken;
      })
      .catch(() => {
        setStoredToken(null, admin);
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
    const isAuthRoute =
      original?.url?.includes("/auth/login") ||
      original?.url?.includes("/auth/refresh") ||
      original?.url?.includes("/auth/verify-mfa") ||
      original?.url?.includes("/auth/setup-mfa");

    if (error.response?.status === 401 && original && !original._retried && !isAuthRoute) {
      original._retried = true;
      const newToken = await refreshAccessToken(admin);
      if (newToken) {
        return AXIOS_INSTANCE(original);
      }
      if (typeof window !== "undefined") {
        window.location.href = admin ? "/admin/login" : "/login";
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
    signal: controller.signal,
  }).then(({ data }) => data);

  // @ts-expect-error — orval's generated hooks read this to support
  // React Query's query-cancellation contract.
  promise.cancel = () => controller.abort();

  return promise;
};

export type ErrorType<Error> = AxiosError<Error>;
export type BodyType<BodyData> = BodyData;
