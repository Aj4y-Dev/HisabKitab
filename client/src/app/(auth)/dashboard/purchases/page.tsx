"use client";

import { useState, useMemo, type FormEvent, type ComponentType } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShoppingCart,
  Search,
  Plus,
  X,
  Trash2,
  ChevronDown,
  Wallet,
  Receipt,
  AlertTriangle,
  Users,
} from "lucide-react";

type PaymentStatus = "paid" | "due";

type SaleRecord = {
  id: string;
  invoiceNo: string;
  customer: string;
  description: string;
  amount: number;
  paymentStatus: PaymentStatus;
  date: string; // ISO yyyy-mm-dd
};

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

const INITIAL_SALES: SaleRecord[] = [
  {
    id: "1",
    invoiceNo: "INV-3101",
    customer: "Walk-in Customer",
    description: "Basmati Rice 5kg, Mustard Oil 1L",
    amount: 2450,
    paymentStatus: "paid",
    date: "2026-07-29",
  },
  {
    id: "2",
    invoiceNo: "INV-3102",
    customer: "Sita Gurung",
    description: "Surf Excel 1kg, Soap x4, Sugar 2kg",
    amount: 1380,
    paymentStatus: "due",
    date: "2026-07-28",
  },
  {
    id: "3",
    invoiceNo: "INV-3103",
    customer: "Ramesh Hardware",
    description: "Coca-Cola 250ml x5 crates",
    amount: 8750,
    paymentStatus: "due",
    date: "2026-07-27",
  },
  {
    id: "4",
    invoiceNo: "INV-3104",
    customer: "Walk-in Customer",
    description: "Wai Wai Noodles x10, Biscuits x8",
    amount: 960,
    paymentStatus: "paid",
    date: "2026-07-25",
  },
  {
    id: "5",
    invoiceNo: "INV-3105",
    customer: "Krishna Tea Stall",
    description: "Sugar 5kg, Milk Powder x3",
    amount: 3200,
    paymentStatus: "paid",
    date: "2026-07-20",
  },
  {
    id: "6",
    invoiceNo: "INV-3106",
    customer: "Sita Gurung",
    description: "Dettol Soap x2, Colgate x1",
    amount: 540,
    paymentStatus: "due",
    date: "2026-06-28",
  },
  {
    id: "7",
    invoiceNo: "INV-3107",
    customer: "Hotel Annapurna",
    description: "A4 Exercise Copy x30, Pens x50",
    amount: 4600,
    paymentStatus: "paid",
    date: "2026-06-15",
  },
  {
    id: "8",
    invoiceNo: "INV-3108",
    customer: "Ramesh Hardware",
    description: "Rice 25kg x2 sacks",
    amount: 6400,
    paymentStatus: "due",
    date: "2026-05-18",
  },
];

function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function daysSince(iso: string) {
  const then = new Date(iso);
  const now = new Date();
  then.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return Math.round((now.getTime() - then.getTime()) / (1000 * 60 * 60 * 24));
}

function isWithinRange(iso: string, range: "all" | "today" | "week" | "month") {
  if (range === "all") return true;
  const diffDays = daysSince(iso);
  if (range === "today") return diffDays === 0;
  if (range === "week") return diffDays >= 0 && diffDays <= 7;
  if (range === "month") return diffDays >= 0 && diffDays <= 30;
  return true;
}

