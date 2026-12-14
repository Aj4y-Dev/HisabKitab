/**
 * Mock data for the Settings area. Every value here stands in for a real
 * API response — swap each export for a fetch/server action against the
 * matching backend endpoint when it's ready. Kept in one file on purpose.
 */
import type {
  AppearancePrefs,
  NotificationMatrix,
  Profile,
} from "./types";

export const MOCK_PROFILE: Profile = {
  name: "Ramesh Shrestha",
  email: "ramesh@example.com",
  emailVerified: true,
  phone: "9801234567",
  language: "English",
  timezone: "Asia/Kathmandu",
  avatarUrl: null,
};

export const MOCK_NOTIFICATIONS: NotificationMatrix = {
  newOrder: { email: true, sms: false, push: true },
  lowStock: { email: true, sms: false, push: true },
  paymentReceived: { email: true, sms: true, push: true },
  newCustomer: { email: false, sms: false, push: true },
  securityAlerts: { email: true, sms: true, push: true },
};

export const MOCK_APPEARANCE: AppearancePrefs = {
  accentColor: "steel-blue",
  density: "comfortable",
  sidebarDefault: "expanded",
};
