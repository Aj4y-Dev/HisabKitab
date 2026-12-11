import {
  LayoutDashboard,
  Package,
  FolderTree,
  Boxes,
  Users,
  ReceiptText,
  Truck,
  Warehouse,
  Wallet,
  BarChart3,
  UserCog,
  ScrollText,
  Wallet2,
  PiggyBank,
  Receipt,
  Landmark,
  Target,
  HandCoins,
} from "lucide-react";
import type { IconComponent } from "@/types/common";

export type NavItem = {
  label: string;
  href: (workspaceId: string) => string;
  icon: IconComponent;
  /** Permission-catalog resource key gating this item's visibility — `can(resource, "view")`. Omit for items everyone with workspace access should see (e.g. Overview). */
  resource?: string;
};

export const BUSINESS_NAV: NavItem[] = [
  { label: "Overview", href: (id) => `/dashboard/b/${id}`, icon: LayoutDashboard },
  { label: "Products", href: (id) => `/dashboard/b/${id}/products`, icon: Package, resource: "products" },
  { label: "Categories", href: (id) => `/dashboard/b/${id}/categories`, icon: FolderTree, resource: "categories" },
  { label: "Stock", href: (id) => `/dashboard/b/${id}/stock`, icon: Boxes, resource: "stock" },
  { label: "Customers", href: (id) => `/dashboard/b/${id}/customers`, icon: Users, resource: "customers" },
  { label: "Invoices", href: (id) => `/dashboard/b/${id}/invoices`, icon: ReceiptText, resource: "invoices" },
  { label: "Purchases", href: (id) => `/dashboard/b/${id}/purchases`, icon: Truck, resource: "purchases" },
  { label: "Suppliers", href: (id) => `/dashboard/b/${id}/suppliers`, icon: Warehouse, resource: "suppliers" },
  { label: "Expenses", href: (id) => `/dashboard/b/${id}/expenses`, icon: Wallet, resource: "expenses" },
  { label: "Reports", href: (id) => `/dashboard/b/${id}/reports`, icon: BarChart3, resource: "reports" },
  { label: "Staff", href: (id) => `/dashboard/b/${id}/staff`, icon: UserCog, resource: "staff" },
  { label: "Audit Log", href: (id) => `/dashboard/b/${id}/audit-log`, icon: ScrollText, resource: "staff" },
];

// Business settings live at the account-level settings section (already
// built, workspace-aware via the sidebar's own active-workspace state) —
// not a separate per-workspace route.
export const BUSINESS_SETTINGS_HREF = () => `/dashboard/settings/business`;
export const BUSINESS_SETTINGS_RESOURCE = "settings";

export const FAMILY_NAV: NavItem[] = [
  { label: "Overview", href: (id) => `/dashboard/f/${id}`, icon: LayoutDashboard },
  { label: "Members", href: (id) => `/dashboard/f/${id}/members`, icon: Users },
  { label: "Income", href: (id) => `/dashboard/f/${id}/income`, icon: Wallet2 },
  { label: "Expenses", href: (id) => `/dashboard/f/${id}/expenses`, icon: Receipt },
  { label: "Budgets", href: (id) => `/dashboard/f/${id}/budgets`, icon: PiggyBank },
  { label: "Bills", href: (id) => `/dashboard/f/${id}/bills`, icon: Landmark },
  { label: "Loans", href: (id) => `/dashboard/f/${id}/loans`, icon: HandCoins },
  { label: "Savings Goals", href: (id) => `/dashboard/f/${id}/savings-goals`, icon: Target },
  { label: "Allowances", href: (id) => `/dashboard/f/${id}/allowances`, icon: Wallet },
  { label: "Reports", href: (id) => `/dashboard/f/${id}/reports`, icon: BarChart3 },
];
