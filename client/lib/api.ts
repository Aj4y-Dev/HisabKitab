const API_URL = process.env.NEXT_PUBLIC_API_URL;

export async function apiFetch(path: string, options: RequestInit = {}) {
  return fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include", // needed if backend sets cookies (refresh token etc.)
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
}
