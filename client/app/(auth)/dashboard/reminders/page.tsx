"use client";

import { useMemo, useState, type ComponentType, type FormEvent } from "react";
import {
  Plus,
  Search,
  ListFilter,
  ArrowUpDown,
  Calendar,
  Clock,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Trash2,
  Pencil,
  X,
  Repeat,
  Wallet,
  Package,
  Users,
  Truck,
  User,
  Briefcase,
  Flag,
  Bell,
} from "lucide-react";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type Priority = "high" | "medium" | "low";
type Category =
  | "payment"
  | "inventory"
  | "customer"
  | "supplier"
  | "personal"
  | "business";
type Status = "pending" | "completed";
type Recurring = "none" | "daily" | "weekly" | "monthly";
type ReminderState = "overdue" | "today" | "upcoming" | "completed";

type Reminder = {
  id: string;
  title: string;
  description?: string;
  dueDate: string; // "2026-08-01"
  dueTime: string; // "14:30"
  priority: Priority;
  category: Category;
  status: Status;
  recurring: Recurring;
};

type FilterKey = "all" | "today" | "upcoming" | "overdue" | "completed";
type SortKey = "due-asc" | "due-desc" | "priority";

function isoDate(date: Date) {
  return date.toISOString().split("T")[0];
}

function addDays(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

const INITIAL_REMINDERS: Reminder[] = [
  {
    id: "1",
    title: "Follow up on Hari Thapa's khata payment",
    description: "Rs. 950 due — send a reminder message.",
    dueDate: addDays(-3),
    dueTime: "10:00",
    priority: "high",
    category: "payment",
    status: "pending",
    recurring: "none",
  },
  {
    id: "2",
    title: "Restock Wai Wai Noodles",
    description: "Out of stock in inventory — order from Himal Distributors.",
    dueDate: addDays(0),
    dueTime: "16:00",
    priority: "high",
    category: "inventory",
    status: "pending",
    recurring: "none",
  },
  {
    id: "3",
    title: "Call Annapurna Traders for delivery schedule",
    dueDate: addDays(0),
    dueTime: "11:30",
    priority: "medium",
    category: "supplier",
    status: "pending",
    recurring: "none",
  },
  {
    id: "4",
    title: "Pay monthly shop rent",
    description: "Transfer to landlord's account.",
    dueDate: addDays(4),
    dueTime: "09:00",
    priority: "high",
    category: "business",
    status: "pending",
    recurring: "monthly",
  },
  {
    id: "5",
    title: "Wish Sita Sharma on her birthday",
    dueDate: addDays(6),
    dueTime: "08:00",
    priority: "low",
    category: "personal",
    status: "pending",
    recurring: "none",
  },
  {
    id: "6",
    title: "Daily cash register reconciliation",
    dueDate: addDays(0),
    dueTime: "20:00",
    priority: "medium",
    category: "business",
    status: "pending",
    recurring: "daily",
  },
  {
    id: "7",
    title: "Review weekly sales report",
    dueDate: addDays(-1),
    dueTime: "18:00",
    priority: "medium",
    category: "business",
    status: "completed",
    recurring: "weekly",
  },
  {
    id: "8",
    title: "Settle Bikash KC's khata due",
    dueDate: addDays(-5),
    dueTime: "12:00",
    priority: "high",
    category: "payment",
    status: "completed",
    recurring: "none",
  },
];

const PRIORITY_META: Record<Priority, { label: string; tone: string }> = {
  high: {
    label: "High",
    tone: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400",
  },
  medium: {
    label: "Medium",
    tone: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
  },
  low: {
    label: "Low",
    tone: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
  },
};

const CATEGORY_META: Record<Category, { label: string; icon: IconComponent }> =
  {
    payment: { label: "Payment", icon: Wallet },
    inventory: { label: "Inventory", icon: Package },
    customer: { label: "Customer", icon: Users },
    supplier: { label: "Supplier", icon: Truck },
    personal: { label: "Personal", icon: User },
    business: { label: "Business", icon: Briefcase },
  };

const FILTERS: { value: FilterKey; label: string }[] = [
  { value: "all", label: "All" },
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Completed" },
];

function getReminderState(reminder: Reminder): ReminderState {
  if (reminder.status === "completed") return "completed";
  const today = isoDate(new Date());
  if (reminder.dueDate < today) return "overdue";
  if (reminder.dueDate === today) return "today";
  return "upcoming";
}

function formatDate(dateStr: string) {
  const date = new Date(dateStr + "T00:00:00");
  const today = isoDate(new Date());
  const tomorrow = addDays(1);
  if (dateStr === today) return "Today";
  if (dateStr === tomorrow) return "Tomorrow";
  return date.toLocaleDateString("en-US", { day: "numeric", month: "short" });
}

function formatTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m.toString().padStart(2, "0")} ${period}`;
}

const EMPTY_FORM: Omit<Reminder, "id" | "status"> = {
  title: "",
  description: "",
  dueDate: isoDate(new Date()),
  dueTime: "10:00",
  priority: "medium",
  category: "business",
  recurring: "none",
};

export default function RemindersPage() {
  const [reminders, setReminders] = useState<Reminder[]>(INITIAL_REMINDERS);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("due-asc");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const summary = useMemo(() => {
    const total = reminders.length;
    const dueToday = reminders.filter(
      (r) => getReminderState(r) === "today",
    ).length;
    const overdue = reminders.filter(
      (r) => getReminderState(r) === "overdue",
    ).length;
    const completed = reminders.filter((r) => r.status === "completed").length;
    return { total, dueToday, overdue, completed };
  }, [reminders]);

  const filtered = useMemo(() => {
    let list = reminders.filter((r) => {
      const state = getReminderState(r);
      const matchesFilter = filter === "all" || state === filter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        q.length === 0 ||
        r.title.toLowerCase().includes(q) ||
        r.description?.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });

    const priorityRank: Record<Priority, number> = {
      high: 0,
      medium: 1,
      low: 2,
    };
    list = [...list].sort((a, b) => {
      if (sort === "due-asc")
        return (
          a.dueDate.localeCompare(b.dueDate) ||
          a.dueTime.localeCompare(b.dueTime)
        );
      if (sort === "due-desc")
        return (
          b.dueDate.localeCompare(a.dueDate) ||
          b.dueTime.localeCompare(a.dueTime)
        );
      return priorityRank[a.priority] - priorityRank[b.priority];
    });

    return list;
  }, [reminders, filter, query, sort]);

  function openAddModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEditModal(reminder: Reminder) {
    setEditingId(reminder.id);
    setForm({
      title: reminder.title,
      description: reminder.description ?? "",
      dueDate: reminder.dueDate,
      dueTime: reminder.dueTime,
      priority: reminder.priority,
      category: reminder.category,
      recurring: reminder.recurring,
    });
    setModalOpen(true);
  }

  function toggleComplete(id: string) {
    setReminders((list) =>
      list.map((r) =>
        r.id === id
          ? { ...r, status: r.status === "completed" ? "pending" : "completed" }
          : r,
      ),
    );
  }

  function deleteReminder(id: string) {
    setReminders((list) => list.filter((r) => r.id !== id));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;

    if (editingId) {
      setReminders((list) =>
        list.map((r) => (r.id === editingId ? { ...r, ...form } : r)),
      );
    } else {
      setReminders((list) => [
        ...list,
        { id: crypto.randomUUID(), status: "pending", ...form },
      ]);
    }
    setModalOpen(false);
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Tasks &amp; Reminders
          </h1>
          <p className="mt-1 text-sm text-muted dark:text-dark-muted">
            Payment follow-ups, restocking, supplier calls, and personal notes.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Add Reminder
        </button>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Bell}
          label="Total reminders"
          value={summary.total.toString()}
        />
        <StatCard
          icon={Clock}
          label="Due today"
          value={summary.dueToday.toString()}
          tone="marigold"
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue"
          value={summary.overdue.toString()}
          tone="red"
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed"
          value={summary.completed.toString()}
          tone="green"
        />
      </div>

      {/* Search + sort */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted dark:text-dark-muted"
            strokeWidth={2.25}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reminders..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors placeholder:text-muted dark:placeholder:text-dark-muted focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>

        <div className="relative">
          <ArrowUpDown
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted dark:text-dark-muted"
            strokeWidth={2.25}
          />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-8 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="due-asc">Due date (earliest)</option>
            <option value="due-desc">Due date (latest)</option>
            <option value="priority">Priority</option>
          </select>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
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

      {/* Reminder list */}
      <div className="mt-6 space-y-3">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-16 text-center">
            <Bell
              className="h-8 w-8 text-muted dark:text-dark-muted"
              strokeWidth={1.75}
            />
            <p className="text-sm text-muted dark:text-dark-muted">
              No reminders match your filters.
            </p>
          </div>
        ) : (
          filtered.map((reminder) => (
            <ReminderCard
              key={reminder.id}
              reminder={reminder}
              onToggle={() => toggleComplete(reminder.id)}
              onEdit={() => openEditModal(reminder)}
              onDelete={() => deleteReminder(reminder.id)}
            />
          ))
        )}
      </div>

      {/* Add / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
            <div className="flex items-center justify-between border-b border-border dark:border-dark-border pb-4">
              <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
                {editingId ? "Edit reminder" : "Add reminder"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
              >
                <X className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <Field label="Title">
                <TextInput
                  value={form.title}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, title: e.target.value }))
                  }
                  placeholder="e.g. Follow up on khata payment"
                  required
                />
              </Field>

              <Field label="Description (optional)">
                <textarea
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  rows={2}
                  placeholder="Add more detail..."
                  className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Due date">
                  <TextInput
                    type="date"
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, dueDate: e.target.value }))
                    }
                    required
                  />
                </Field>
                <Field label="Due time">
                  <TextInput
                    type="time"
                    value={form.dueTime}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, dueTime: e.target.value }))
                    }
                    required
                  />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Priority">
                  <Select
                    value={form.priority}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        priority: e.target.value as Priority,
                      }))
                    }
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </Select>
                </Field>
                <Field label="Category">
                  <Select
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        category: e.target.value as Category,
                      }))
                    }
                  >
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field label="Repeat">
                <Select
                  value={form.recurring}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      recurring: e.target.value as Recurring,
                    }))
                  }
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </Select>
              </Field>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-border dark:border-dark-border px-4 py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
                >
                  {editingId ? "Save changes" : "Add reminder"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
  tone?: "neutral" | "marigold" | "red" | "green";
}) {
  const toneClasses: Record<string, string> = {
    neutral:
      "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
    marigold:
      "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
    red: "bg-red-50 dark:bg-red-500/15 text-red-500 dark:text-red-400",
    green:
      "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  };

  return (
    <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${toneClasses[tone]}`}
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

