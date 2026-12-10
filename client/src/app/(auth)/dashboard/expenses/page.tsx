"use client";

import { useMemo, useState, type ComponentType, type FormEvent } from "react";
import {
  Plus,
  Search,
  ListFilter,
  Calendar,
  Wallet,
  Landmark,
  Smartphone,
  Banknote,
  Receipt,
  Eye,
  Pencil,
  Trash2,
  X,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Upload,
  Home,
  Users,
  Zap,
  Wifi,
  Truck,
  Package,
  Wrench,
  Megaphone,
  Paperclip,
  MoreHorizontal,
  PieChart,
  TrendingUp,
  Building2,
} from "lucide-react";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type ExpenseCategory =
  | "rent"
  | "salary"
  | "utilities"
  | "internet"
  | "transportation"
  | "inventory"
  | "maintenance"
  | "marketing"
  | "office-supplies"
  | "taxes"
  | "miscellaneous";

type PaymentMethod = "cash" | "bank" | "esewa" | "khalti" | "fonepay";
type ExpenseStatus = "paid" | "pending";
type Recurring = "none" | "daily" | "weekly" | "monthly" | "yearly";

type Expense = {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paymentMethod: PaymentMethod;
  paidBy: string;
  date: string; // "2026-07-31"
  vendor?: string;
  notes?: string;
  status: ExpenseStatus;
  recurring: Recurring;
  receiptFileName?: string;
};

function isoDate(date: Date) {
  return date.toISOString().split("T")[0];
}
function addDays(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDate(d);
}
function todayISO() {
  return isoDate(new Date());
}

const CATEGORY_ORDER: ExpenseCategory[] = [
  "rent",
  "salary",
  "utilities",
  "internet",
  "transportation",
  "inventory",
  "maintenance",
  "marketing",
  "office-supplies",
  "taxes",
  "miscellaneous",
];

type CategoryMeta = {
  label: string;
  icon: IconComponent;
  text: string;
  bg: string;
  hex: string;
};

const CATEGORY_META: Record<ExpenseCategory, CategoryMeta> = {
  rent: {
    label: "Rent",
    icon: Home,
    text: "text-steel-blue dark:text-sky-accent",
    bg: "bg-pale-blue-grey dark:bg-dark-surface-2",
    hex: "#2e5a8f",
  },
  salary: {
    label: "Salary",
    icon: Users,
    text: "text-marigold-dark dark:text-marigold",
    bg: "bg-marigold-light dark:bg-marigold/20",
    hex: "#f5a623",
  },
  utilities: {
    label: "Utilities",
    icon: Zap,
    text: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-50 dark:bg-emerald-500/15",
    hex: "#10b981",
  },
  internet: {
    label: "Internet",
    icon: Wifi,
    text: "text-sky-accent dark:text-sky-accent",
    bg: "bg-pale-blue-grey dark:bg-dark-surface-2",
    hex: "#5b8fc7",
  },
  transportation: {
    label: "Transportation",
    icon: Truck,
    text: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-50 dark:bg-purple-500/15",
    hex: "#a855f7",
  },
  inventory: {
    label: "Inventory Purchase",
    icon: Package,
    text: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-500/15",
    hex: "#f59e0b",
  },
  maintenance: {
    label: "Maintenance",
    icon: Wrench,
    text: "text-red-500 dark:text-red-400",
    bg: "bg-red-50 dark:bg-red-500/15",
    hex: "#ef4444",
  },
  marketing: {
    label: "Marketing",
    icon: Megaphone,
    text: "text-pink-600 dark:text-pink-400",
    bg: "bg-pink-50 dark:bg-pink-500/15",
    hex: "#ec4899",
  },
  "office-supplies": {
    label: "Office Supplies",
    icon: Paperclip,
    text: "text-indigo-600 dark:text-indigo-400",
    bg: "bg-indigo-50 dark:bg-indigo-500/15",
    hex: "#6366f1",
  },
  taxes: {
    label: "Taxes",
    icon: Landmark,
    text: "text-teal-600 dark:text-teal-400",
    bg: "bg-teal-50 dark:bg-teal-500/15",
    hex: "#14b8a6",
  },
  miscellaneous: {
    label: "Miscellaneous",
    icon: MoreHorizontal,
    text: "text-muted-foreground dark:text-dark-muted",
    bg: "bg-pale-blue-grey dark:bg-dark-surface-2",
    hex: "#94a3b8",
  },
};

