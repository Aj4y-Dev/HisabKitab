"use client";

import { useState, type ComponentType, type FormEvent } from "react";
import Link from "next/link";
import {
  User,
  Store,
  Bell,
  Lock,
  Palette,
  Sun,
  Moon,
  Save,
  Check,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  ArrowRight,
  History,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import ActivityLogContent from "@/components/dashboard/activity-log-content";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type TabKey =
  | "profile"
  | "business"
  | "notifications"
  | "security"
  | "activity"
  | "appearance";

const TABS: { key: TabKey; label: string; icon: IconComponent }[] = [
  { key: "profile", label: "Profile", icon: User },
  { key: "business", label: "Business", icon: Store },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "security", label: "Security", icon: Lock },
  { key: "activity", label: "Activity Log", icon: History },
  { key: "appearance", label: "Appearance", icon: Palette },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("profile");
  const [savedTab, setSavedTab] = useState<TabKey | null>(null);

  function flashSaved(tab: TabKey) {
    setSavedTab(tab);
    setTimeout(
      () => setSavedTab((current) => (current === tab ? null : current)),
      2000,
    );
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted dark:text-dark-muted">
          Manage your account, shop details, and preferences.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Tab nav */}
        <nav className="lg:col-span-1">
          <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {TABS.map((tab) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? "bg-steel-blue dark:bg-sky-accent text-white"
                      : "text-charcoal dark:text-dark-text hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
                  }`}
                >
                  <TabIcon className="h-4 w-4" strokeWidth={2.25} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Panel */}
        <div className="lg:col-span-3">
          {activeTab === "profile" && (
            <ProfilePanel
              saved={savedTab === "profile"}
              onSave={() => flashSaved("profile")}
            />
          )}
          {activeTab === "business" && (
            <BusinessPanel
              saved={savedTab === "business"}
              onSave={() => flashSaved("business")}
            />
          )}
          {activeTab === "notifications" && (
            <NotificationsPanel
              saved={savedTab === "notifications"}
              onSave={() => flashSaved("notifications")}
            />
          )}
          {activeTab === "security" && (
            <SecurityPanel
              saved={savedTab === "security"}
              onSave={() => flashSaved("security")}
            />
          )}
          {activeTab === "activity" && (
            <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
              <div className="border-b border-border dark:border-dark-border pb-4">
                <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
                  Activity Log
                </h2>
                <p className="mt-1 text-xs text-muted dark:text-dark-muted">
                  Review sign-ins, devices, and locations tied to your account.
                </p>
              </div>
              <ActivityLogContent />
            </div>
          )}
          {activeTab === "appearance" && <AppearancePanel />}
        </div>
      </div>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
      {children}
    </div>
  );
}

function PanelHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="border-b border-border dark:border-dark-border pb-4">
      <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
        {title}
      </h2>
      <p className="mt-1 text-xs text-muted dark:text-dark-muted">
        {description}
      </p>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-muted dark:text-dark-muted">
        {label}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
    />
  );
}

function SaveButton({ saved }: { saved: boolean }) {
  return (
    <button
      type="submit"
      className="flex items-center gap-2 rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue cursor-pointer"
    >
      {saved ? (
        <>
          <Check className="h-4 w-4" strokeWidth={2.5} />
          Saved
        </>
      ) : (
        <>
          <Save className="h-4 w-4" strokeWidth={2.25} />
          Save changes
        </>
      )}
    </button>
  );
}

function ProfilePanel({
  saved,
  onSave,
}: {
  saved: boolean;
  onSave: () => void;
}) {
  const [form, setForm] = useState({
    name: "Ramesh Shrestha",
    email: "ramesh@example.com",
    phone: "9801234567",
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave();
  }

  return (
    <Panel>
      <PanelHeader
        title="Profile"
        description="Your personal account details."
      />
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-lg font-semibold text-white">
            {(form.name || "U").charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">
              {form.name || "Your name"}
            </p>
            <p className="text-xs text-muted dark:text-dark-muted">Owner</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <TextInput
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ramesh Shrestha"
            />
          </Field>
          <Field label="Phone number">
            <TextInput
              value={form.phone}
              onChange={(e) =>
                setForm((f) => ({ ...f, phone: e.target.value }))
              }
              placeholder="98XXXXXXXX"
            />
          </Field>
        </div>

        <Field label="Email address">
          <TextInput
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="you@example.com"
          />
        </Field>

        <div className="flex justify-end pt-2">
          <SaveButton saved={saved} />
        </div>
      </form>
    </Panel>
  );
}

function BusinessPanel({
  saved,
  onSave,
}: {
  saved: boolean;
  onSave: () => void;
}) {
  const [form, setForm] = useState({
    shopName: "Shrestha Kirana Pasal",
    address: "Putalisadak, Kathmandu",
    panNumber: "",
    khataReminderDays: "7",
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave();
  }

  return (
    <Panel>
      <PanelHeader
        title="Business"
        description="Details shown on invoices and reports."
      />
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <Field label="Shop name">
          <TextInput
            value={form.shopName}
            onChange={(e) =>
              setForm((f) => ({ ...f, shopName: e.target.value }))
            }
            placeholder="Shrestha Kirana Pasal"
          />
        </Field>

        <Field label="Shop address">
          <TextInput
            value={form.address}
            onChange={(e) =>
              setForm((f) => ({ ...f, address: e.target.value }))
            }
            placeholder="Putalisadak, Kathmandu"
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="PAN / VAT number">
            <TextInput
              value={form.panNumber}
              onChange={(e) =>
                setForm((f) => ({ ...f, panNumber: e.target.value }))
              }
              placeholder="123456789"
            />
          </Field>
          <Field label="Khata due reminder (days)">
            <TextInput
              type="number"
              min="1"
              value={form.khataReminderDays}
              onChange={(e) =>
                setForm((f) => ({ ...f, khataReminderDays: e.target.value }))
              }
            />
          </Field>
        </div>

        <div className="flex justify-end pt-2">
          <SaveButton saved={saved} />
        </div>
      </form>
    </Panel>
  );
}

function NotificationsPanel({
  saved,
  onSave,
}: {
  saved: boolean;
  onSave: () => void;
}) {
  const [toggles, setToggles] = useState({
    khataDueReminders: true,
    dailySalesSummary: true,
    lowStockAlerts: false,
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave();
  }

  return (
    <Panel>
      <PanelHeader
        title="Notifications"
        description="Choose what you want to be alerted about."
      />
      <form onSubmit={handleSubmit} className="mt-5 space-y-1">
        <ToggleRow
          label="Khata due reminders"
          description="Get notified when a customer's khata payment is due."
          checked={toggles.khataDueReminders}
          onChange={(v) => setToggles((t) => ({ ...t, khataDueReminders: v }))}
        />
        <ToggleRow
          label="Daily sales summary"
          description="A short summary of the day's sales, sent every evening."
          checked={toggles.dailySalesSummary}
          onChange={(v) => setToggles((t) => ({ ...t, dailySalesSummary: v }))}
        />
        <ToggleRow
          label="Low stock alerts"
          description="Get notified when an item is running low."
          checked={toggles.lowStockAlerts}
          onChange={(v) => setToggles((t) => ({ ...t, lowStockAlerts: v }))}
        />

        <div className="flex justify-end pt-4">
          <SaveButton saved={saved} />
        </div>
      </form>
    </Panel>
  );
}

type ActivityStatus = "trusted" | "new" | "suspicious";

type ActivityPreviewItem = {
  id: string;
  label: string;
  device: string;
  time: string;
  status: ActivityStatus;
};

// Slice of the same data that powers /dashboard/activity-log — in
// practice fetch from the same endpoint (limit=3) so this preview
// never drifts out of sync with the full page.
const RECENT_ACTIVITY: ActivityPreviewItem[] = [
  {
    id: "1",
    label: "Signed in",
    device: "Chrome on Windows 11",
    time: "Today, 6:12 PM",
    status: "trusted",
  },
  {
    id: "2",
    label: "Failed sign-in attempt",
    device: "Chrome on Android · Frankfurt, Germany",
    time: "Today, 4:48 PM",
    status: "suspicious",
  },
  {
    id: "3",
    label: "Signed in",
    device: "Safari on iPhone",
    time: "Yesterday, 9:05 AM",
    status: "trusted",
  },
];

const ACTIVITY_STATUS_ICON: Record<ActivityStatus, IconComponent> = {
  trusted: ShieldCheck,
  new: ShieldQuestion,
  suspicious: ShieldAlert,
};

const ACTIVITY_STATUS_TONE: Record<ActivityStatus, string> = {
  trusted: "text-emerald-600 dark:text-emerald-400",
  new: "text-marigold-dark dark:text-marigold",
  suspicious: "text-red-500 dark:text-red-400",
};

function SecurityPanel({
  saved,
  onSave,
}: {
  saved: boolean;
  onSave: () => void;
}) {
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave();
    setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
  }

  const hasSuspicious = RECENT_ACTIVITY.some((a) => a.status === "suspicious");

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader title="Security" description="Update your password." />
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <Field label="Current password">
            <TextInput
              type="password"
              value={form.currentPassword}
              onChange={(e) =>
                setForm((f) => ({ ...f, currentPassword: e.target.value }))
              }
              placeholder="••••••••"
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="New password">
              <TextInput
                type="password"
                value={form.newPassword}
                onChange={(e) =>
                  setForm((f) => ({ ...f, newPassword: e.target.value }))
                }
                placeholder="••••••••"
              />
            </Field>
            <Field label="Confirm new password">
              <TextInput
                type="password"
                value={form.confirmPassword}
                onChange={(e) =>
                  setForm((f) => ({ ...f, confirmPassword: e.target.value }))
                }
                placeholder="••••••••"
              />
            </Field>
          </div>

          <div className="flex justify-end pt-2">
            <SaveButton saved={saved} />
          </div>
        </form>
      </Panel>

      <Panel>
        <div className="flex items-center justify-between border-b border-border dark:border-dark-border pb-4">
          <div>
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Recent activity
            </h2>
            <p className="mt-1 text-xs text-muted dark:text-dark-muted">
              Sign-ins and changes to your account.
            </p>
          </div>
          {hasSuspicious && (
            <span className="flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <ShieldAlert className="h-3 w-3" strokeWidth={2.5} />
              Needs review
            </span>
          )}
        </div>

        <div className="mt-4 divide-y divide-border dark:divide-dark-border">
          {RECENT_ACTIVITY.map((event) => {
            const StatusIcon = ACTIVITY_STATUS_ICON[event.status];
            return (
              <div
                key={event.id}
                className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <StatusIcon
                  className={`h-4 w-4 shrink-0 ${ACTIVITY_STATUS_TONE[event.status]}`}
                  strokeWidth={2.25}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-charcoal dark:text-dark-text">
                    {event.label}
                  </p>
                  <p className="truncate text-xs text-muted dark:text-dark-muted">
                    {event.device} · {event.time}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <Link
          href="/dashboard/activity-log"
          className="mt-4 flex items-center gap-1.5 text-sm font-medium text-steel-blue transition-colors hover:text-sky-accent dark:text-sky-accent dark:hover:text-steel-blue"
        >
          View all activity
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
        </Link>
      </Panel>
    </div>
  );
}

function AppearancePanel() {
  const { theme, toggleTheme } = useTheme();

  return (
    <Panel>
      <PanelHeader
        title="Appearance"
        description="Choose how the app looks on your device."
      />
      <div className="mt-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-pale-blue-grey dark:bg-dark-surface-2">
            {theme === "dark" ? (
              <Moon
                className="h-4.5 w-4.5 text-steel-blue dark:text-sky-accent"
                strokeWidth={2}
              />
            ) : (
              <Sun className="h-4.5 w-4.5 text-marigold" strokeWidth={2} />
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">
              {theme === "dark" ? "Dark mode" : "Light mode"}
            </p>
            <p className="text-xs text-muted dark:text-dark-muted">
              Switch between light and dark theme.
            </p>
          </div>
        </div>
        <Switch checked={theme === "dark"} onChange={toggleTheme} />
      </div>
    </Panel>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-border dark:border-dark-border py-3.5 last:border-0">
      <div>
        <p className="text-sm font-medium text-charcoal dark:text-dark-text">
          {label}
        </p>
        <p className="mt-0.5 text-xs text-muted dark:text-dark-muted">
          {description}
        </p>
      </div>
      <Switch checked={checked} onChange={(v) => onChange(v)} />
    </div>
  );
}

function Switch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
        checked
          ? "bg-steel-blue dark:bg-sky-accent"
          : "bg-pale-blue-grey dark:bg-dark-surface-2"
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}
