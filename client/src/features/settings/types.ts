import type { LucideIcon } from "lucide-react";

export type SettingsNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export type SettingsNavGroup = {
  label: string;
  items: SettingsNavItem[];
};

export type Profile = {
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  language: string;
  timezone: string;
  avatarUrl: string | null;
};

export type Business = {
  shopName: string;
  logoUrl: string | null;
  businessType: string;
  panVatNumber: string;
  address: string;
  phone: string;
  email: string;
  currency: string;
  taxEnabled: boolean;
  taxRate: string;
  invoicePrefix: string;
};

export type SecuritySession = {
  id: string;
  device: string;
  browser: string;
  location: string;
  lastActive: string;
  isCurrentDevice: boolean;
};

export type TwoFactorStatus = "enabled" | "disabled";

export type ActivityActionType =
  | "sign-in"
  | "sign-out"
  | "password-change"
  | "profile-update"
  | "failed-attempt";

export type ActivityDeviceType = "desktop" | "mobile" | "tablet";

export type ActivityStatus = "trusted" | "new" | "suspicious";

export type ActivityEvent = {
  id: string;
  action: ActivityActionType;
  device: string;
  deviceType: ActivityDeviceType;
  browser: string;
  ip: string;
  location: string;
  date: string; // ISO yyyy-mm-dd
  time: string;
  status: ActivityStatus;
  /** True once the user has responded to a "new"/"suspicious" event. */
  reviewed: boolean;
};

export type NotificationChannel = "email" | "sms" | "push";

export type NotificationEventKey =
  | "newOrder"
  | "lowStock"
  | "paymentReceived"
  | "newCustomer"
  | "securityAlerts";

export type NotificationMatrix = Record<
  NotificationEventKey,
  Record<NotificationChannel, boolean>
>;

export type ThemePreference = "light" | "dark" | "system";

export type Density = "comfortable" | "compact";

export type SidebarDefault = "expanded" | "collapsed";

export type AppearancePrefs = {
  accentColor: string;
  density: Density;
  sidebarDefault: SidebarDefault;
};