type PaymentMeta = { label: string; icon: IconComponent };

const PAYMENT_META: Record<PaymentMethod, PaymentMeta> = {
  cash: { label: "Cash", icon: Banknote },
  bank: { label: "Bank Transfer", icon: Landmark },
  esewa: { label: "eSewa", icon: Smartphone },
  khalti: { label: "Khalti", icon: Smartphone },
  fonepay: { label: "FonePay", icon: Smartphone },
};

const INITIAL_EXPENSES: Expense[] = [
  {
    id: "1",
    title: "Shop rent — August",
    category: "rent",
    amount: 25000,
    paymentMethod: "bank",
    paidBy: "Ramesh Shrestha",
    date: addDays(0),
    vendor: "Landlord — Krishna Lal",
    status: "paid",
    recurring: "monthly",
  },
  {
    id: "2",
    title: "Staff salary — Maya",
    category: "salary",
    amount: 18000,
    paymentMethod: "cash",
    paidBy: "Ramesh Shrestha",
    date: addDays(0),
    status: "paid",
    recurring: "monthly",
  },
  {
    id: "3",
    title: "Electricity bill",
    category: "utilities",
    amount: 3200,
    paymentMethod: "esewa",
    paidBy: "Ramesh Shrestha",
    date: addDays(-1),
    vendor: "NEA",
    status: "paid",
    recurring: "monthly",
  },
  {
    id: "4",
    title: "WorldLink internet",
    category: "internet",
    amount: 1800,
    paymentMethod: "khalti",
    paidBy: "Ramesh Shrestha",
    date: addDays(-2),
    vendor: "WorldLink",
    status: "paid",
    recurring: "monthly",
  },
  {
    id: "5",
    title: "Delivery fuel & fare",
    category: "transportation",
    amount: 950,
    paymentMethod: "cash",
    paidBy: "Bikash KC",
    date: addDays(-2),
    status: "paid",
    recurring: "none",
  },
  {
    id: "6",
    title: "Stock purchase — Himal Distributors",
    category: "inventory",
    amount: 42000,
    paymentMethod: "bank",
    paidBy: "Ramesh Shrestha",
    date: addDays(-3),
    vendor: "Himal Distributors",
    notes: "Rice, oil, and noodles restock",
    status: "paid",
    recurring: "none",
  },
  {
    id: "7",
    title: "Fridge compressor repair",
    category: "maintenance",
    amount: 6500,
    paymentMethod: "cash",
    paidBy: "Ramesh Shrestha",
    date: addDays(-4),
    vendor: "Sharma Electricals",
    status: "paid",
    recurring: "none",
  },
  {
    id: "8",
    title: "Facebook ads boost",
    category: "marketing",
    amount: 2500,
    paymentMethod: "fonepay",
    paidBy: "Ramesh Shrestha",
    date: addDays(-5),
    status: "paid",
    recurring: "none",
  },
  {
    id: "9",
    title: "Printer paper & stationery",
    category: "office-supplies",
    amount: 850,
    paymentMethod: "cash",
    paidBy: "Maya Gurung",
    date: addDays(-6),
    status: "paid",
    recurring: "none",
  },
  {
    id: "10",
    title: "VAT payment — Q2",
    category: "taxes",
    amount: 15400,
    paymentMethod: "bank",
    paidBy: "Ramesh Shrestha",
    date: addDays(-8),
    vendor: "Inland Revenue Office",
    status: "paid",
    recurring: "none",
  },
  {
    id: "11",
    title: "Tea & snacks for staff",
    category: "miscellaneous",
    amount: 450,
    paymentMethod: "cash",
    paidBy: "Maya Gurung",
    date: addDays(-9),
    status: "paid",
    recurring: "none",
  },
  {
    id: "12",
    title: "Water tanker delivery",
    category: "utilities",
    amount: 1200,
    paymentMethod: "cash",
    paidBy: "Ramesh Shrestha",
    date: addDays(-11),
    status: "paid",
    recurring: "none",
  },
  {
    id: "13",
    title: "Shop signboard repaint",
    category: "maintenance",
    amount: 4800,
    paymentMethod: "esewa",
    paidBy: "Ramesh Shrestha",
    date: addDays(-13),
    vendor: "Kathmandu Signworks",
    status: "pending",
    recurring: "none",
  },
  {
    id: "14",
    title: "Stock purchase — Annapurna Traders",
    category: "inventory",
    amount: 27600,
    paymentMethod: "bank",
    paidBy: "Ramesh Shrestha",
    date: addDays(-14),
    vendor: "Annapurna Traders",
    status: "paid",
    recurring: "none",
  },
  {
    id: "15",
    title: "Staff salary — Bikash",
    category: "salary",
    amount: 16000,
    paymentMethod: "cash",
    paidBy: "Ramesh Shrestha",
    date: addDays(-15),
    status: "paid",
    recurring: "monthly",
  },
  {
    id: "16",
    title: "New shelving units",
    category: "office-supplies",
    amount: 9800,
    paymentMethod: "bank",
    paidBy: "Ramesh Shrestha",
    date: addDays(-18),
    vendor: "Kathmandu Furniture House",
    status: "paid",
    recurring: "none",
  },
  {
    id: "17",
    title: "Diesel generator servicing",
    category: "maintenance",
    amount: 2200,
    paymentMethod: "cash",
    paidBy: "Ramesh Shrestha",
    date: addDays(-20),
    status: "paid",
    recurring: "none",
  },
  {
    id: "18",
    title: "Local FM radio ad",
    category: "marketing",
    amount: 3500,
    paymentMethod: "fonepay",
    paidBy: "Ramesh Shrestha",
    date: addDays(-22),
    status: "paid",
    recurring: "none",
  },
];

