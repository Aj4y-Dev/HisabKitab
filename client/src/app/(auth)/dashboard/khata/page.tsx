"use client";

import { useState, useMemo, type FormEvent, type ComponentType } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  BookOpen,
  Search,
  Plus,
  X,
  Trash2,
  ChevronDown,
  Wallet,
  Users,
  AlertTriangle,
  TrendingUp,
  ArrowDownCircle,
  ArrowUpCircle,
} from "lucide-react";

type EntryType = "debit" | "credit"; // debit = credit given to customer, credit = payment received

type KhataEntry = {
  id: string;
  type: EntryType;
  amount: number;
  note: string;
  date: string; // ISO yyyy-mm-dd
};

type Customer = {
  id: string;
  name: string;
  phone: string;
  entries: KhataEntry[];
};

type CustomerStatus = "due" | "settled";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: "c1",
    name: "Sunita Gurung",
    phone: "98410XXXXX",
    entries: [
      {
        id: "e1",
        type: "debit",
        amount: 2100,
        note: "Mustard Oil, Noodles",
        date: "2026-07-30",
      },
      {
        id: "e2",
        type: "debit",
        amount: 850,
        note: "Rice, Sugar",
        date: "2026-06-14",
      },
      {
        id: "e3",
        type: "credit",
        amount: 850,
        note: "Paid via eSewa",
        date: "2026-06-20",
      },
    ],
  },
  {
    id: "c2",
    name: "Ramesh Thapa",
    phone: "98510XXXXX",
    entries: [
      {
        id: "e4",
        type: "debit",
        amount: 375,
        note: "Surf Excel, Soap",
        date: "2026-07-29",
      },
    ],
  },
  {
    id: "c3",
    name: "Bimala Karki",
    phone: "98230XXXXX",
    entries: [
      {
        id: "e5",
        type: "debit",
        amount: 730,
        note: "Juice, Toothpaste",
        date: "2026-07-28",
      },
      {
        id: "e6",
        type: "credit",
        amount: 730,
        note: "Paid cash",
        date: "2026-07-28",
      },
    ],
  },
  {
    id: "c4",
    name: "Prakash Adhikari",
    phone: "98120XXXXX",
    entries: [
      {
        id: "e7",
        type: "debit",
        amount: 1525,
        note: "Sugar, Oil",
        date: "2026-05-30",
      },
      {
        id: "e8",
        type: "credit",
        amount: 500,
        note: "Partial payment",
        date: "2026-06-10",
      },
    ],
  },
  {
    id: "c5",
    name: "Anita Rai",
    phone: "98040XXXXX",
    entries: [
      {
        id: "e9",
        type: "debit",
        amount: 315,
        note: "Soap, Toothpaste",
        date: "2026-06-25",
      },
    ],
  },
  {
    id: "c6",
    name: "Kamal Shrestha",
    phone: "98650XXXXX",
    entries: [
      {
        id: "e10",
        type: "debit",
        amount: 1200,
        note: "Groceries",
        date: "2026-07-15",
      },
      {
        id: "e11",
        type: "credit",
        amount: 1200,
        note: "Paid full",
        date: "2026-07-20",
      },
    ],
  },
];

const ENTRY_TYPE_META: Record<
  EntryType,
  { label: string; className: string; icon: IconComponent }
> = {
  debit: {
    label: "Credit given",
    className:
      "bg-marigold-light text-marigold-dark dark:bg-marigold/20 dark:text-marigold",
    icon: ArrowUpCircle,
  },
  credit: {
    label: "Payment received",
    className:
      "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent",
    icon: ArrowDownCircle,
  },
};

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

function summarize(customer: Customer) {
  const balance = customer.entries.reduce(
    (sum, e) => sum + (e.type === "debit" ? e.amount : -e.amount),
    0,
  );
  const lastActivity = customer.entries.length
    ? customer.entries.reduce(
        (latest, e) => (e.date > latest ? e.date : latest),
        customer.entries[0].date,
      )
    : null;
  const oldestUnpaidDebitDate =
    customer.entries
      .filter((e) => e.type === "debit")
      .map((e) => e.date)
      .sort()[0] ?? null;

  const status: CustomerStatus = balance > 0 ? "due" : "settled";
  const isOverdue =
    status === "due" &&
    oldestUnpaidDebitDate !== null &&
    daysSince(oldestUnpaidDebitDate) > 30;

  return { balance, lastActivity, status, isOverdue };
}