type ReminderStateStyle = { border: string; badge: string; label: string };

const STATE_STYLES: Record<ReminderState, ReminderStateStyle> = {
  overdue: {
    border: "border-l-4 border-l-red-500",
    badge: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400",
    label: "Overdue",
  },
  today: {
    border: "border-l-4 border-l-marigold",
    badge:
      "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
    label: "Due today",
  },
  upcoming: {
    border: "border-l-4 border-l-border dark:border-l-dark-border",
    badge:
      "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
    label: "Upcoming",
  },
  completed: {
    border: "border-l-4 border-l-emerald-500",
    badge:
      "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    label: "Completed",
  },
};

const RECURRING_LABEL: Record<Recurring, string> = {
  none: "",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

function ReminderCard({
  reminder,
  onToggle,
  onEdit,
  onDelete,
}: {
  reminder: Reminder;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const state = getReminderState(reminder);
  const style = STATE_STYLES[state];
  const category = CATEGORY_META[reminder.category];
  const CategoryIcon = category.icon;
  const isCompleted = reminder.status === "completed";

  return (
    <div
      className={`rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4 ${style.border} ${
        isCompleted ? "opacity-70" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <button
          onClick={onToggle}
          className="mt-0.5 shrink-0 text-muted transition-colors hover:text-emerald-600 dark:text-dark-muted dark:hover:text-emerald-400"
          aria-label={isCompleted ? "Mark as pending" : "Mark as complete"}
        >
          {isCompleted ? (
            <CheckCircle2
              className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
              strokeWidth={2.25}
            />
          ) : (
            <Circle className="h-5 w-5" strokeWidth={2.25} />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p
              className={`text-sm font-medium text-charcoal dark:text-dark-text ${
                isCompleted ? "line-through" : ""
              }`}
            >
              {reminder.title}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={onEdit}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
                aria-label="Edit reminder"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={2.25} />
              </button>
              <button
                onClick={onDelete}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-red-50 hover:text-red-600 dark:text-dark-muted dark:hover:bg-red-500/15 dark:hover:text-red-400"
                aria-label="Delete reminder"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
              </button>
            </div>
          </div>

          {reminder.description && (
            <p className="mt-1 text-xs text-muted dark:text-dark-muted">
              {reminder.description}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
            >
              {state === "overdue" && (
                <AlertTriangle className="h-3 w-3" strokeWidth={2.5} />
              )}
              {style.label}
            </span>
            <span className="flex items-center gap-1 text-xs text-muted dark:text-dark-muted">
              <Calendar className="h-3.5 w-3.5" strokeWidth={2} />
              {formatDate(reminder.dueDate)}
            </span>
            <span className="flex items-center gap-1 text-xs text-muted dark:text-dark-muted">
              <Clock className="h-3.5 w-3.5" strokeWidth={2} />
              {formatTime(reminder.dueTime)}
            </span>
            <span
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${PRIORITY_META[reminder.priority].tone}`}
            >
              <Flag className="h-3 w-3" strokeWidth={2.5} />
              {PRIORITY_META[reminder.priority].label}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-pale-blue-grey px-2 py-0.5 text-[11px] font-semibold text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent">
              <CategoryIcon className="h-3 w-3" strokeWidth={2.25} />
              {category.label}
            </span>
            {reminder.recurring !== "none" && (
              <span className="flex items-center gap-1 rounded-full bg-pale-blue-grey px-2 py-0.5 text-[11px] font-semibold text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent">
                <Repeat className="h-3 w-3" strokeWidth={2.25} />
                {RECURRING_LABEL[reminder.recurring]}
              </span>
            )}
          </div>
        </div>
      </div>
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

function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className="w-full appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
    />
  );
}
