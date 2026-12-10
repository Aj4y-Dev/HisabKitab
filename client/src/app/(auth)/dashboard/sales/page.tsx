"use client";

import { useState, useMemo, type FormEvent, type ComponentType } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Receipt,
  Search,
  Plus,
  X,
  Trash2,
  Wallet,
  Banknote,
  CircleDollarSign,
  ChevronDown,
  ShoppingBag,
} from "lucide-react";

type PaymentMethod = "cash" | "khata" | "digital";
type PaymentStatus = "paid" | "due";

type SaleRecord = {
  id: string;
  invoiceNo: string;
  customer: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  date: string; // ISO yyyy-mm-dd
};

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type PaymentMethodMeta = {
  label: string;
  className: string;
  icon: IconComponent;
};

const INITIAL_SALES: SaleRecord[] = [
  {
    id: "1",
    invoiceNo: "INV-1042",
    customer: "Walk-in",
    description: "Rice 25kg x1, Sugar 1kg x2",
    amount: 3430,
    paymentMethod: "cash",
    paymentStatus: "paid",
    date: "2026-07-30",
  },
  {
    id: "2",
    invoiceNo: "INV-1041",
    customer: "Sunita Gurung",
    description: "Mustard Oil 5L x2, Noodles x10",
    amount: 2100,
    paymentMethod: "khata",
    paymentStatus: "due",
    date: "2026-07-30",
  },
  {
    id: "3",
    invoiceNo: "INV-1040",
    customer: "Walk-in",
    description: "Coca-Cola 250ml x12",
    amount: 420,
    paymentMethod: "digital",
    paymentStatus: "paid",
    date: "2026-07-30",
  },
  {
    id: "4",
    invoiceNo: "INV-1039",
    customer: "Ramesh Thapa",
    description: "Surf Excel 1kg x1, Soap x3",
    amount: 375,
    paymentMethod: "khata",
    paymentStatus: "due",
    date: "2026-07-29",
  },
  {
    id: "5",
    invoiceNo: "INV-1038",
    customer: "Walk-in",
    description: "A4 Copy x5",
    amount: 200,
    paymentMethod: "cash",
    paymentStatus: "paid",
    date: "2026-07-29",
  },
  {
    id: "6",
    invoiceNo: "INV-1037",
    customer: "Bimala Karki",
    description: "Real Juice 1L x3, Toothpaste x2",
    amount: 730,
    paymentMethod: "khata",
    paymentStatus: "paid",
    date: "2026-07-28",
  },
  {
    id: "7",
    invoiceNo: "INV-1036",
    customer: "Walk-in",
    description: "Basmati Rice 25kg x1",
    amount: 3200,
    paymentMethod: "digital",
    paymentStatus: "paid",
    date: "2026-07-25",
  },
  {
    id: "8",
    invoiceNo: "INV-1035",
    customer: "Prakash Adhikari",
    description: "Sugar 1kg x5, Oil 5L x1",
    amount: 1525,
    paymentMethod: "khata",
    paymentStatus: "due",
    date: "2026-07-22",
  },
  {
    id: "9",
    invoiceNo: "INV-1034",
    customer: "Walk-in",
    description: "Coca-Cola 250ml x6, Noodles x4",
    amount: 290,
    paymentMethod: "cash",
    paymentStatus: "paid",
    date: "2026-07-18",
  },
  {
    id: "10",
    invoiceNo: "INV-1033",
    customer: "Anita Rai",
    description: "Dettol Soap x4, Toothpaste x1",
    amount: 315,
    paymentMethod: "khata",
    paymentStatus: "due",
    date: "2026-07-10",
  },
];

const PAYMENT_CONFIG: Record<PaymentMethod, PaymentMethodMeta> = {
  cash: {
    label: "Cash",
    className:
      "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
    icon: Banknote,
  },
  khata: {
    label: "Khata",
    className:
      "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
    icon: CircleDollarSign,
  },
  digital: {
    label: "Digital",
    className:
      "border border-border dark:border-dark-border bg-white dark:bg-dark-surface text-charcoal dark:text-dark-text",
    icon: Wallet,
  },
};

