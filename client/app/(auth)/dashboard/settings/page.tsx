"use client";

import { useState, type ComponentType, type FormEvent } from "react";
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
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type TabKey =
  | "profile"
  | "business"
  | "notifications"
  | "security"
  | "appearance";

const TABS: { key: TabKey; label: string; icon: IconComponent }[] = [
  { key: "profile", label: "Profile", icon: User },
  { key: "business", label: "Business", icon: Store },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "security", label: "Security", icon: Lock },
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

  return (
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
