import type { ActivityEvent } from "./types";

export type PasswordStrength = "empty" | "weak" | "fair" | "strong";

/** Simple heuristic strength score — length + character variety. */
export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) return "empty";
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return "weak";
  if (score <= 3) return "fair";
  return "strong";
}

export function formatActivityDateHeading(dateStr: string) {
  const date = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, yesterday)) return "Yesterday";

  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function isWithinDateRange(
  dateStr: string,
  range: "7d" | "30d" | "90d" | "all",
) {
  if (range === "all") return true;
  const date = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round(
    (today.getTime() - date.getTime()) / (1000 * 60 * 60 * 24),
  );
  const limit = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return diffDays >= 0 && diffDays <= limit;
}

/** Generates a mock event timestamp a given number of hours before now. */
export function timestampHoursAgo(hours: number): { date: string; time: string } {
  const d = new Date(Date.now() - hours * 60 * 60 * 1000);
  return {
    date: d.toISOString().slice(0, 10),
    time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
  };
}

export function exportActivityToCsv(events: ActivityEvent[]) {
  const header = [
    "Date",
    "Time",
    "Action",
    "Status",
    "Device",
    "Browser",
    "Location",
    "IP",
  ];
  const rows = events.map((e) => [
    e.date,
    e.time,
    e.action,
    e.status,
    e.device,
    e.browser,
    e.location,
    e.ip,
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "activity-log.csv";
  link.click();
  URL.revokeObjectURL(url);
}
