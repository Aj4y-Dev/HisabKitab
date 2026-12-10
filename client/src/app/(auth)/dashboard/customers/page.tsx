"use client";

import {
  useMemo,
  useState,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Plus,
  Search,
  ListFilter,
  Users,
  UserPlus,
  UserCheck,
  BookOpen,
  Wallet,
  BarChart3,
  Eye,
  Pencil,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Phone,
  Mail,
  MapPin,
  Trophy,
  TrendingUp,
  Receipt,
  ShoppingCart,
  Send,
  Printer,
  Download,
  Clock,
  StickyNote,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type CustomerType = "walk-in" | "regular" | "wholesale" | "vip";
type CustomerStatus = "active" | "inactive";

type Customer = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address: string;
  type: CustomerType;
  panVat?: string;
  notes?: string;
  creditLimit: number;
  totalPurchases: number;
  outstandingKhata: number;
  lastPurchaseDate: string; // ISO date
  lifetimeSpending: number;
  status: CustomerStatus;
  registeredDate: string; // ISO date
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
function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}
function formatDateLabel(dateStr: string) {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const CUSTOMER_TYPE_META: Record<
  CustomerType,
  { label: string; tone: string }
> = {
  "walk-in": {
    label: "Walk-in",
    tone: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
  },
  regular: {
    label: "Regular",
    tone: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  },
  wholesale: {
    label: "Wholesale",
    tone: "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  },
  vip: {
    label: "VIP",
    tone: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
  },
};

const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: "1",
    name: "Ramesh Store",
    phone: "9801112233",
    email: "ramesh.store@example.com",
    address: "Putalisadak, Kathmandu",
    type: "wholesale",
    creditLimit: 30000,
    totalPurchases: 42,
    outstandingKhata: 0,
    lastPurchaseDate: addDays(-2),
    lifetimeSpending: 184500,
    status: "active",
    registeredDate: addDays(-320),
  },
  {
    id: "2",
    name: "Sita Sharma",
    phone: "9812223344",
    address: "Baneshwor, Kathmandu",
    type: "regular",
    creditLimit: 5000,
    totalPurchases: 18,
    outstandingKhata: 0,
    lastPurchaseDate: addDays(0),
    lifetimeSpending: 24500,
    status: "active",
    registeredDate: addDays(-210),
  },
  {
    id: "3",
    name: "Hari Thapa",
    phone: "9823334455",
    email: "hari.thapa@example.com",
    address: "Koteshwor, Kathmandu",
    type: "regular",
    creditLimit: 8000,
    totalPurchases: 11,
    outstandingKhata: 950,
    lastPurchaseDate: addDays(-2),
    lifetimeSpending: 15800,
    status: "active",
    registeredDate: addDays(-180),
  },
  {
    id: "4",
    name: "Green Valley Hotel",
    phone: "9841556677",
    email: "accounts@greenvalley.com.np",
    address: "Thamel, Kathmandu",
    type: "wholesale",
    creditLimit: 50000,
    totalPurchases: 27,
    outstandingKhata: 12400,
    lastPurchaseDate: addDays(0),
    lifetimeSpending: 312000,
    status: "active",
    registeredDate: addDays(-400),
  },
  {
    id: "5",
    name: "Bikash KC",
    phone: "9856667788",
    address: "Kalanki, Kathmandu",
    type: "regular",
    creditLimit: 6000,
    totalPurchases: 9,
    outstandingKhata: 1800,
    lastPurchaseDate: addDays(-1),
    lifetimeSpending: 11200,
    status: "active",
    registeredDate: addDays(-95),
  },
  {
    id: "6",
    name: "Sunita Gurung",
    phone: "9867778899",
    address: "Balkhu, Kathmandu",
    type: "regular",
    creditLimit: 5000,
    totalPurchases: 6,
    outstandingKhata: 3200,
    lastPurchaseDate: addDays(-6),
    lifetimeSpending: 8900,
    status: "active",
    registeredDate: addDays(-60),
  },
  {
    id: "7",
    name: "Pashupati Hostel",
    phone: "9878889900",
    email: "warden@pashupatihostel.com",
    address: "Chabahil, Kathmandu",
    type: "wholesale",
    creditLimit: 40000,
    totalPurchases: 15,
    outstandingKhata: 0,
    lastPurchaseDate: addDays(-4),
    lifetimeSpending: 156200,
    status: "active",
    registeredDate: addDays(-260),
  },
  {
    id: "8",
    name: "Maya Supply",
    phone: "9889990011",
    address: "Gongabu, Kathmandu",
    type: "wholesale",
    creditLimit: 25000,
    totalPurchases: 8,
    outstandingKhata: 4100,
    lastPurchaseDate: addDays(-9),
    lifetimeSpending: 67300,
    status: "active",
    registeredDate: addDays(-140),
  },
  {
    id: "9",
    name: "Krishna Lal",
    phone: "9800001122",
    address: "Dillibazar, Kathmandu",
    type: "walk-in",
    creditLimit: 0,
    totalPurchases: 3,
    outstandingKhata: 0,
    lastPurchaseDate: addDays(-25),
    lifetimeSpending: 2400,
    status: "inactive",
    registeredDate: addDays(-45),
  },
  {
    id: "10",
    name: "Anjali Rai",
    phone: "9811112200",
    email: "anjali.rai@example.com",
    address: "Bouddha, Kathmandu",
    type: "vip",
    creditLimit: 15000,
    totalPurchases: 34,
    outstandingKhata: 0,
    lastPurchaseDate: addDays(0),
    lifetimeSpending: 98700,
    status: "active",
    registeredDate: addDays(-500),
  },
  {
    id: "11",
    name: "Deepak Traders",
    phone: "9822223311",
    address: "Naxal, Kathmandu",
    type: "wholesale",
    creditLimit: 35000,
    totalPurchases: 12,
    outstandingKhata: 8600,
    lastPurchaseDate: addDays(-15),
    lifetimeSpending: 143200,
    status: "inactive",
    registeredDate: addDays(-380),
  },
  {
    id: "12",
    name: "Puja Adhikari",
    phone: "9833334422",
    address: "Lazimpat, Kathmandu",
    type: "walk-in",
    creditLimit: 0,
    totalPurchases: 2,
    outstandingKhata: 0,
    lastPurchaseDate: addDays(-40),
    lifetimeSpending: 1350,
    status: "inactive",
    registeredDate: addDays(-40),
  },
];

