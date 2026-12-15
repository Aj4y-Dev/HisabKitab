import {
  LayoutDashboard,
  Users,
  Building2,
  CreditCard,
  Layers,
  Receipt,
  ShieldCheck,
  ScrollText,
  ServerCog,
} from "lucide-react";
import type { IconComponent } from "@/types/common";

export type AdminNavItem = {
  label: string;
  href: string;
  icon: IconComponent;
  /** Permission resource this item needs ANY action on to show at all — see features/admin-permissions. */
  resource: string | null;
};

export type AdminNavSection = {
  label: string;
  items: AdminNavItem[];
};

/**
 * Grouped sidebar sections — a section header itself is hidden once
 * every item inside it is hidden for the current role (see
 * admin-sidebar.tsx), so a role with nothing in "Billing" never sees an
 * empty "Billing" heading.
 */
export const ADMIN_NAV: AdminNavSection[] = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", href: "/admin", icon: LayoutDashboard, resource: "dashboard" }],
  },
  {
    label: "Users",
    items: [
      { label: "Accounts", href: "/admin/accounts", icon: Users, resource: "accounts" },
      { label: "Workspaces", href: "/admin/workspaces", icon: Building2, resource: "workspaces" },
    ],
  },
  {
    label: "Billing",
    items: [
      { label: "Subscriptions", href: "/admin/subscriptions", icon: CreditCard, resource: "subscriptions" },
      { label: "Plans", href: "/admin/plans", icon: Layers, resource: "plans" },
      { label: "Payments", href: "/admin/payments", icon: Receipt, resource: "payments" },
    ],
  },
  {
    label: "Platform",
    items: [
      { label: "Admins", href: "/admin/admins", icon: ShieldCheck, resource: "admins" },
      { label: "Audit Log", href: "/admin/audit", icon: ScrollText, resource: "audit" },
      { label: "System", href: "/admin/system", icon: ServerCog, resource: "system" },
    ],
  },
];
