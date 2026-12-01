import Axios, { type AxiosError, type AxiosRequestConfig } from "axios";

const ACCESS_TOKEN_KEY = "hisabkitab-access-token";

/**
 * The single axios instance every orval-generated hook calls through
 * (see orval.config.ts's `override.mutator`). MSW intercepts requests
 * at the network layer (fetch/XHR), so this same instance is used
 * whether mocking is on or off — nothing page-level ever needs to know
 * which one is active.
 */
export const AXIOS_INSTANCE = Axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  withCredentials: true, // the refresh token lives in an httpOnly cookie
});

function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
  else window.localStorage.removeItem(ACCESS_TOKEN_KEY);
}

AXIOS_INSTANCE.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

// A single in-flight refresh is shared by every request that hits a 401
// at the same time, instead of each firing its own /auth/refresh call.
let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  refreshPromise ??= Axios.post<{ accessToken: string }>(
    "/auth/refresh",
    {},
    { baseURL: process.env.NEXT_PUBLIC_API_URL, withCredentials: true },
  )
    .then((res) => {
      setStoredToken(res.data.accessToken);
      return res.data.accessToken;
    })
    .catch(() => {
      setStoredToken(null);
      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

AXIOS_INSTANCE.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
    const isAuthRoute =
      original?.url?.includes("/auth/login") ||
      original?.url?.includes("/auth/refresh");

    if (error.response?.status === 401 && original && !original._retried && !isAuthRoute) {
      original._retried = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        return AXIOS_INSTANCE(original);
      }
      if (typeof window !== "undefined") {
        window.location.href = "/login";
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