function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function formatDate(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, yesterday)) return "Yesterday";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function isWithinRange(iso: string, range: "all" | "today" | "week" | "month") {
  if (range === "all") return true;
  const date = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);

  const diffDays = Math.round(
    (today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (range === "today") return diffDays === 0;
  if (range === "week") return diffDays >= 0 && diffDays <= 7;
  if (range === "month") return diffDays >= 0 && diffDays <= 30;
  return true;
}

export default function SalesPage() {
  const [sales, setSales] = useState<SaleRecord[]>(INITIAL_SALES);
  const [query, setQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<"all" | PaymentMethod>(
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
    paymentMethod: "cash" as PaymentMethod,
    alreadyPaid: false,
  });

  const filtered = useMemo(() => {
    return sales
      .filter((sale) => {
        const matchesQuery =
          sale.customer.toLowerCase().includes(query.toLowerCase()) ||
          sale.invoiceNo.toLowerCase().includes(query.toLowerCase()) ||
          sale.description.toLowerCase().includes(query.toLowerCase());
        const matchesMethod =
          methodFilter === "all" || sale.paymentMethod === methodFilter;
        const matchesDate = isWithinRange(sale.date, dateRange);
        return matchesQuery && matchesMethod && matchesDate;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [sales, query, methodFilter, dateRange]);

  const stats = useMemo(() => {
    const todaysSales = sales
      .filter((s) => isWithinRange(s.date, "today"))
      .reduce((sum, s) => sum + s.amount, 0);
    const transactionCount = sales.length;
    const cashCollected = sales
      .filter((s) => s.paymentMethod === "cash")
      .reduce((sum, s) => sum + s.amount, 0);
    const khataDue = sales
      .filter((s) => s.paymentMethod === "khata" && s.paymentStatus === "due")
      .reduce((sum, s) => sum + s.amount, 0);
    return { todaysSales, transactionCount, cashCollected, khataDue };
  }, [sales]);

  function handleAddSale(e: FormEvent) {
    e.preventDefault();
    if (!newSale.description.trim() || !newSale.amount) return;

    const paymentStatus: PaymentStatus =
      newSale.paymentMethod === "khata"
        ? newSale.alreadyPaid
          ? "paid"
          : "due"
        : "paid";

    const record: SaleRecord = {
      id: crypto.randomUUID(),
      invoiceNo: `INV-${1043 + sales.length}`,
      customer: newSale.customer.trim() || "Walk-in",
      description: newSale.description.trim(),
      amount: Number(newSale.amount) || 0,
      paymentMethod: newSale.paymentMethod,
      paymentStatus,
      date: new Date().toISOString().slice(0, 10),
    };

    setSales((prev) => [record, ...prev]);
    setNewSale({
      customer: "",
      description: "",
      amount: "",
      paymentMethod: "cash",
      alreadyPaid: false,
    });
    setShowAddModal(false);
  }

  function handleDelete(id: string) {
    setSales((prev) => prev.filter((s) => s.id !== id));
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
            Every sale, cash or khata, in one place.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} />
          New sale
        </button>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Today's sales"
          value={formatNPR(stats.todaysSales)}
        />
        <StatCard
          icon={Receipt}
          label="Transactions"
          value={stats.transactionCount.toString()}
        />
        <StatCard
          icon={Banknote}
          label="Cash collected"
          value={formatNPR(stats.cashCollected)}
        />
        <StatCard
          icon={CircleDollarSign}
          label="Khata due"
          value={formatNPR(stats.khataDue)}
          accent={stats.khataDue > 0}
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
            placeholder="Search by customer, invoice, or item..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>

        <div className="relative">
          <select
            value={methodFilter}
            onChange={(e) =>
              setMethodFilter(e.target.value as "all" | PaymentMethod)
            }
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All payment types</option>
            <option value="cash">Cash</option>
            <option value="khata">Khata</option>
            <option value="digital">Digital</option>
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
                Invoice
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
                Payment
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
          <tbody>
            <AnimatePresence initial={false}>
              {filtered.map((sale) => {
                const method = PAYMENT_CONFIG[sale.paymentMethod];
                const MethodIcon = method.icon;
                return (
                  <motion.tr
                    key={sale.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/30"
                  >
                    <td className="px-4 py-3 font-medium text-charcoal dark:text-dark-text">
                      {sale.invoiceNo}
                    </td>
                    <td className="px-4 py-3 text-charcoal dark:text-dark-text">
                      {sale.customer}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground dark:text-dark-muted">
                      {sale.description}
                    </td>
                    <td className="px-4 py-3 font-medium text-charcoal dark:text-dark-text">
                      {formatNPR(sale.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${method.className}`}
                      >
                        <MethodIcon
                          className="h-3.5 w-3.5"
                          strokeWidth={2.25}
                        />
                        {method.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {sale.paymentStatus === "due" ? (
                        <span className="inline-flex items-center rounded-full bg-marigold-light dark:bg-marigold/20 px-2.5 py-1 text-xs font-semibold text-marigold-dark dark:text-marigold">
                          Due
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2 px-2.5 py-1 text-xs font-semibold text-steel-blue dark:text-sky-accent">
                          Paid
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground dark:text-dark-muted">
                      {formatDate(sale.date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleDelete(sale.id)}
                          className="rounded-md p-1.5 text-muted-foreground dark:text-dark-muted hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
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
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <ShoppingBag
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
                    value={newSale.customer}
                    onChange={(e) =>
                      setNewSale((f) => ({ ...f, customer: e.target.value }))
                    }
                    placeholder="Walk-in customer"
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
                      setNewSale((f) => ({ ...f, description: e.target.value }))
                    }
                    placeholder="e.g. Rice 25kg x1, Sugar 1kg x2"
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
                        setNewSale((f) => ({ ...f, amount: e.target.value }))
                      }
                      placeholder="0"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Payment method
                    </label>
                    <select
                      value={newSale.paymentMethod}
                      onChange={(e) =>
                        setNewSale((f) => ({
                          ...f,
                          paymentMethod: e.target.value as PaymentMethod,
                          alreadyPaid: false,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                    >
                      <option value="cash">Cash</option>
                      <option value="khata">Khata</option>
                      <option value="digital">Digital</option>
                    </select>
                  </div>
                </div>

                {newSale.paymentMethod === "khata" && (
                  <label className="flex items-center gap-2 text-sm text-charcoal dark:text-dark-text">
                    <input
                      type="checkbox"
                      checked={newSale.alreadyPaid}
                      onChange={(e) =>
                        setNewSale((f) => ({
                          ...f,
                          alreadyPaid: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-border dark:border-dark-border text-steel-blue dark:text-sky-accent focus:ring-steel-blue dark:focus:ring-sky-accent"
                    />
                    Customer already paid this khata sale
                  </label>
                )}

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
                    className="flex-1 rounded-lg bg-steel-blue dark:bg-sky-accent py-2.5 text-sm font-semibold text-white hover:bg-sky-accent dark:hover:bg-steel-blue cursor-pointer"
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
