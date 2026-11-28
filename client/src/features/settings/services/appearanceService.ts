import { mockRequest } from "./mockRequest";
import type { AppearancePrefs } from "../types";

/**
 * TODO(api): PATCH /api/account/appearance
 * Request body: Partial<AppearancePrefs> (accentColor, density,
 *   sidebarDefault). Theme (light/dark/system) is intentionally excluded —
 *   it's treated as a pure client-side/localStorage preference, not synced
 *   server-side, matching how ThemeProvider already works.
 * Response: 200 with the full updated AppearancePrefs object.
 * Errors: 401 unauthenticated.
 */
export function updateAppearancePrefs(
  prefs: AppearancePrefs,
): Promise<AppearancePrefs> {
  return mockRequest(prefs, { failRate: 0.1, delay: 400 });
}