type FilterState = {
  from: string;
  to: string;
  category: "all" | ExpenseCategory;
  paymentMethod: "all" | PaymentMethod;
  status: "all" | ExpenseStatus;
};

const EMPTY_FILTERS: FilterState = {
  from: "",
  to: "",
  category: "all",
  paymentMethod: "all",
  status: "all",
};

const EMPTY_FORM: Omit<Expense, "id" | "status"> & { status: ExpenseStatus } = {
  title: "",
  category: "miscellaneous",
  amount: 0,
  paymentMethod: "cash",
  paidBy: "",
  date: todayISO(),
  vendor: "",
  notes: "",
  status: "paid",
  recurring: "none",
  receiptFileName: "",
};

function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function formatDateLabel(dateStr: string) {
  const date = new Date(dateStr + "T00:00:00");
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const PAGE_SIZE = 6;

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>(INITIAL_EXPENSES);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"add" | "edit" | "view">("add");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const today = todayISO();

  const summary = useMemo(() => {
    const thisMonthPrefix = today.slice(0, 7);
    const weekStart = addDays(-6);

    const monthTotal = expenses
      .filter((e) => e.date.startsWith(thisMonthPrefix))
      .reduce((sum, e) => sum + e.amount, 0);
    const todayTotal = expenses
      .filter((e) => e.date === today)
      .reduce((sum, e) => sum + e.amount, 0);
    const weekTotal = expenses
      .filter((e) => e.date >= weekStart)
      .reduce((sum, e) => sum + e.amount, 0);

    const categoryTotals = new Map<ExpenseCategory, number>();
    for (const e of expenses.filter((e) =>
      e.date.startsWith(thisMonthPrefix),
    )) {
      categoryTotals.set(
        e.category,
        (categoryTotals.get(e.category) ?? 0) + e.amount,
      );
    }
    let topCategory: ExpenseCategory | null = null;
    let topAmount = 0;
    for (const [cat, amt] of categoryTotals) {
      if (amt > topAmount) {
        topAmount = amt;
        topCategory = cat;
      }
    }

    return { monthTotal, todayTotal, weekTotal, topCategory, topAmount };
  }, [expenses, today]);

  const avgAmount = useMemo(() => {
    if (expenses.length === 0) return 0;
    return expenses.reduce((sum, e) => sum + e.amount, 0) / expenses.length;
  }, [expenses]);
  const highThreshold = avgAmount * 2;

  const categoryChartData = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>();
    for (const e of expenses) {
      totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount);
    }
    const grandTotal = [...totals.values()].reduce((a, b) => a + b, 0) || 1;
    return CATEGORY_ORDER.filter((c) => (totals.get(c) ?? 0) > 0)
      .map((c) => ({
        category: c,
        amount: totals.get(c) ?? 0,
        pct: ((totals.get(c) ?? 0) / grandTotal) * 100,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [expenses]);

  const trendChartData = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, i) => addDays(-(13 - i)));
    return days.map((d) => ({
      date: d,
      total: expenses
        .filter((e) => e.date === d)
        .reduce((sum, e) => sum + e.amount, 0),
    }));
  }, [expenses]);

  const filtered = useMemo(() => {
    return expenses
      .filter((e) => {
        if (filters.from && e.date < filters.from) return false;
        if (filters.to && e.date > filters.to) return false;
        if (filters.category !== "all" && e.category !== filters.category)
          return false;
        if (
          filters.paymentMethod !== "all" &&
          e.paymentMethod !== filters.paymentMethod
        )
          return false;
        if (filters.status !== "all" && e.status !== filters.status)
          return false;
        const q = query.trim().toLowerCase();
        if (q.length > 0) {
          const haystack =
            `${e.title} ${e.vendor ?? ""} ${e.notes ?? ""} ${e.paidBy}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, filters, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function updateFilters(patch: Partial<FilterState>) {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  }

  function openAdd() {
    setModalMode("add");
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openView(expense: Expense) {
    setModalMode("view");
    setEditingId(expense.id);
    setForm({
      ...expense,
      vendor: expense.vendor ?? "",
      notes: expense.notes ?? "",
      receiptFileName: expense.receiptFileName ?? "",
    });
    setModalOpen(true);
  }

  function openEdit(expense: Expense) {
    setModalMode("edit");
    setEditingId(expense.id);
    setForm({
      ...expense,
      vendor: expense.vendor ?? "",
      notes: expense.notes ?? "",
      receiptFileName: expense.receiptFileName ?? "",
    });
    setModalOpen(true);
  }

  function deleteExpense(id: string) {
    if (confirm("Delete this expense record? This cannot be undone.")) {
      setExpenses((list) => list.filter((e) => e.id !== id));
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.paidBy.trim() || form.amount <= 0) return;

    if (modalMode === "edit" && editingId) {
      setExpenses((list) =>
        list.map((exp) => (exp.id === editingId ? { ...exp, ...form } : exp)),
      );
    } else if (modalMode === "add") {
      setExpenses((list) => [{ id: crypto.randomUUID(), ...form }, ...list]);
    }
    setModalOpen(false);
  }

  const isViewMode = modalMode === "view";

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Expenses
          </h1>
          <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
            Record and track every business expense in one place.
          </p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Add Expense
        </button>
      </div>

      {/* Summary cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Total expenses this month"
          value={formatNPR(summary.monthTotal)}
        />
        <StatCard
          icon={Calendar}
          label="Today's expenses"
          value={formatNPR(summary.todayTotal)}
          tone="marigold"
        />
        <StatCard
          icon={Receipt}
          label="This week's expenses"
          value={formatNPR(summary.weekTotal)}
          tone="blue"
        />
        <StatCard
          icon={PieChart}
          label="Highest expense category"
          value={
            summary.topCategory ? CATEGORY_META[summary.topCategory].label : "—"
          }
          subValue={
            summary.topCategory ? formatNPR(summary.topAmount) : undefined
          }
          tone="green"
        />
      </div>

      {/* Charts */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <PieChart
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Expenses by category
            </h2>
          </div>
          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <DonutChart data={categoryChartData} />
            <div className="w-full space-y-2">
              {categoryChartData.map((d) => {
                const meta = CATEGORY_META[d.category];
                return (
                  <div
                    key={d.category}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-1.5 text-charcoal dark:text-dark-text">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: meta.hex }}
                      />
                      {meta.label}
                    </span>
                    <span className="shrink-0 text-muted-foreground dark:text-dark-muted">
                      {d.pct.toFixed(0)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <TrendingUp
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Expense trend — last 14 days
            </h2>
          </div>
          <div className="mt-5">
            <TrendChart data={trendChartData} />
          </div>
        </div>
      </div>

      {/* Search + filters */}
      <div className="mt-6 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
              strokeWidth={2.25}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, vendor, notes..."
              className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors placeholder:text-muted-foreground dark:placeholder:text-dark-muted focus:border-steel-blue dark:focus:border-sky-accent"
            />
          </div>

          <input
            type="date"
            value={filters.from}
            onChange={(e) => updateFilters({ from: e.target.value })}
            className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
          />
          <span className="text-xs text-muted-foreground dark:text-dark-muted">to</span>
          <input
            type="date"
            value={filters.to}
            onChange={(e) => updateFilters({ to: e.target.value })}
            className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
          />

          <select
            value={filters.category}
            onChange={(e) =>
              updateFilters({
                category: e.target.value as FilterState["category"],
              })
            }
            className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All categories</option>
            {CATEGORY_ORDER.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_META[c].label}
              </option>
            ))}
          </select>

          <select
            value={filters.paymentMethod}
            onChange={(e) =>
              updateFilters({
                paymentMethod: e.target.value as FilterState["paymentMethod"],
              })
            }
            className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All payment methods</option>
            {(Object.keys(PAYMENT_META) as PaymentMethod[]).map((m) => (
              <option key={m} value={m}>
                {PAYMENT_META[m].label}
              </option>
            ))}
          </select>

          <select
            value={filters.status}
            onChange={(e) =>
              updateFilters({ status: e.target.value as FilterState["status"] })
            }
            className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
          </select>

          {(filters.from ||
            filters.to ||
            filters.category !== "all" ||
            filters.paymentMethod !== "all" ||
            filters.status !== "all") && (
            <button
              onClick={() => updateFilters(EMPTY_FILTERS)}
              className="flex items-center gap-1 text-xs font-medium text-steel-blue transition-colors hover:text-sky-accent dark:text-sky-accent dark:hover:text-steel-blue"
            >
              <ListFilter className="h-3.5 w-3.5" strokeWidth={2.25} />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="mt-6 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 text-left text-muted-foreground dark:text-dark-muted">
                <th className="px-5 py-3 font-medium">Title</th>
                <th className="px-5 py-3 font-medium">Category</th>
                <th className="px-5 py-3 font-medium">Amount</th>
                <th className="px-5 py-3 font-medium">Payment</th>
                <th className="px-5 py-3 font-medium">Paid by</th>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Notes</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center text-sm text-muted-foreground dark:text-dark-muted"
                  >
                    No expenses match your filters.
                  </td>
                </tr>
              ) : (
                paginated.map((expense) => {
                  const catMeta = CATEGORY_META[expense.category];
                  const CatIcon = catMeta.icon;
                  const payMeta = PAYMENT_META[expense.paymentMethod];
                  const PayIcon = payMeta.icon;
                  const isHigh = expense.amount > highThreshold;

                  return (
                    <tr
                      key={expense.id}
                      className={`border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40 ${
                        isHigh ? "bg-red-50/40 dark:bg-red-500/5" : ""
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          {isHigh && (
                            <span title="Unusually high expense">
                              <AlertTriangle
                                className="h-3.5 w-3.5 shrink-0 text-red-500 dark:text-red-400"
                                strokeWidth={2.5}
                              />
                            </span>
                          )}
                          <span className="font-medium text-charcoal dark:text-dark-text">
                            {expense.title}
                          </span>
                        </div>
                        {expense.vendor && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground dark:text-dark-muted">
                            <Building2 className="h-3 w-3" strokeWidth={2} />
                            {expense.vendor}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${catMeta.bg} ${catMeta.text}`}
                        >
                          <CatIcon className="h-3 w-3" strokeWidth={2.25} />
                          {catMeta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                        {formatNPR(expense.amount)}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground dark:text-dark-muted">
                        <span className="flex items-center gap-1.5">
                          <PayIcon className="h-3.5 w-3.5" strokeWidth={2} />
                          {payMeta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground dark:text-dark-muted">
                        {expense.paidBy}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground dark:text-dark-muted">
                        {formatDateLabel(expense.date)}
                      </td>
                      <td className="max-w-[160px] px-5 py-3.5 truncate text-muted-foreground dark:text-dark-muted">
                        {expense.notes || "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openView(expense)}
                            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
                            aria-label="View expense"
                          >
                            <Eye className="h-3.5 w-3.5" strokeWidth={2.25} />
                          </button>
                          <button
                            onClick={() => openEdit(expense)}
                            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
                            aria-label="Edit expense"
                          >
                            <Pencil
                              className="h-3.5 w-3.5"
                              strokeWidth={2.25}
                            />
                          </button>
                          <button
                            onClick={() => deleteExpense(expense.id)}
                            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600 dark:text-dark-muted dark:hover:bg-red-500/15 dark:hover:text-red-400"
                            aria-label="Delete expense"
                          >
                            <Trash2
                              className="h-3.5 w-3.5"
                              strokeWidth={2.25}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border dark:border-dark-border px-5 py-3.5">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">
            Showing{" "}
            {paginated.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}
            {"–"}
            {(currentPage - 1) * PAGE_SIZE + paginated.length} of{" "}
            {filtered.length}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="flex items-center gap-1 rounded-lg border border-border dark:border-dark-border px-2.5 py-1.5 text-xs font-medium text-charcoal transition-colors hover:bg-pale-blue-grey disabled:cursor-not-allowed disabled:opacity-40 dark:text-dark-text dark:hover:bg-dark-surface-2"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.25} />
              Prev
            </button>
            <span className="px-2 text-xs font-medium text-muted-foreground dark:text-dark-muted">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="flex items-center gap-1 rounded-lg border border-border dark:border-dark-border px-2.5 py-1.5 text-xs font-medium text-charcoal transition-colors hover:bg-pale-blue-grey disabled:cursor-not-allowed disabled:opacity-40 dark:text-dark-text dark:hover:bg-dark-surface-2"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.25} />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit / View modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
            <div className="flex items-center justify-between border-b border-border dark:border-dark-border pb-4">
              <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
                {modalMode === "add"
                  ? "Add expense"
                  : modalMode === "edit"
                    ? "Edit expense"
                    : "Expense details"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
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
                  placeholder="e.g. Shop rent — August"
                  disabled={isViewMode}
                  required
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Amount (Rs.)">
                  <TextInput
                    type="number"
                    min="0"
                    value={form.amount || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, amount: Number(e.target.value) }))
                    }
                    disabled={isViewMode}
                    required
                  />
                </Field>
                <Field label="Category">
                  <Select
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        category: e.target.value as ExpenseCategory,
                      }))
                    }
                    disabled={isViewMode}
                  >
                    {CATEGORY_ORDER.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_META[c].label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Payment method">
                  <Select
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        paymentMethod: e.target.value as PaymentMethod,
                      }))
                    }
                    disabled={isViewMode}
                  >
                    {(Object.keys(PAYMENT_META) as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_META[m].label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Expense date">
                  <TextInput
                    type="date"
                    value={form.date}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, date: e.target.value }))
                    }
                    disabled={isViewMode}
                    required
                  />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Paid by">
                  <TextInput
                    value={form.paidBy}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, paidBy: e.target.value }))
                    }
                    placeholder="e.g. Ramesh Shrestha"
                    disabled={isViewMode}
                    required
                  />
                </Field>
                <Field label="Vendor / Supplier (optional)">
                  <TextInput
                    value={form.vendor}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, vendor: e.target.value }))
                    }
                    placeholder="e.g. Himal Distributors"
                    disabled={isViewMode}
                  />
                </Field>
              </div>

              <Field label="Notes (optional)">
                <textarea
                  value={form.notes}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  rows={2}
                  disabled={isViewMode}
                  placeholder="Add more detail..."
                  className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent disabled:opacity-60"
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Status">
                  <Select
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        status: e.target.value as ExpenseStatus,
                      }))
                    }
                    disabled={isViewMode}
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                  </Select>
                </Field>
                <Field label="Recurring">
                  <Select
                    value={form.recurring}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        recurring: e.target.value as Recurring,
                      }))
                    }
                    disabled={isViewMode}
                  >
                    <option value="none">Does not repeat</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </Field>
              </div>

              {!isViewMode && (
                <Field label="Receipt upload (optional)">
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashed border-border dark:border-dark-border px-3.5 py-3 text-sm text-muted-foreground transition-colors hover:border-steel-blue hover:text-charcoal dark:text-dark-muted dark:hover:border-sky-accent dark:hover:text-dark-text">
                    <Upload className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                    {form.receiptFileName
                      ? form.receiptFileName
                      : "Click to attach a receipt image or PDF"}
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          receiptFileName: e.target.files?.[0]?.name ?? "",
                        }))
                      }
                    />
                  </label>
                </Field>
              )}
              {isViewMode && form.receiptFileName && (
                <Field label="Receipt">
                  <p className="flex items-center gap-2 text-sm text-charcoal dark:text-dark-text">
                    <Receipt
                      className="h-4 w-4 text-steel-blue dark:text-sky-accent"
                      strokeWidth={2.25}
                    />
                    {form.receiptFileName}
                  </p>
                </Field>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-border dark:border-dark-border px-4 py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
                >
                  {isViewMode ? "Close" : "Cancel"}
                </button>
                {!isViewMode && (
                  <button
                    type="submit"
                    className="rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
                  >
                    {modalMode === "edit" ? "Save changes" : "Add expense"}
                  </button>
                )}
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
  subValue,
  tone = "neutral",
}: {
  icon: IconComponent;
  label: string;
  value: string;
  subValue?: string;
  tone?: "neutral" | "marigold" | "blue" | "green";
}) {
  const toneClasses: Record<string, string> = {
    neutral:
      "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
    marigold:
      "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
    blue: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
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
        <span className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
          {label}
        </span>
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
        {value}
      </p>
      {subValue && (
        <p className="mt-0.5 text-xs text-muted-foreground dark:text-dark-muted">
          {subValue}
        </p>
      )}
    </div>
  );
}

function DonutChart({
  data,
}: {
  data: { category: ExpenseCategory; amount: number; pct: number }[];
}) {
  const size = 140;
  const center = size / 2;
  const radius = 52;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  const cumulativeStarts = data.map((_, i) =>
    data.slice(0, i).reduce((sum, d) => sum + d.pct, 0),
  );

  if (data.length === 0) {
    return (
      <div className="flex h-[140px] w-[140px] shrink-0 items-center justify-center rounded-full border border-dashed border-border text-xs text-muted-foreground dark:border-dark-border dark:text-dark-muted">
        No data
      </div>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
    >
      <g transform={`rotate(-90 ${center} ${center})`}>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          className="text-pale-blue-grey dark:text-dark-surface-2"
          strokeWidth={strokeWidth}
        />
        {data.map((d, i) => {
          const dash = (d.pct / 100) * circumference;
          const gap = circumference - dash;
          const offset = -((cumulativeStarts[i] / 100) * circumference);
          return (
            <circle
              key={d.category}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={CATEGORY_META[d.category].hex}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dash} ${gap}`}
              strokeDashoffset={offset}
              strokeLinecap="butt"
            />
          );
        })}
      </g>
    </svg>
  );
}