export default function SalesPage() {
  const [sales, setSales] = useState<SaleRecord[]>(INITIAL_SALES);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>(
    "all",
  );
  const [dateRange, setDateRange] = useState<
    "all" | "today" | "week" | "month"
  >("all");
  const [showAddModal, setShowAddModal] = useState(false);

  const [newSale, setNewSale] = useState({
    customer: "",
    description: "",
    amount: "",
    paymentStatus: "paid" as PaymentStatus,
  });

  const filtered = useMemo(() => {
    return sales
      .filter((s) => {
        const matchesQuery =
          s.customer.toLowerCase().includes(query.toLowerCase()) ||
          s.invoiceNo.toLowerCase().includes(query.toLowerCase()) ||
          s.description.toLowerCase().includes(query.toLowerCase());
        const matchesStatus =
          statusFilter === "all" || s.paymentStatus === statusFilter;
        const matchesDate = isWithinRange(s.date, dateRange);
        return matchesQuery && matchesStatus && matchesDate;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [sales, query, statusFilter, dateRange]);

  const stats = useMemo(() => {
    const now = new Date();
    const salesThisMonth = sales
      .filter(
        (s) =>
          new Date(s.date).getMonth() === now.getMonth() &&
          new Date(s.date).getFullYear() === now.getFullYear(),
      )
      .reduce((sum, s) => sum + s.amount, 0);

    const khataDue = sales
      .filter((s) => s.paymentStatus === "due")
      .reduce((sum, s) => sum + s.amount, 0);

    const customerCount = new Set(
      sales
        .map((s) => s.customer)
        .filter((c) => c.toLowerCase() !== "walk-in customer"),
    ).size;

    const overdueCount = sales.filter(
      (s) => s.paymentStatus === "due" && daysSince(s.date) > 30,
    ).length;

    return { salesThisMonth, khataDue, customerCount, overdueCount };
  }, [sales]);

  function handleAddSale(e: FormEvent) {
    e.preventDefault();
    if (
      !newSale.customer.trim() ||
      !newSale.description.trim() ||
      !newSale.amount
    )
      return;

    const record: SaleRecord = {
      id: crypto.randomUUID(),
      invoiceNo: `INV-${3109 + sales.length}`,
      customer: newSale.customer.trim(),
      description: newSale.description.trim(),
      amount: Number(newSale.amount) || 0,
      paymentStatus: newSale.paymentStatus,
      date: new Date().toISOString().slice(0, 10),
    };

    setSales((prev) => [record, ...prev]);
    setNewSale({
      customer: "",
      description: "",
      amount: "",
      paymentStatus: "paid",
    });
    setShowAddModal(false);
  }

  function handleDelete(id: string) {
    setSales((prev) => prev.filter((s) => s.id !== id));
  }

  function handleTogglePaid(id: string) {
    setSales((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, paymentStatus: s.paymentStatus === "due" ? "paid" : "due" }
          : s,
      ),
    );
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Sales
          </h1>
          <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
            Bikri and khata (credit) from your customers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-steel-blue px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} />
          New sale
        </button>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Sales this month"
          value={formatNPR(stats.salesThisMonth)}
        />
        <StatCard
          icon={Receipt}
          label="Khata due (credit)"
          value={formatNPR(stats.khataDue)}
          accent={stats.khataDue > 0}
        />
        <StatCard
          icon={Users}
          label="Customers"
          value={stats.customerCount.toString()}
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue 30+ days"
          value={stats.overdueCount.toString()}
          accent={stats.overdueCount > 0}
        />
      </div>

      {/* Toolbar */}
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by customer, invoice no, or item..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>

        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | PaymentStatus)
            }
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All status</option>
            <option value="paid">Paid</option>
            <option value="due">Khata (Due)</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
        </div>

        <div className="relative">
          <select
            value={dateRange}
            onChange={(e) =>
              setDateRange(e.target.value as "all" | "today" | "week" | "month")
            }
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
        </div>
      </div>

      {/* Table */}
      <div className="mt-5 overflow-hidden rounded-xl border border-border dark:border-dark-border">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/50 dark:bg-dark-surface-2/50">
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Invoice No
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Customer
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Items
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Amount
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Status
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Date
              </th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-dark-surface">
            <AnimatePresence initial={false}>
              {filtered.map((s) => {
                const overdue =
                  s.paymentStatus === "due" && daysSince(s.date) > 30;
                return (
                  <motion.tr
                    key={s.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                  >
                    <td className="px-4 py-3 font-medium text-charcoal dark:text-dark-text">
                      {s.invoiceNo}
                    </td>
                    <td className="px-4 py-3 text-charcoal dark:text-dark-text">
                      {s.customer}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground dark:text-dark-muted">
                      {s.description}
                    </td>
                    <td className="px-4 py-3 font-medium text-charcoal dark:text-dark-text">
                      {formatNPR(s.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleTogglePaid(s.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          s.paymentStatus === "due"
                            ? "bg-marigold-light text-marigold-dark hover:bg-marigold/25 dark:bg-marigold/20 dark:text-marigold dark:hover:bg-marigold/30"
                            : "bg-pale-blue-grey text-steel-blue hover:bg-pale-blue-grey/70 dark:bg-dark-surface-2 dark:text-sky-accent dark:hover:bg-dark-surface-2/70"
                        }`}
                        title="Click to toggle payment status"
                      >
                        {overdue && (
                          <AlertTriangle
                            className="h-3 w-3"
                            strokeWidth={2.5}
                          />
                        )}
                        {s.paymentStatus === "due" ? "Khata" : "Paid"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground dark:text-dark-muted">
                      {formatDate(s.date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id)}
                          className="rounded-md p-1.5 text-muted-foreground dark:text-dark-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2} />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-center bg-white dark:bg-dark-surface">
            <ShoppingCart
              className="h-8 w-8 text-muted-foreground dark:text-dark-muted"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">
              No sales found
            </p>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">
              Try a different search or filter.
            </p>
          </div>
        )}
      </div>

      {/* New sale modal */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
            onClick={() => setShowAddModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-charcoal dark:text-dark-text">
                  New sale
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-md p-1 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" strokeWidth={2.25} />
                </button>
              </div>

              <form onSubmit={handleAddSale} className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Customer
                  </label>
                  <input
                    type="text"
                    required
                    value={newSale.customer}
                    onChange={(e) =>
                      setNewSale((f) => ({
                        ...f,
                        customer: e.target.value,
                      }))
                    }
                    placeholder="e.g. Walk-in Customer, Sita Gurung"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Items sold
                  </label>
                  <input
                    type="text"
                    required
                    value={newSale.description}
                    onChange={(e) =>
                      setNewSale((f) => ({
                        ...f,
                        description: e.target.value,
                      }))
                    }
                    placeholder="e.g. Rice 5kg, Sugar 2kg"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Amount (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={newSale.amount}
                      onChange={(e) =>
                        setNewSale((f) => ({
                          ...f,
                          amount: e.target.value,
                        }))
                      }
                      placeholder="0"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Payment status
                    </label>
                    <select
                      value={newSale.paymentStatus}
                      onChange={(e) =>
                        setNewSale((f) => ({
                          ...f,
                          paymentStatus: e.target.value as PaymentStatus,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                    >
                      <option value="paid">Paid</option>
                      <option value="due">Khata (Due)</option>
                    </select>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 rounded-lg border border-border dark:border-dark-border py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white hover:bg-sky-accent cursor-pointer"
                  >
                    Record sale
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: IconComponent;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${
            accent
              ? "bg-marigold-light dark:bg-marigold/20"
              : "bg-pale-blue-grey dark:bg-dark-surface-2"
          }`}
        >
          <Icon
            className={`h-4.5 w-4.5 ${
              accent
                ? "text-marigold-dark dark:text-marigold"
                : "text-steel-blue dark:text-sky-accent"
            }`}
            strokeWidth={2}
          />
        </div>
        <span className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
          {label}
        </span>
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
        {value}
      </p>
    </div>
  );
}
