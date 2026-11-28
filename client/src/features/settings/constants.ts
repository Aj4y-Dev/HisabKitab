import {
  User,
  Lock,
  History,
  Store,
  CreditCard,
  Users,
  Bell,
  Palette,
  LogIn,
  LogOut,
  KeyRound,
  UserCog,
  Ban,
  ShieldCheck,
  ShieldQuestion,
  ShieldAlert,
} from "lucide-react";
import type {
  ActivityActionType,
  ActivityStatus,
  SettingsNavGroup,
} from "./types";

export const SETTINGS_NAV_GROUPS: SettingsNavGroup[] = [
  {
    label: "Account",
    items: [
      { label: "Profile", href: "/dashboard/settings/profile", icon: User },
      { label: "Security", href: "/dashboard/settings/security", icon: Lock },
      {
        label: "Activity Log",
        href: "/dashboard/settings/activity",
        icon: History,
      },
    ],
  },
  {
    label: "Shop",
    items: [
      { label: "Business", href: "/dashboard/settings/business", icon: Store },
      {
        label: "Billing & Plan",
        href: "/dashboard/settings/billing",
        icon: CreditCard,
      },
      {
        label: "Team & Roles",
        href: "/dashboard/settings/team",
        icon: Users,
      },
    ],
  },
  {
    label: "Preferences",
    items: [
      {
        label: "Notifications",
        href: "/dashboard/settings/notifications",
        icon: Bell,
      },
      {
        label: "Appearance",
        href: "/dashboard/settings/appearance",
        icon: Palette,
      },
    ],
  },
];

export const CURRENCIES = ["NPR", "USD", "INR"] as const;

export const BUSINESS_TYPES = [
  "Retail / Grocery",
  "Restaurant / Cafe",
  "Pharmacy",
  "Electronics",
  "Clothing & Apparel",
  "Hardware",
  "Other",
] as const;

export const LANGUAGES = ["English", "नेपाली"] as const;

export const TIMEZONES = [
  { value: "Asia/Kathmandu", label: "Kathmandu (GMT+5:45)" },
  { value: "Asia/Kolkata", label: "Kolkata (GMT+5:30)" },
  { value: "Asia/Dubai", label: "Dubai (GMT+4:00)" },
  { value: "UTC", label: "UTC" },
] as const;

export const ACCENT_COLORS = [
  { value: "steel-blue", label: "Steel blue", hex: "#2e5a8f", fg: "#ffffff" },
  { value: "marigold", label: "Marigold", hex: "#f5a623", fg: "#1f2937" },
  { value: "emerald", label: "Emerald", hex: "#15803d", fg: "#ffffff" },
  { value: "navy", label: "Navy", hex: "#1e3a5f", fg: "#ffffff" },
] as const;

export const ACTIVITY_DATE_RANGES = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all", label: "All time" },
] as const;

export const ACTIVITY_ACTION_META: Record<
  ActivityActionType,
  { label: string; icon: typeof LogIn }
> = {
  "sign-in": { label: "Signed in", icon: LogIn },
  "sign-out": { label: "Signed out", icon: LogOut },
  "password-change": { label: "Password changed", icon: KeyRound },
  "profile-update": { label: "Profile updated", icon: UserCog },
  "failed-attempt": { label: "Failed sign-in attempt", icon: Ban },
};

export const ACTIVITY_STATUS_META: Record<
  ActivityStatus,
  {
    label: string;
    icon: typeof ShieldCheck;
    badgeVariant: "success" | "warning" | "destructive";
  }
> = {
  trusted: { label: "Trusted", icon: ShieldCheck, badgeVariant: "success" },
  new: { label: "New device", icon: ShieldQuestion, badgeVariant: "warning" },
  suspicious: {
    label: "Suspicious",
    icon: ShieldAlert,
    badgeVariant: "destructive",
  },
};
