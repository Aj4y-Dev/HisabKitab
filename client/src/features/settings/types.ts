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
