"use client";

import { useMemo, useState, type ComponentType } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Laptop,
  Smartphone,
  MapPin,
  LogIn,
  LogOut,
  KeyRound,
  UserCog,
  Ban,
  ListFilter,
} from "lucide-react";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type ActionType =
  | "sign-in"
  | "sign-out"
  | "password-change"
  | "profile-update"
  | "failed-attempt";

type DeviceType = "desktop" | "mobile" | "tablet";

type Status = "trusted" | "new" | "suspicious";

type SecurityEvent = {
  id: string;
  action: ActionType;
  device: string; // "Chrome on Windows 11"
  deviceType: DeviceType;
  ip: string;
  location: string; // "Kathmandu, Nepal"
  date: string; // "2026-07-31"
  time: string; // "6:12 PM"
  status: Status;
};

const SECURITY_EVENTS: SecurityEvent[] = [
  {
    id: "1",
    action: "sign-in",
    device: "Chrome on Windows 11",
    deviceType: "desktop",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    date: "2026-07-31",
    time: "6:12 PM",
    status: "trusted",
  },
  {
    id: "2",
    action: "failed-attempt",
    device: "Chrome on Android",
    deviceType: "mobile",
    ip: "185.220.101.7",
    location: "Frankfurt, Germany",
    date: "2026-07-31",
    time: "4:48 PM",
    status: "suspicious",
  },
  {
    id: "3",
    action: "sign-in",
    device: "Safari on iPhone",
    deviceType: "mobile",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    date: "2026-07-30",
    time: "9:05 AM",
    status: "trusted",
  },
  {
    id: "4",
    action: "sign-in",
    device: "Edge on Windows 11",
    deviceType: "desktop",
    ip: "27.34.65.201",
    location: "Pokhara, Nepal",
    date: "2026-07-29",
    time: "11:20 PM",
    status: "new",
  },
  {
    id: "5",
    action: "password-change",
    device: "Chrome on Windows 11",
    deviceType: "desktop",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    date: "2026-07-29",
    time: "11:22 PM",
    status: "trusted",
  },
  {
    id: "6",
    action: "profile-update",
    device: "Chrome on Windows 11",
    deviceType: "desktop",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    date: "2026-07-28",
    time: "2:15 PM",
    status: "trusted",
  },
  {
    id: "7",
    action: "sign-out",
    device: "Safari on iPhone",
    deviceType: "mobile",
    ip: "103.90.22.14",
    location: "Kathmandu, Nepal",
    date: "2026-07-27",
    time: "8:40 PM",
    status: "trusted",
  },
];

const ACTION_META: Record<ActionType, { label: string; icon: IconComponent }> =
  {
    "sign-in": { label: "Signed in", icon: LogIn },
    "sign-out": { label: "Signed out", icon: LogOut },
    "password-change": { label: "Password changed", icon: KeyRound },
    "profile-update": { label: "Profile updated", icon: UserCog },
    "failed-attempt": { label: "Failed sign-in attempt", icon: Ban },
  };

type StatusMeta = {
  label: string;
  icon: IconComponent;
  tone: "green" | "marigold" | "red";
};

const STATUS_META: Record<Status, StatusMeta> = {
  trusted: { label: "Trusted", icon: ShieldCheck, tone: "green" },
  new: { label: "New device", icon: ShieldQuestion, tone: "marigold" },
  suspicious: { label: "Suspicious", icon: ShieldAlert, tone: "red" },
};

const TONE_CLASSES: Record<StatusMeta["tone"], string> = {
  green:
    "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  marigold:
    "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
  red: "bg-red-50 dark:bg-red-500/15 text-red-500 dark:text-red-400",
};

type FilterOption = { value: "all" | Status; label: string };

const FILTERS: FilterOption[] = [
  { value: "all", label: "All" },
  { value: "trusted", label: "Trusted" },
  { value: "new", label: "New devices" },
  { value: "suspicious", label: "Suspicious" },
];