type LedgerEntry = {
  id: string;
  type: "sale" | "payment" | "khata-due";
  amount: number;
  date: string;
  note: string;
};

// Deterministic mock ledger derived from the customer's own numbers —
// swap for a real fetch keyed by customer.id once wired to the API.
function buildLedger(customer: Customer): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  const count = Math.min(customer.totalPurchases, 5);
  for (let i = 0; i < count; i++) {
    entries.push({
      id: `${customer.id}-sale-${i}`,
      type: "sale",
      amount: Math.round(customer.lifetimeSpending / customer.totalPurchases),
      date: addDays(-(i * 4 + 1)),
      note: "Counter sale",
    });
  }
  if (customer.outstandingKhata > 0) {
    entries.unshift({
      id: `${customer.id}-due`,
      type: "khata-due",
      amount: customer.outstandingKhata,
      date: addDays(-2),
      note: "Outstanding khata balance",
    });
  } else if (customer.totalPurchases > 0) {
    entries.push({
      id: `${customer.id}-payment`,
      type: "payment",
      amount: Math.round(customer.lifetimeSpending * 0.15),
      date: addDays(-10),
      note: "Khata settled in full",
    });
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

type PaymentStatusFilter = "all" | "outstanding" | "clear";
type TypeFilter = "all" | CustomerType;

const PAGE_SIZE = 6;

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [paymentFilter, setPaymentFilter] =
    useState<PaymentStatusFilter>("all");
  const [regFrom, setRegFrom] = useState("");
  const [regTo, setRegTo] = useState("");
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [drawerCustomer, setDrawerCustomer] = useState<Customer | null>(null);

  const today = todayISO();

  // Summary
  const summary = useMemo(() => {
    const total = customers.length;
    const newThisMonth = customers.filter((c) =>
      c.registeredDate.startsWith(today.slice(0, 7)),
    ).length;
    const active = customers.filter((c) => c.status === "active").length;
    const withOutstanding = customers.filter((c) => c.outstandingKhata > 0);
    const totalOutstanding = withOutstanding.reduce(
      (s, c) => s + c.outstandingKhata,
      0,
    );
    const avgSpending =
      customers.length > 0
        ? customers.reduce((s, c) => s + c.lifetimeSpending, 0) /
          customers.length
        : 0;
    return {
      total,
      newThisMonth,
      active,
      withOutstandingCount: withOutstanding.length,
      totalOutstanding,
      avgSpending,
    };
  }, [customers, today]);

  //Analytics data
  const topByRevenue = useMemo(
    () =>
      [...customers]
        .sort((a, b) => b.lifetimeSpending - a.lifetimeSpending)
        .slice(0, 5),
    [customers],
  );
  const topByOutstanding = useMemo(
    () =>
      [...customers]
        .filter((c) => c.outstandingKhata > 0)
        .sort((a, b) => b.outstandingKhata - a.outstandingKhata)
        .slice(0, 5),
    [customers],
  );
  const growthData = useMemo(() => {
    // Mock 6-month new-customer growth
    return [
      { label: "Mar", value: 4 },
      { label: "Apr", value: 6 },
      { label: "May", value: 5 },
      { label: "Jun", value: 8 },
      { label: "Jul", value: 7 },
      { label: "Aug", value: summary.newThisMonth || 3 },
    ];
  }, [summary.newThisMonth]);
  const purchaseTrend = useMemo(() => {
    return Array.from({ length: 8 }, (_, i) => ({
      label: `W${i + 1}`,
      value: 15000 + Math.round(Math.sin(i) * 4000) + i * 1200,
    }));
  }, []);

  // ---- Filtering + pagination ----
  const filtered = useMemo(() => {
    return customers.filter((c) => {
      const q = query.trim().toLowerCase();
      const matchesQuery =
        q.length === 0 ||
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email ?? "").toLowerCase().includes(q);
      const matchesType = typeFilter === "all" || c.type === typeFilter;
      const matchesPayment =
        paymentFilter === "all" ||
        (paymentFilter === "outstanding" && c.outstandingKhata > 0) ||
        (paymentFilter === "clear" && c.outstandingKhata === 0);
      const matchesFrom = !regFrom || c.registeredDate >= regFrom;
      const matchesTo = !regTo || c.registeredDate <= regTo;
      return (
        matchesQuery &&
        matchesType &&
        matchesPayment &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [customers, query, typeFilter, paymentFilter, regFrom, regTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function resetPage() {
    setPage(1);
  }

  function handleAddCustomer(
    newCustomer: Omit<
      Customer,
      | "id"
      | "totalPurchases"
      | "outstandingKhata"
      | "lastPurchaseDate"
      | "lifetimeSpending"
      | "status"
      | "registeredDate"
    >,
  ) {
    setCustomers((list) => [
      {
        ...newCustomer,
        id: crypto.randomUUID(),
        totalPurchases: 0,
        outstandingKhata: 0,
        lastPurchaseDate: today,
        lifetimeSpending: 0,
        status: "active",
        registeredDate: today,
      },
      ...list,
    ]);
    setAddOpen(false);
  }

  function deleteCustomer(id: string) {
    if (confirm("Delete this customer record? This cannot be undone.")) {
      setCustomers((list) => list.filter((c) => c.id !== id));
    }
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Customers
          </h1>
          <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
            Manage relationships, track khata, and see every customer at a
            glance.
          </p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Add Customer
        </button>
      </div>

      {/* Summary cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          icon={Users}
          label="Total customers"
          value={summary.total.toString()}
        />
        <StatCard
          icon={UserPlus}
          label="New this month"
          value={summary.newThisMonth.toString()}
          tone="blue"
        />
        <StatCard
          icon={UserCheck}
          label="Active customers"
          value={summary.active.toString()}
          tone="green"
        />
        <StatCard
          icon={BookOpen}
          label="With outstanding khata"
          value={summary.withOutstandingCount.toString()}
          tone="marigold"
        />
        <StatCard
          icon={Wallet}
          label="Total outstanding"
          value={formatNPR(summary.totalOutstanding)}
          tone="marigold"
        />
        <StatCard
          icon={BarChart3}
          label="Avg. customer spending"
          value={formatNPR(Math.round(summary.avgSpending))}
          tone="blue"
        />
      </div>

      {/* Analytics widgets */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-marigold" strokeWidth={2.25} />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Top Customers by Revenue
            </h2>
          </div>
          <div className="mt-5">
            <HorizontalBarList
              data={topByRevenue.map((c) => ({
                label: c.name,
                value: c.lifetimeSpending,
              }))}
              formatValue={formatNPR}
              barClassName="bg-steel-blue dark:bg-sky-accent"
            />
          </div>
        </div>

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 text-red-500 dark:text-red-400"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Highest Outstanding Balance
            </h2>
          </div>
          <div className="mt-5">
            {topByOutstanding.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground dark:text-dark-muted">
                No outstanding khata right now.
              </p>
            ) : (
              <HorizontalBarList
                data={topByOutstanding.map((c) => ({
                  label: c.name,
                  value: c.outstandingKhata,
                }))}
                formatValue={formatNPR}
                barClassName="bg-red-500"
              />
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <TrendingUp
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              New Customer Growth
            </h2>
          </div>
          <div className="mt-5">
            <SimpleLineChart
              data={growthData}
              strokeClassName="stroke-emerald-500"
            />
          </div>
        </div>

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <ShoppingCart
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Customer Purchase Trends
            </h2>
          </div>
          <div className="mt-5">
            <SimpleLineChart
              data={purchaseTrend}
              strokeClassName="stroke-steel-blue dark:stroke-sky-accent"
              formatValue={formatNPR}
            />
          </div>
        </div>
      </div>

      {/* Search + filters */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPage();
            }}
            placeholder="Search by name, phone, or email..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors placeholder:text-muted-foreground dark:placeholder:text-dark-muted focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>

        <Select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as TypeFilter);
            resetPage();
          }}
        >
          <option value="all">All customer types</option>
          {(Object.keys(CUSTOMER_TYPE_META) as CustomerType[]).map((t) => (
            <option key={t} value={t}>
              {CUSTOMER_TYPE_META[t].label}
            </option>
          ))}
        </Select>

        <Select
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value as PaymentStatusFilter);
            resetPage();
          }}
        >
          <option value="all">All payment statuses</option>
          <option value="outstanding">Outstanding khata</option>
          <option value="clear">Fully cleared</option>
        </Select>

        <input
          type="date"
          value={regFrom}
          onChange={(e) => {
            setRegFrom(e.target.value);
            resetPage();
          }}
          className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
        />
        <span className="text-xs text-muted-foreground dark:text-dark-muted">to</span>
        <input
          type="date"
          value={regTo}
          onChange={(e) => {
            setRegTo(e.target.value);
            resetPage();
          }}
          className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
        />

        {(query ||
          typeFilter !== "all" ||
          paymentFilter !== "all" ||
          regFrom ||
          regTo) && (
          <button
            onClick={() => {
              setQuery("");
              setTypeFilter("all");
              setPaymentFilter("all");
              setRegFrom("");
              setRegTo("");
              resetPage();
            }}
            className="flex items-center gap-1 text-xs font-medium text-steel-blue transition-colors hover:text-sky-accent dark:text-sky-accent dark:hover:text-steel-blue"
          >
            <ListFilter className="h-3.5 w-3.5" strokeWidth={2.25} />
            Clear filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="mt-4 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 text-left text-muted-foreground dark:text-dark-muted">
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-5 py-3 font-medium">Contact</th>
                <th className="px-5 py-3 font-medium">Purchases</th>
                <th className="px-5 py-3 font-medium">Outstanding</th>
                <th className="px-5 py-3 font-medium">Last purchase</th>
                <th className="px-5 py-3 font-medium">Lifetime spend</th>
                <th className="px-5 py-3 font-medium">Status</th>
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
                    No customers match your filters.
                  </td>
                </tr>
              ) : (
                paginated.map((customer) => {
                  const typeMeta = CUSTOMER_TYPE_META[customer.type];
                  const isOverdue = customer.outstandingKhata > 0;
                  return (
                    <tr
                      key={customer.id}
                      className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-charcoal dark:text-dark-text">
                          {customer.name}
                        </p>
                        <Badge className={`mt-1 ${typeMeta.tone}`}>
                          {typeMeta.label}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground dark:text-dark-muted">
                        <p>{customer.phone}</p>
                        {customer.email && (
                          <p className="text-xs">{customer.email}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground dark:text-dark-muted">
                        {customer.totalPurchases}
                      </td>
                      <td className="px-5 py-3.5">
                        {isOverdue ? (
                          <span className="flex items-center gap-1 font-medium text-red-500 dark:text-red-400">
                            <AlertTriangle
                              className="h-3.5 w-3.5"
                              strokeWidth={2.5}
                            />
                            {formatNPR(customer.outstandingKhata)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground dark:text-dark-muted">
                            Rs. 0
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground dark:text-dark-muted">
                        {formatDateLabel(customer.lastPurchaseDate)}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                        {formatNPR(customer.lifetimeSpending)}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          className={
                            customer.status === "active"
                              ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              : "bg-pale-blue-grey dark:bg-dark-surface-2 text-muted-foreground dark:text-dark-muted"
                          }
                        >
                          {customer.status === "active" ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <IconButton
                            icon={Eye}
                            label="View ledger"
                            onClick={() => setDrawerCustomer(customer)}
                          />
                          <IconButton
                            icon={Pencil}
                            label="Edit"
                            onClick={() => setDrawerCustomer(customer)}
                          />
                          <IconButton
                            icon={Trash2}
                            label="Delete"
                            onClick={() => deleteCustomer(customer.id)}
                            danger
                          />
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

      {addOpen && (
        <AddCustomerModal
          onClose={() => setAddOpen(false)}
          onSubmit={handleAddCustomer}
        />
      )}
      {drawerCustomer && (
        <CustomerDrawer
          customer={drawerCustomer}
          ledger={buildLedger(drawerCustomer)}
          onClose={() => setDrawerCustomer(null)}
        />
      )}
    </div>
  );
}

//Reusable primitives

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: IconComponent;
  label: string;
  value: string;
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
    </div>
  );
}

function Badge({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${className}`}
    >
      {children}
    </span>
  );
}

function IconButton({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: IconComponent;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`rounded-lg p-1.5 text-muted-foreground transition-colors dark:text-dark-muted ${
        danger
          ? "hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
          : "hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
      }`}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
    </button>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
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
      className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
    />
  );
}

function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
    />
  );
}

//Analytics widgets

function HorizontalBarList({
  data,
  formatValue,
  barClassName,
}: {
  data: { label: string; value: number }[];
  formatValue: (n: number) => string;
  barClassName: string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-3">
      {data.map((d) => (
        <div key={d.label}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-charcoal dark:text-dark-text">
              {d.label}
            </span>
            <span className="text-muted-foreground dark:text-dark-muted">
              {formatValue(d.value)}
            </span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
            <div
              className={`h-full rounded-full ${barClassName}`}
              style={{ width: `${(d.value / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function SimpleLineChart({
  data,
  strokeClassName,
  formatValue,
}: {
  data: { label: string; value: number }[];
  strokeClassName: string;
  formatValue?: (n: number) => string;
}) {
  const width = 480;
  const height = 140;
  const paddingX = 8;
  const paddingY = 16;
  const max = Math.max(...data.map((d) => d.value), 1);

  const points = data.map((d, i) => ({
    x: paddingX + (i / (data.length - 1)) * (width - paddingX * 2),
    y: height - paddingY - (d.value / max) * (height - paddingY * 2),
    ...d,
  }));
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");

  return (
    <div>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="overflow-visible"
      >
        <path
          d={path}
          fill="none"
          strokeWidth={2}
          className={strokeClassName}
        />
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={2.5}
            className={strokeClassName.replace("stroke-", "fill-")}
          />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground dark:text-dark-muted">
        {data.map((d) => (
          <span key={d.label}>
            {formatValue
              ? formatValue(d.value) === d.label
                ? d.label
                : d.label
              : d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

//Add customer modal

type NewCustomerInput = Omit<
  Customer,
  | "id"
  | "totalPurchases"
  | "outstandingKhata"
  | "lastPurchaseDate"
  | "lifetimeSpending"
  | "status"
  | "registeredDate"
>;

function AddCustomerModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (customer: NewCustomerInput) => void;
}) {
  const [form, setForm] = useState<NewCustomerInput>({
    name: "",
    phone: "",
    email: "",
    address: "",
    type: "regular",
    panVat: "",
    notes: "",
    creditLimit: 5000,
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !form.address.trim()) return;
    onSubmit(form);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
        <div className="flex items-center justify-between border-b border-border dark:border-dark-border pb-4">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
            Add customer
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
          >
            <X className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <Field label="Customer name">
            <TextInput
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Ramesh Store"
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone number">
              <TextInput
                value={form.phone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, phone: e.target.value }))
                }
                placeholder="98XXXXXXXX"
                required
              />
            </Field>
            <Field label="Email (optional)">
              <TextInput
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, email: e.target.value }))
                }
                placeholder="name@example.com"
              />
            </Field>
          </div>

          <Field label="Address">
            <TextInput
              value={form.address}
              onChange={(e) =>
                setForm((f) => ({ ...f, address: e.target.value }))
              }
              placeholder="Street, area, city"
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Customer type">
              <Select
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    type: e.target.value as CustomerType,
                  }))
                }
                className="w-full"
              >
                {(Object.keys(CUSTOMER_TYPE_META) as CustomerType[]).map(
                  (t) => (
                    <option key={t} value={t}>
                      {CUSTOMER_TYPE_META[t].label}
                    </option>
                  ),
                )}
              </Select>
            </Field>
            <Field label="Credit limit (Rs.)">
              <TextInput
                type="number"
                min="0"
                value={form.creditLimit}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    creditLimit: Number(e.target.value),
                  }))
                }
              />
            </Field>
          </div>

          <Field label="PAN / VAT (optional)">
            <TextInput
              value={form.panVat}
              onChange={(e) =>
                setForm((f) => ({ ...f, panVat: e.target.value }))
              }
              placeholder="123456789"
            />
          </Field>

          <Field label="Notes (optional)">
            <textarea
              value={form.notes}
              onChange={(e) =>
                setForm((f) => ({ ...f, notes: e.target.value }))
              }
              rows={2}
              placeholder="Any useful context about this customer..."
              className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
            />
          </Field>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border dark:border-dark-border px-4 py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
            >
              Add customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

//Customer profile drawer

type DrawerTab = "overview" | "purchases" | "ledger" | "notes";

function CustomerDrawer({
  customer,
  ledger,
  onClose,
}: {
  customer: Customer;
  ledger: LedgerEntry[];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<DrawerTab>("overview");
  const typeMeta = CUSTOMER_TYPE_META[customer.type];

  function exportLedger() {
    const rows = [
      ["Date", "Type", "Amount", "Note"],
      ...ledger.map((e) => [e.date, e.type, e.amount.toString(), e.note]),
    ];
    const csv = rows
      .map((r) => r.map((cell) => `"${cell}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${customer.name.replace(/\s+/g, "-")}-ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-charcoal/50">
      <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white dark:bg-dark-surface">
        {/* Header */}
        <div className="border-b border-border dark:border-dark-border p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-charcoal dark:text-dark-text">
                  {customer.name}
                </h2>
                <Badge className={typeMeta.tone}>{typeMeta.label}</Badge>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground dark:text-dark-muted">
                <span className="flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" strokeWidth={2} />
                  {customer.phone}
                </span>
                {customer.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5" strokeWidth={2} />
                    {customer.email}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={2} />
                  {customer.address}
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
            >
              <X className="h-4 w-4" strokeWidth={2.25} />
            </button>
          </div>

          {/* Quick actions */}
          <div className="mt-4 flex flex-wrap gap-2">
            <QuickAction icon={Wallet} label="Record Payment" />
            <QuickAction icon={ShoppingCart} label="Create Sale" />
            <QuickAction icon={Send} label="Send Reminder" />
            <QuickAction
              icon={Printer}
              label="Print Statement"
              onClick={() => window.print()}
            />
            <QuickAction
              icon={Download}
              label="Export Ledger"
              onClick={exportLedger}
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-border dark:border-dark-border px-5 pt-3">
          <DrawerTabButton
            active={tab === "overview"}
            onClick={() => setTab("overview")}
          >
            Overview
          </DrawerTabButton>
          <DrawerTabButton
            active={tab === "purchases"}
            onClick={() => setTab("purchases")}
          >
            Purchase History
          </DrawerTabButton>
          <DrawerTabButton
            active={tab === "ledger"}
            onClick={() => setTab("ledger")}
          >
            Khata Ledger
          </DrawerTabButton>
          <DrawerTabButton
            active={tab === "notes"}
            onClick={() => setTab("notes")}
          >
            Activity &amp; Notes
          </DrawerTabButton>
        </div>

        {/* Tab content */}
        <div className="flex-1 p-5">
          {tab === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <DetailCard
                  label="Total purchases"
                  value={customer.totalPurchases.toString()}
                />
                <DetailCard
                  label="Outstanding khata"
                  value={formatNPR(customer.outstandingKhata)}
                  tone={customer.outstandingKhata > 0 ? "red" : "green"}
                />
                <DetailCard
                  label="Lifetime spending"
                  value={formatNPR(customer.lifetimeSpending)}
                />
                <DetailCard
                  label="Credit limit"
                  value={formatNPR(customer.creditLimit)}
                />
                <DetailCard
                  label="Last purchase"
                  value={formatDateLabel(customer.lastPurchaseDate)}
                />
                <DetailCard
                  label="Customer since"
                  value={formatDateLabel(customer.registeredDate)}
                />
              </div>
              {customer.panVat && (
                <DetailCard label="PAN / VAT" value={customer.panVat} />
              )}
              {customer.outstandingKhata > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0"
                    strokeWidth={2.25}
                  />
                  This customer has an overdue khata balance of{" "}
                  {formatNPR(customer.outstandingKhata)}.
                </div>
              )}
            </div>
          )}

          {tab === "purchases" && (
            <div className="divide-y divide-border dark:divide-dark-border">
              {ledger.filter((e) => e.type === "sale").length === 0 ? (
                <EmptyTabState
                  icon={ShoppingCart}
                  text="No purchases recorded yet."
                />
              ) : (
                ledger
                  .filter((e) => e.type === "sale")
                  .map((e) => <LedgerRow key={e.id} entry={e} />)
              )}
            </div>
          )}

          {tab === "ledger" && (
            <div className="divide-y divide-border dark:divide-dark-border">
              {ledger.length === 0 ? (
                <EmptyTabState
                  icon={BookOpen}
                  text="No khata activity for this customer."
                />
              ) : (
                ledger.map((e) => <LedgerRow key={e.id} entry={e} />)
              )}
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border dark:border-dark-border p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground dark:text-dark-muted">
                  <StickyNote className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Business notes
                </div>
                <p className="mt-1.5 text-sm text-charcoal dark:text-dark-text">
                  {customer.notes || "No notes added for this customer yet."}
                </p>
              </div>
              <div className="rounded-lg border border-border dark:border-dark-border p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground dark:text-dark-muted">
                  <Clock className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Recent activity
                </div>
                <div className="mt-2 space-y-2">
                  {ledger.slice(0, 4).map((e) => (
                    <p
                      key={e.id}
                      className="text-xs text-muted-foreground dark:text-dark-muted"
                    >
                      {formatDateLabel(e.date)} · {e.note}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: IconComponent;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-lg border border-border dark:border-dark-border px-3 py-1.5 text-xs font-semibold text-charcoal dark:text-dark-text transition-colors hover:border-steel-blue hover:bg-pale-blue-grey/60 dark:hover:bg-dark-surface-2"
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
      {label}
    </button>
  );
}

function DrawerTabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 border-b-2 px-3 pb-2.5 text-sm font-medium transition-colors ${
        active
          ? "border-steel-blue text-steel-blue dark:border-sky-accent dark:text-sky-accent"
          : "border-transparent text-muted-foreground hover:text-charcoal dark:text-dark-muted dark:hover:text-dark-text"
      }`}
    >
      {children}
    </button>
  );
}

function DetailCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "red" | "green";
}) {
  const toneClasses: Record<string, string> = {
    neutral: "text-charcoal dark:text-dark-text",
    red: "text-red-500 dark:text-red-400",
    green: "text-emerald-600 dark:text-emerald-400",
  };
  return (
    <div className="rounded-lg border border-border dark:border-dark-border p-3">
      <p className="text-xs text-muted-foreground dark:text-dark-muted">{label}</p>
      <p className={`mt-0.5 text-sm font-semibold ${toneClasses[tone]}`}>
        {value}
      </p>
    </div>
  );
}

function LedgerRow({ entry }: { entry: LedgerEntry }) {
  const isCredit = entry.type === "payment";
  const Icon =
    entry.type === "sale"
      ? Receipt
      : entry.type === "payment"
        ? Wallet
        : AlertTriangle;
  return (
    <div className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-2.5">
        <Icon
          className={`h-4 w-4 ${isCredit ? "text-emerald-600 dark:text-emerald-400" : entry.type === "khata-due" ? "text-red-500 dark:text-red-400" : "text-steel-blue dark:text-sky-accent"}`}
          strokeWidth={2.25}
        />
        <div>
          <p className="text-sm font-medium text-charcoal dark:text-dark-text">
            {entry.note}
          </p>
          <p className="text-xs text-muted-foreground dark:text-dark-muted">
            {formatDateLabel(entry.date)}
          </p>
        </div>
      </div>
      <span
        className={`flex items-center gap-1 text-sm font-semibold ${isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-charcoal dark:text-dark-text"}`}
      >
        {isCredit ? (
          <ArrowDownRight className="h-3.5 w-3.5" strokeWidth={2.5} />
        ) : (
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
        )}
        {formatNPR(entry.amount)}
      </span>
    </div>
  );
}

function EmptyTabState({
  icon: Icon,
  text,
}: {
  icon: IconComponent;
  text: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <Icon
        className="h-8 w-8 text-muted-foreground dark:text-dark-muted"
        strokeWidth={1.75}
      />
      <p className="text-sm text-muted-foreground dark:text-dark-muted">{text}</p>
    </div>
  );
}
