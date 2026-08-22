import type { LucideIcon } from "lucide-react";

/**
 * Shared icon component type — matches the actual prop signature
 * exposed by lucide-react icons (size, className, strokeWidth, color, etc).
 */
export type IconComponent = LucideIcon;

/**
 * Color tone used for icon backgrounds/foregrounds across stat cards
 * and similar UI elements.
 */
export type Tone = "blue" | "green" | "red" | "marigold";

/**
 * Direction of a trend indicator (e.g. used with ArrowUpRight / ArrowDownRight).
 */
export type TrendDirection = "up" | "down";