function formatDateHeading(dateStr: string) {
  const date = new Date(dateStr + "T00:00:00");
  const today = new Date("2026-07-31T00:00:00");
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

export default function SecurityActivityPage() {
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const flaggedEvents = useMemo(
    () =>
      SECURITY_EVENTS.filter(
        (e) => e.status !== "trusted" && !dismissed.has(e.id),
      ),
    [dismissed],
  );

  const filtered = useMemo(
    () =>
      SECURITY_EVENTS.filter((e) => filter === "all" || e.status === filter),
    [filter],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, SecurityEvent[]>();
    for (const event of filtered) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return Array.from(map.entries()).sort(
      ([a], [b]) => new Date(b).getTime() - new Date(a).getTime(),
    );
  }, [filtered]);

  const summary = useMemo(() => {
    const trusted = SECURITY_EVENTS.filter(
      (e) => e.status === "trusted",
    ).length;
    const newDevices = SECURITY_EVENTS.filter((e) => e.status === "new").length;
    const suspicious = SECURITY_EVENTS.filter(
      (e) => e.status === "suspicious",
    ).length;
    return { trusted, newDevices, suspicious, total: SECURITY_EVENTS.length };
  }, []);

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
          Login &amp; Device Activity
        </h1>
        <p className="mt-1 text-sm text-muted dark:text-dark-muted">
          Review sign-ins, devices, and locations tied to your account.
        </p>
      </div>

      {/* Alert banner for unresolved flagged activity */}
      <AnimatePresence>
        {flaggedEvents.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mt-6 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/30 dark:bg-red-500/10"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-red-500 dark:text-red-400"
                strokeWidth={2.25}
              />
              <div>
                <p className="text-sm font-semibold text-charcoal dark:text-dark-text">
                  {flaggedEvents.length} activity{" "}
                  {flaggedEvents.length === 1 ? "entry needs" : "entries need"}{" "}
                  your attention
                </p>
                <p className="mt-0.5 text-xs text-muted dark:text-dark-muted">
                  We noticed sign-in activity from a device or location we
                  don&apos;t recognize. If this wasn&apos;t you, change your
                  password immediately.
                </p>
              </div>
            </div>
            <button
              onClick={() =>
                setDismissed(new Set(flaggedEvents.map((e) => e.id)))
              }
              className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100 dark:border-red-500/40 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/15"
            >
              This was me
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={ShieldCheck}
          label="Total events"
          value={summary.total.toString()}
        />
        <StatCard
          icon={ShieldCheck}
          label="Trusted"
          value={summary.trusted.toString()}
          tone="green"
        />
        <StatCard
          icon={ShieldQuestion}
          label="New devices"
          value={summary.newDevices.toString()}
          tone="marigold"
        />
        <StatCard
          icon={ShieldAlert}
          label="Suspicious"
          value={summary.suspicious.toString()}
          tone="red"
        />
      </div>

      {/* Filters */}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <ListFilter
          className="h-4 w-4 text-muted dark:text-dark-muted"
          strokeWidth={2.25}
        />
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              filter === f.value
                ? "border-steel-blue bg-steel-blue text-white dark:border-sky-accent dark:bg-sky-accent"
                : "border-border bg-white text-muted hover:border-steel-blue/40 hover:text-charcoal dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted dark:hover:border-sky-accent/40 dark:hover:text-dark-text"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Event list */}
      <div className="mt-6 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
        {grouped.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <ShieldCheck
              className="h-8 w-8 text-muted dark:text-dark-muted"
              strokeWidth={1.75}
            />
            <p className="text-sm text-muted dark:text-dark-muted">
              No activity matches this filter.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(([date, events]) => (
              <div key={date}>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted dark:text-dark-muted">
                  {formatDateHeading(date)}
                </p>
                <div className="mt-3 divide-y divide-border dark:divide-dark-border">
                  {events.map((event, i) => (
                    <EventRow key={event.id} event={event} index={i} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: IconComponent;
  label: string;
  value: string;
  tone?: "neutral" | "green" | "marigold" | "red";
}) {
  const toneClasses =
    tone === "neutral"
      ? "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent"
      : TONE_CLASSES[tone];

  return (
    <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${toneClasses}`}
        >
          <Icon className="h-4.5 w-4.5" strokeWidth={2} />
        </div>
        <span className="text-xs font-medium text-muted dark:text-dark-muted">
          {label}
        </span>
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
        {value}
      </p>
    </div>
  );
}

function EventRow({ event, index }: { event: SecurityEvent; index: number }) {
  const action = ACTION_META[event.action];
  const status = STATUS_META[event.status];
  const ActionIcon = action.icon;
  const StatusIcon = status.icon;
  const DeviceIcon: IconComponent =
    event.deviceType === "desktop" ? Laptop : Smartphone;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.03 }}
      className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
    >
      <div className="flex items-center gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${TONE_CLASSES[status.tone]}`}
        >
          <ActionIcon className="h-4 w-4" strokeWidth={2.25} />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">
              {action.label}
            </p>
            <span
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${TONE_CLASSES[status.tone]}`}
            >
              <StatusIcon className="h-3 w-3" strokeWidth={2.5} />
              {status.label}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted dark:text-dark-muted">
            <span className="flex items-center gap-1">
              <DeviceIcon className="h-3.5 w-3.5" strokeWidth={2} />
              {event.device}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" strokeWidth={2} />
              {event.location}
            </span>
            <span>{event.ip}</span>
            <span>{event.time}</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
