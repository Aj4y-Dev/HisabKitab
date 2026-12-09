/**
 * Shared formatting and date utilities.
 * Extracted from duplicated implementations across 6+ feature pages.
 */

/** Format a number as Nepali Rupees: Rs. 1,23,456 */
export function formatNPR(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

/**
 * Precise NPR formatting for new pages (orval/mock-backed): Nepali
 * (lakh/crore) grouping, always 2 decimals — "Rs 1,23,456.00". Totals
 * computed client-side (e.g. an invoice preview before the server
 * confirms it) should always go through this so they're visibly the
 * same shape as what the server will eventually return.
 */
export function formatMoney(amount: number): string {
  return `Rs ${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Format a number as compact NPR: Rs. 2.4L, Rs. 45K */
export function formatCompactNPR(amount: number): string {
  if (amount >= 100000) return `Rs. ${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `Rs. ${(amount / 1000).toFixed(0)}K`;
  return `Rs. ${amount}`;
}

/** Format an ISO date string as a readable label: "15 Jul, 2026" */
export function formatDateLabel(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Get ISO date string (yyyy-mm-dd) from a Date object */
export function isoDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

/** Get an ISO date string for a date N days from now */
export function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

/** Get today's ISO date string */
export function todayISO(): string {
  return isoDate(new Date());
}

/**
 * Whole days from now until `iso` (negative if already past). Extracted
 * to its own function rather than calling Date.now() inline in a
 * component's render body — react-hooks/purity flags a direct
 * Date.now()/Math.random() call reachable from render.
 */
export function daysUntil(iso: string): number {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000));
}

/** Get initials from a full name: "Sita Sharma" → "SS" */
export function initials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Nepali government fiscal year containing `date`, approximated in
 * Gregorian terms as Shrawan 1 -> next Ashadh end (16 Jul -> 15 Jul).
 */
export function fiscalYearRange(date: Date): { from: Date; to: Date } {
  const fyStartYear =
    date.getMonth() > 6 || (date.getMonth() === 6 && date.getDate() >= 16)
      ? date.getFullYear()
      : date.getFullYear() - 1;
  return {
    from: new Date(fyStartYear, 6, 16),
    to: new Date(fyStartYear + 1, 6, 15),
  };
}

/** Format seconds as "m:ss" for countdown timers */
export function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
