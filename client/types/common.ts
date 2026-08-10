import type { ComponentType } from "react";

/**
 * Common icon component type used across all features.
 * Compatible with lucide-react icon components.
 */
export type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

/**
 * Shared payment status used across sales, purchases, suppliers, expenses.
 */
export type PaymentStatus = "paid" | "partial" | "due" | "pending";

/**
 * Shared payment method used across sales, expenses, and other features.
 */
export type PaymentMethod =
  | "cash"
  | "bank"
  | "esewa"
  | "khalti"
  | "fonepay"
  | "khata"
  | "digital";

/**
 * Shared recurring schedule type used across expenses and reminders.
 */
export type Recurring = "none" | "daily" | "weekly" | "monthly" | "yearly";

/**
 * Shared trend direction for stat cards.
 */
export type TrendDirection = "up" | "down";

/**
 * Tone variants used across status badges and stat cards.
 */
export type Tone =
  | "neutral"
  | "green"
  | "marigold"
  | "red"
  | "blue";