function TrendChart({ data }: { data: { date: string; total: number }[] }) {
  const width = 560;
  const height = 160;
  const paddingX = 8;
  const paddingY = 16;
  const maxValue = Math.max(...data.map((d) => d.total), 1);

  const points = data.map((d, i) => {
    const x = paddingX + (i / (data.length - 1)) * (width - paddingX * 2);
    const y =
      height - paddingY - (d.total / maxValue) * (height - paddingY * 2);
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");
  const areaPath = `${linePath} L${points[points.length - 1].x},${height - paddingY} L${points[0].x},${height - paddingY} Z`;

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="overflow-visible"
    >
      <defs>
        <linearGradient id="expenseTrendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2e5a8f" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#2e5a8f" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#expenseTrendFill)" />
      <path
        d={linePath}
        fill="none"
        stroke="#2e5a8f"
        strokeWidth={2}
        className="dark:hidden"
      />
      <path
        d={linePath}
        fill="none"
        stroke="#5b8fc7"
        strokeWidth={2}
        className="hidden dark:block"
      />
      {points.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={p.total > 0 ? 3 : 0}
          className="fill-steel-blue dark:fill-sky-accent"
        />
      ))}
    </svg>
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
      <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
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
      className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent disabled:opacity-60"
    />
  );
}

function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className="w-full appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer disabled:opacity-60"
    />
  );
}