export default function KhataPage() {
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CustomerStatus>(
    "all",
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [entryForm, setEntryForm] = useState({
    customerId: customers[0]?.id ?? "new",
    newCustomerName: "",
    newCustomerPhone: "",
    type: "debit" as EntryType,
    amount: "",
    note: "",
  });

  const rows = useMemo(() => {
    return customers
      .map((customer) => ({ customer, ...summarize(customer) }))
      .filter(({ customer, status }) => {
        const matchesQuery =
          customer.name.toLowerCase().includes(query.toLowerCase()) ||
          customer.phone.toLowerCase().includes(query.toLowerCase());
        const matchesStatus = statusFilter === "all" || status === statusFilter;
        return matchesQuery && matchesStatus;
      })
      .sort((a, b) => b.balance - a.balance);
  }, [customers, query, statusFilter]);

  const stats = useMemo(() => {
    const allSummaries = customers.map((c) => ({
      customer: c,
      ...summarize(c),
    }));
    const totalOutstanding = allSummaries
      .filter((s) => s.balance > 0)
      .reduce((sum, s) => sum + s.balance, 0);
    const customersWithDue = allSummaries.filter(
      (s) => s.status === "due",
    ).length;
    const overdueCount = allSummaries.filter((s) => s.isOverdue).length;

    const now = new Date();
    const collectedThisMonth = customers
      .flatMap((c) => c.entries)
      .filter(
        (e) =>
          e.type === "credit" &&
          new Date(e.date).getMonth() === now.getMonth() &&
          new Date(e.date).getFullYear() === now.getFullYear(),
      )
      .reduce((sum, e) => sum + e.amount, 0);

    return {
      totalOutstanding,
      customersWithDue,
      overdueCount,
      collectedThisMonth,
    };
  }, [customers]);

  function handleAddEntry(e: FormEvent) {
    e.preventDefault();
    if (!entryForm.amount) return;

    const entry: KhataEntry = {
      id: crypto.randomUUID(),
      type: entryForm.type,
      amount: Number(entryForm.amount) || 0,
      note:
        entryForm.note.trim() ||
        (entryForm.type === "debit" ? "Credit given" : "Payment received"),
      date: new Date().toISOString().slice(0, 10),
    };

    if (entryForm.customerId === "new") {
      if (!entryForm.newCustomerName.trim()) return;
      const newCustomer: Customer = {
        id: crypto.randomUUID(),
        name: entryForm.newCustomerName.trim(),
        phone: entryForm.newCustomerPhone.trim(),
        entries: [entry],
      };
      setCustomers((prev) => [newCustomer, ...prev]);
    } else {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === entryForm.customerId
            ? { ...c, entries: [entry, ...c.entries] }
            : c,
        ),
      );
    }

    setEntryForm({
      customerId: entryForm.customerId,
      newCustomerName: "",
      newCustomerPhone: "",
      type: "debit",
      amount: "",
      note: "",
    });
    setShowAddModal(false);
  }

  function handleDeleteEntry(customerId: string, entryId: string) {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? { ...c, entries: c.entries.filter((e) => e.id !== entryId) }
          : c,
      ),
    );
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Khata
          </h1>
          <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
            Your digital ledger book for customer credit.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-steel-blue px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} />
          New entry
        </button>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Total outstanding"
          value={formatNPR(stats.totalOutstanding)}
          accent={stats.totalOutstanding > 0}
        />
        <StatCard
          icon={Users}
          label="Customers with due"
          value={stats.customersWithDue.toString()}
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue 30+ days"
          value={stats.overdueCount.toString()}
          accent={stats.overdueCount > 0}
        />
        <StatCard
          icon={TrendingUp}
          label="Collected this month"
          value={formatNPR(stats.collectedThisMonth)}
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
            placeholder="Search by name or phone..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>

        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | CustomerStatus)
            }
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All customers</option>
            <option value="due">Has due</option>
            <option value="settled">Settled</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
        </div>
      </div>

      {/* Customer ledger list */}
      <div className="mt-5 overflow-hidden rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface">
        {rows.map(
          ({ customer, balance, lastActivity, status, isOverdue }, idx) => {
            const isExpanded = expandedId === customer.id;
            const sortedEntries = [...customer.entries].sort((a, b) =>
              a.date < b.date ? 1 : -1,
            );

            return (
              <div
                key={customer.id}
                className={
                  idx !== 0
                    ? "border-t border-border dark:border-dark-border"
                    : ""
                }
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : customer.id)}
                  className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40 cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted-foreground dark:text-dark-muted transition-transform ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                      strokeWidth={2.25}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-charcoal dark:text-dark-text">
                        {customer.name}
                      </p>
                      <p className="text-xs text-muted-foreground dark:text-dark-muted">
                        {customer.phone}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-4">
                    <span className="hidden text-xs text-muted-foreground dark:text-dark-muted sm:inline">
                      {lastActivity ? formatDate(lastActivity) : "—"}
                    </span>

                    {isOverdue && (
                      <span className="hidden items-center gap-1 rounded-full bg-marigold-light dark:bg-marigold/20 px-2.5 py-1 text-xs font-semibold text-marigold-dark dark:text-marigold md:inline-flex">
                        <AlertTriangle className="h-3 w-3" strokeWidth={2.5} />
                        Overdue
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                        status === "due"
                          ? "bg-marigold-light text-marigold-dark dark:bg-marigold/20 dark:text-marigold"
                          : "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent"
                      }`}
                    >
                      {status === "due" ? "Due" : "Settled"}
                    </span>

                    <span className="w-24 text-right text-sm font-semibold text-charcoal dark:text-dark-text">
                      {formatNPR(Math.abs(balance))}
                    </span>
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden bg-pale-blue-grey/20 dark:bg-dark-surface-2/30"
                    >
                      <div className="space-y-2 px-4 py-3 pl-11">
                        {sortedEntries.length === 0 && (
                          <p className="text-xs text-muted-foreground dark:text-dark-muted">
                            No entries yet.
                          </p>
                        )}
                        {sortedEntries.map((entry) => {
                          const meta = ENTRY_TYPE_META[entry.type];
                          const EntryIcon = meta.icon;
                          return (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-3 rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${meta.className}`}
                                >
                                  <EntryIcon
                                    className="h-3 w-3"
                                    strokeWidth={2.5}
                                  />
                                  {meta.label}
                                </span>
                                <span className="truncate text-xs text-muted-foreground dark:text-dark-muted">
                                  {entry.note}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                <span className="text-xs text-muted-foreground dark:text-dark-muted">
                                  {formatDate(entry.date)}
                                </span>
                                <span
                                  className={`text-sm font-semibold ${
                                    entry.type === "debit"
                                      ? "text-marigold-dark dark:text-marigold"
                                      : "text-steel-blue dark:text-sky-accent"
                                  }`}
                                >
                                  {entry.type === "debit" ? "+" : "−"}
                                  {formatNPR(entry.amount)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteEntry(customer.id, entry.id)
                                  }
                                  className="rounded-md p-1 text-muted-foreground dark:text-dark-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400 cursor-pointer"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    strokeWidth={2}
                                  />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          },
        )}

        {rows.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <BookOpen
              className="h-8 w-8 text-muted-foreground dark:text-dark-muted"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">
              No customers found
            </p>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">
              Try a different search or filter.
            </p>
          </div>
        )}
      </div>

      {/* New entry modal */}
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
                  New khata entry
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-md p-1 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" strokeWidth={2.25} />
                </button>
              </div>

              <form onSubmit={handleAddEntry} className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Customer
                  </label>
                  <select
                    value={entryForm.customerId}
                    onChange={(e) =>
                      setEntryForm((f) => ({
                        ...f,
                        customerId: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="new">+ Add new customer</option>
                  </select>
                </div>

                {entryForm.customerId === "new" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                        Name
                      </label>
                      <input
                        type="text"
                        required
                        value={entryForm.newCustomerName}
                        onChange={(e) =>
                          setEntryForm((f) => ({
                            ...f,
                            newCustomerName: e.target.value,
                          }))
                        }
                        placeholder="Customer name"
                        className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                        Phone
                      </label>
                      <input
                        type="tel"
                        value={entryForm.newCustomerPhone}
                        onChange={(e) =>
                          setEntryForm((f) => ({
                            ...f,
                            newCustomerPhone: e.target.value,
                          }))
                        }
                        placeholder="98XXXXXXXX"
                        className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Entry type
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEntryForm((f) => ({ ...f, type: "debit" }))
                      }
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-sm font-medium transition-colors cursor-pointer ${
                        entryForm.type === "debit"
                          ? "border-marigold bg-marigold-light text-marigold-dark dark:bg-marigold/20 dark:text-marigold"
                          : "border-border dark:border-dark-border text-muted-foreground dark:text-dark-muted hover:border-steel-blue dark:hover:border-sky-accent"
                      }`}
                    >
                      <ArrowUpCircle className="h-4 w-4" strokeWidth={2.25} />
                      Gave credit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEntryForm((f) => ({ ...f, type: "credit" }))
                      }
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-sm font-medium transition-colors cursor-pointer ${
                        entryForm.type === "credit"
                          ? "border-steel-blue bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent dark:border-sky-accent"
                          : "border-border dark:border-dark-border text-muted-foreground dark:text-dark-muted hover:border-steel-blue dark:hover:border-sky-accent"
                      }`}
                    >
                      <ArrowDownCircle className="h-4 w-4" strokeWidth={2.25} />
                      Received payment
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Amount (Rs.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={entryForm.amount}
                    onChange={(e) =>
                      setEntryForm((f) => ({ ...f, amount: e.target.value }))
                    }
                    placeholder="0"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    value={entryForm.note}
                    onChange={(e) =>
                      setEntryForm((f) => ({ ...f, note: e.target.value }))
                    }
                    placeholder="e.g. Rice, Sugar"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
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
                    Save entry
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
