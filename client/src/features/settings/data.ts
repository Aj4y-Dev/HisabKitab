/**
 * Mock data for the Settings area. Every value here stands in for a real
 * API response — swap each export for a fetch/server action against the
 * matching backend endpoint when it's ready. Kept in one file on purpose.
 */
import type {
  ActivityEvent,
  AppearancePrefs,
  Business,
  NotificationMatrix,
  Profile,
  SecuritySession,
  TwoFactorStatus,
} from "./types";
import { timestampHoursAgo } from "./utils";

export const MOCK_PROFILE: Profile = {
  name: "Ramesh Shrestha",
  email: "ramesh@example.com",
  emailVerified: true,
  phone: "9801234567",
  language: "English",
  timezone: "Asia/Kathmandu",
  avatarUrl: null,
};

export const MOCK_BUSINESS: Business = {
  shopName: "Shrestha Kirana Pasal",
  logoUrl: null,
  businessType: "Retail / Grocery",
  panVatNumber: "",
  address: "Putalisadak, Kathmandu",
  phone: "014123456",
  email: "shop@shresthakirana.com",
  currency: "NPR",
  taxEnabled: false,
  taxRate: "13",
  invoicePrefix: "INV",
};

export const MOCK_TWO_FACTOR_STATUS: TwoFactorStatus = "disabled";

export const MOCK_SESSIONS: SecuritySession[] = [
  {
    id: "1",
    device: "Windows 11 PC",
    browser: "Chrome 128",
    location: "Kathmandu, Nepal",
    lastActive: "Active now",
    isCurrentDevice: true,
  },
  {
    id: "2",
    device: "iPhone 14",
    browser: "Safari",
    location: "Kathmandu, Nepal",
    lastActive: "Yesterday, 9:05 AM",
    isCurrentDevice: false,
  },
  {
    id: "3",
    device: "Unknown device",
    browser: "Chrome on Android",
    location: "Frankfurt, Germany",
    lastActive: "2 days ago, 4:48 PM",
    isCurrentDevice: false,
  },
];

export const MOCK_ACTIVITY_EVENTS: ActivityEvent[] = [
  {
    id: "1",
    action: "sign-in",
    device: "Windows 11 PC",
    deviceType: "desktop",
    browser: "Chrome on Windows 11",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    ...timestampHoursAgo(2),
    status: "trusted",
    reviewed: true,
  },
  {
    id: "2",
    action: "failed-attempt",
    device: "Unknown device",
    deviceType: "mobile",
    browser: "Chrome on Android",
    ip: "185.220.101.7",
    location: "Frankfurt, Germany",
    ...timestampHoursAgo(4),
    status: "suspicious",
    reviewed: false,
  },
  {
    id: "3",
    action: "sign-in",
    device: "iPhone 14",
    deviceType: "mobile",
    browser: "Safari on iPhone",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    ...timestampHoursAgo(26),
    status: "trusted",
    reviewed: true,
  },
  {
    id: "4",
    action: "sign-in",
    device: "Unknown device",
    deviceType: "desktop",
    browser: "Edge on Windows 11",
    ip: "27.34.65.201",
    location: "Pokhara, Nepal",
    ...timestampHoursAgo(48),
    status: "new",
    reviewed: false,
  },
  {
    id: "5",
    action: "password-change",
    device: "Windows 11 PC",
    deviceType: "desktop",
    browser: "Chrome on Windows 11",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    ...timestampHoursAgo(47),
    status: "trusted",
    reviewed: true,
  },
  {
    id: "6",
    action: "profile-update",
    device: "Windows 11 PC",
    deviceType: "desktop",
    browser: "Chrome on Windows 11",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    ...timestampHoursAgo(72),
    status: "trusted",
    reviewed: true,
  },
  {
    id: "7",
    action: "sign-out",
    device: "iPhone 14",
    deviceType: "mobile",
    browser: "Safari on iPhone",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    ...timestampHoursAgo(120),
    status: "trusted",
    reviewed: true,
  },
];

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
