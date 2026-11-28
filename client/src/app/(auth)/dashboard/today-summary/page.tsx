"use client";

import { useMemo, useState, type ComponentType } from "react";
import {
  Calendar,
  Store,
  CreditCard,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Receipt,
  PiggyBank,
  ListChecks,
  BarChart3,
  Banknote,
  BookOpen,
  UserPlus,
  ShoppingCart,
  Truck,
  AlertTriangle,
  Clock,
  Trophy,
  Users,
  Activity,
  CheckCircle2,
} from "lucide-react";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

function todayISO() {
  return new Date().toISOString().split("T")[0];
}

function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

const STATS = [
  {
    id: "sales",
    label: "Today's Sales",
    value: 24850,
    yesterday: 22100,
    icon: TrendingUp,
    prefix: "Rs.",
  },
  {
    id: "expenses",
    label: "Today's Expenses",
    value: 8650,
    yesterday: 7200,
    icon: Receipt,
    prefix: "Rs.",
    inverse: true,
  },
  {
    id: "profit",
    label: "Today's Profit",
    value: 16200,
    yesterday: 14900,
    icon: PiggyBank,
    prefix: "Rs.",
  },
  {
    id: "transactions",
    label: "Total Transactions",
    value: 47,
    yesterday: 41,
    icon: ListChecks,
    prefix: "",
  },
  {
    id: "avgSale",
    label: "Average Sale Value",
    value: 529,
    yesterday: 539,
    icon: BarChart3,
    prefix: "Rs.",
  },
  {
    id: "cash",
    label: "Cash Collected",
    value: 15400,
    yesterday: 13800,
    icon: Banknote,
    prefix: "Rs.",
  },
  {
    id: "khata",
    label: "Khata Sales",
    value: 9450,
    yesterday: 8300,
    icon: BookOpen,
    prefix: "Rs.",
  },
  {
    id: "newCustomers",
    label: "New Customers Today",
    value: 5,
    yesterday: 3,
    icon: UserPlus,
    prefix: "",
  },
];

const HOURLY_DATA = [
  { hour: "9AM", revenue: 1200, expense: 500 },
  { hour: "10AM", revenue: 2100, expense: 300 },
  { hour: "11AM", revenue: 1800, expense: 1200 },
  { hour: "12PM", revenue: 3200, expense: 400 },
  { hour: "1PM", revenue: 2600, expense: 2800 },
  { hour: "2PM", revenue: 1900, expense: 300 },
  { hour: "3PM", revenue: 2400, expense: 500 },
  { hour: "4PM", revenue: 3100, expense: 600 },
  { hour: "5PM", revenue: 2800, expense: 1500 },
  { hour: "6PM", revenue: 2100, expense: 400 },
  { hour: "7PM", revenue: 1650, expense: 150 },
];

const CASH_VS_KHATA = [
  { label: "Cash", value: 15400, hex: "#2e5a8f" },
  { label: "Khata", value: 9450, hex: "#f5a623" },
];

type TimelineType = "sale" | "expense" | "purchase" | "khata";

type TimelineEvent = {
  id: string;
  type: TimelineType;
  title: string;
  detail: string;
  amount: number;
  time: string;
  paymentMethod: "cash" | "khata" | "bank" | "esewa" | "khalti" | "fonepay";
};

const TIMELINE_META: Record<
  TimelineType,
  { icon: IconComponent; tone: string }
> = {
  sale: {
    icon: ShoppingCart,
    tone: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
  },
  expense: {
    icon: Receipt,
    tone: "bg-red-50 dark:bg-red-500/15 text-red-500 dark:text-red-400",
  },
  purchase: {
    icon: Truck,
    tone: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
  },
  khata: {
    icon: BookOpen,
    tone: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  },
};

const TIMELINE: TimelineEvent[] = [
  {
    id: "1",
    type: "sale",
    title: "Counter sale",
    detail: "Sita Sharma — Rice, Oil",
    amount: 1250,
    time: "7:02 PM",
    paymentMethod: "cash",
  },
  {
    id: "2",
    type: "khata",
    title: "Khata payment received",
    detail: "Ramesh Store settled dues",
    amount: 5000,
    time: "6:40 PM",
    paymentMethod: "cash",
  },
  {
    id: "3",
    type: "expense",
    title: "Facebook ads boost",
    detail: "Marketing expense",
    amount: 2500,
    time: "5:15 PM",
    paymentMethod: "fonepay",
  },
  {
    id: "4",
    type: "sale",
    title: "Bulk order",
    detail: "Green Valley Hotel — 12 items",
    amount: 4200,
    time: "4:20 PM",
    paymentMethod: "khata",
  },
  {
    id: "5",
    type: "purchase",
    title: "Stock purchase",
    detail: "Himal Distributors — restock",
    amount: 6200,
    time: "3:05 PM",
    paymentMethod: "bank",
  },
  {
    id: "6",
    type: "sale",
    title: "Counter sale",
    detail: "Walk-in customer",
    amount: 870,
    time: "2:10 PM",
    paymentMethod: "esewa",
  },
  {
    id: "7",
    type: "expense",
    title: "Electricity bill",
    detail: "Utilities",
    amount: 3200,
    time: "1:00 PM",
    paymentMethod: "esewa",
  },
  {
    id: "8",
    type: "sale",
    title: "Counter sale",
    detail: "Bikash KC — Wheat flour",
    amount: 1800,
    time: "11:30 AM",
    paymentMethod: "khata",
  },
];

type Product = {
  id: string;
  name: string;
  qtySold: number;
  revenue: number;
  stock: number;
};
const TOP_PRODUCTS: Product[] = [
  {
    id: "1",
    name: "Basmati Rice (25kg)",
    qtySold: 12,
    revenue: 4200,
    stock: 30,
  },
  { id: "2", name: "Coca-Cola (250ml)", qtySold: 48, revenue: 1680, stock: 72 },
  { id: "3", name: "Mustard Oil (5L)", qtySold: 6, revenue: 5700, stock: 2 },
  { id: "4", name: "Surf Excel (1kg)", qtySold: 9, revenue: 1890, stock: 9 },
  { id: "5", name: "Wai Wai Noodles", qtySold: 22, revenue: 440, stock: 0 },
];

type CustomerRow = {
  id: string;
  name: string;
  purchases: number;
  amount: number;
  paymentType: "Cash" | "Khata" | "Digital";
};
const TOP_CUSTOMERS: CustomerRow[] = [
  {
    id: "1",
    name: "Green Valley Hotel",
    purchases: 1,
    amount: 4200,
    paymentType: "Khata",
  },
  {
    id: "2",
    name: "Ramesh Store",
    purchases: 2,
    amount: 5000,
    paymentType: "Cash",
  },
  {
    id: "3",
    name: "Sita Sharma",
    purchases: 3,
    amount: 1250,
    paymentType: "Cash",
  },
  {
    id: "4",
    name: "Bikash KC",
    purchases: 1,
    amount: 1800,
    paymentType: "Khata",
  },
  {
    id: "5",
    name: "Hari Thapa",
    purchases: 2,
    amount: 950,
    paymentType: "Digital",
  },
];

const HEALTH = {
  profitMargin: 65.2,
  profitMarginYesterday: 67.4,
  inventoryAlerts: 3,
  overdueKhataCollectedToday: 5000,
  pendingPaymentsDueToday: 3650,
};

type PaymentFilter = "all" | "cash" | "khata" | "digital";

export default function TodaySummaryPage() {
  const [date, setDate] = useState(todayISO());
  const [branch, setBranch] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");

  const isToday = date === todayISO();

  const filteredTimeline = useMemo(() => {
    if (paymentFilter === "all") return TIMELINE;
    return TIMELINE.filter((e) => {
      if (paymentFilter === "cash") return e.paymentMethod === "cash";
      if (paymentFilter === "khata") return e.paymentMethod === "khata";
      return ["bank", "esewa", "khalti", "fonepay"].includes(e.paymentMethod);
    });
  }, [paymentFilter]);

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Today&apos;s Business Summary
          </h1>
          <p className="mt-1 text-sm text-muted dark:text-dark-muted">
            A complete snapshot of how your shop performed today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Calendar
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted dark:text-dark-muted"
              strokeWidth={2.25}
            />
            <input
              type="date"
              value={date}
              max={todayISO()}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
            />
          </div>

          <div className="relative">
            <Store
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted dark:text-dark-muted"
              strokeWidth={2.25}
            />
            <select
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-8 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
            >
              <option value="all">All branches</option>
              <option value="main">Main branch</option>
            </select>
          </div>

          <div className="relative">
            <CreditCard
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted dark:text-dark-muted"
              strokeWidth={2.25}
            />
            <select
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(e.target.value as PaymentFilter)
              }
              className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-8 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
            >
              <option value="all">All payment methods</option>
              <option value="cash">Cash</option>
              <option value="khata">Khata</option>
              <option value="digital">
                Digital (eSewa/Khalti/FonePay/Bank)
              </option>
            </select>
          </div>
        </div>
      </div>

      {!isToday && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-marigold/40 bg-marigold-light/60 px-4 py-3 text-sm text-marigold-dark dark:border-marigold/30 dark:bg-marigold/10 dark:text-marigold">
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2.25} />
          Historical daily summaries aren&apos;t available yet — showing
          today&apos;s data below.
        </div>
      )}

      {/* Stat cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STATS.map((stat) => (
          <ComparisonStatCard key={stat.id} {...stat} />
        ))}
      </div>

      {/* Charts */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <Activity
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Revenue vs Expenses — hourly
            </h2>
          </div>
          <div className="mt-5">
            <HourlyChart data={HOURLY_DATA} />
          </div>
          <div className="mt-3 flex items-center gap-4 text-xs text-muted dark:text-dark-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-steel-blue dark:bg-sky-accent" />
              Revenue
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-marigold" />
              Expenses
            </span>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <Wallet
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Cash vs Khata sales
            </h2>
          </div>
          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
            <CashKhataDonut data={CASH_VS_KHATA} />
            <div className="w-full space-y-3">
              {CASH_VS_KHATA.map((d) => {
                const total = CASH_VS_KHATA.reduce((s, x) => s + x.value, 0);
                const pct = (d.value / total) * 100;
                return (
                  <div key={d.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-charcoal dark:text-dark-text">
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ backgroundColor: d.hex }}
                        />
                        {d.label}
                      </span>
                      <span className="text-muted dark:text-dark-muted">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-charcoal dark:text-dark-text">
                      {formatNPR(d.value)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Activity timeline + Business health */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <Clock
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Today&apos;s Activity Timeline
            </h2>
          </div>
          <div className="mt-5">
            {filteredTimeline.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted dark:text-dark-muted">
                No activity matches this payment filter.
              </p>
            ) : (
              <ol className="relative space-y-5 border-l border-border dark:border-dark-border pl-5">
                {filteredTimeline.map((event) => {
                  const meta = TIMELINE_META[event.type];
                  const Icon = meta.icon;
                  return (
                    <li key={event.id} className="relative">
                      <span
                        className={`absolute -left-[27px] flex h-6 w-6 items-center justify-center rounded-full ${meta.tone}`}
                      >
                        <Icon className="h-3 w-3" strokeWidth={2.5} />
                      </span>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-charcoal dark:text-dark-text">
                            {event.title}
                          </p>
                          <p className="text-xs text-muted dark:text-dark-muted">
                            {event.detail} · {event.time}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-semibold ${
                            event.type === "sale" || event.type === "khata"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-500 dark:text-red-400"
                          }`}
                        >
                          {event.type === "sale" || event.type === "khata"
                            ? "+"
                            : "-"}
                          {formatNPR(event.amount)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Business Health
            </h2>
          </div>
          <div className="mt-5 space-y-4">
            <HealthRow
              icon={PiggyBank}
              label="Profit margin"
              value={`${HEALTH.profitMargin.toFixed(1)}%`}
              trend={HEALTH.profitMargin - HEALTH.profitMarginYesterday}
            />
            <HealthRow
              icon={AlertTriangle}
              label="Inventory alerts"
              value={`${HEALTH.inventoryAlerts} items low or out`}
              tone={HEALTH.inventoryAlerts > 0 ? "marigold" : "green"}
            />
            <HealthRow
              icon={BookOpen}
              label="Overdue khata collected today"
              value={formatNPR(HEALTH.overdueKhataCollectedToday)}
              tone="green"
            />
            <HealthRow
              icon={Clock}
              label="Pending payments due today"
              value={formatNPR(HEALTH.pendingPaymentsDueToday)}
              tone="marigold"
            />
          </div>
        </div>
      </div>

      {/* Top products + Top customers */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border dark:border-dark-border px-5 py-4">
            <Trophy className="h-4 w-4 text-marigold" strokeWidth={2.25} />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Top Selling Products Today
            </h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 text-left text-muted dark:text-dark-muted">
                <th className="px-5 py-3 font-medium">Product</th>
                <th className="px-5 py-3 font-medium">Qty sold</th>
                <th className="px-5 py-3 font-medium">Revenue</th>
                <th className="px-5 py-3 font-medium">Stock left</th>
              </tr>
            </thead>
            <tbody>
              {TOP_PRODUCTS.map((p) => (
                <tr
                  key={p.id}
                  className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                >
                  <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                    {p.name}
                  </td>
                  <td className="px-5 py-3.5 text-muted dark:text-dark-muted">
                    {p.qtySold}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                    {formatNPR(p.revenue)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={
                        p.stock === 0
                          ? "flex items-center gap-1 font-medium text-red-500 dark:text-red-400"
                          : p.stock <= 5
                            ? "flex items-center gap-1 font-medium text-marigold-dark dark:text-marigold"
                            : "text-muted dark:text-dark-muted"
                      }
                    >
                      {p.stock <= 5 && (
                        <AlertTriangle className="h-3 w-3" strokeWidth={2.5} />
                      )}
                      {p.stock}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border dark:border-dark-border px-5 py-4">
            <Users
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Top Customers Today
            </h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 text-left text-muted dark:text-dark-muted">
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-5 py-3 font-medium">Purchases</th>
                <th className="px-5 py-3 font-medium">Amount spent</th>
                <th className="px-5 py-3 font-medium">Payment</th>
              </tr>
            </thead>
            <tbody>
              {TOP_CUSTOMERS.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                >
                  <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                    {c.name}
                  </td>
                  <td className="px-5 py-3.5 text-muted dark:text-dark-muted">
                    {c.purchases}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                    {formatNPR(c.amount)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={
                        c.paymentType === "Cash"
                          ? "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                          : c.paymentType === "Khata"
                            ? "rounded-full bg-marigold-light px-2.5 py-1 text-xs font-semibold text-marigold-dark dark:bg-marigold/20 dark:text-marigold"
                            : "rounded-full bg-pale-blue-grey px-2.5 py-1 text-xs font-semibold text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent"
                      }
                    >
                      {c.paymentType}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ComparisonStatCard({
  label,
  value,
  yesterday,
  icon: Icon,
  prefix,
  inverse,
}: {
  label: string;
  value: number;
  yesterday: number;
  icon: IconComponent;
  prefix: string;
  inverse?: boolean;
}) {
  const change = yesterday === 0 ? 0 : ((value - yesterday) / yesterday) * 100;
  const isGood = inverse ? change <= 0 : change >= 0;

  return (
    <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4">
      <div className="flex items-center justify-between">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-pale-blue-grey dark:bg-dark-surface-2">
          <Icon
            className="h-4.5 w-4.5 text-steel-blue dark:text-sky-accent"
            strokeWidth={2}
          />
        </div>
        {change !== 0 && (
          <span
            className={`flex items-center gap-0.5 text-xs font-semibold ${
              isGood
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-500 dark:text-red-400"
            }`}
          >
            {change >= 0 ? (
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" strokeWidth={2.5} />
            )}
            {Math.abs(change).toFixed(1)}%
          </span>
        )}
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
        {prefix} {value.toLocaleString("en-IN")}
      </p>
      <p className="mt-1 text-xs font-medium text-muted dark:text-dark-muted">
        {label}
      </p>
      <p className="mt-0.5 text-[11px] text-muted dark:text-dark-muted">
        vs {prefix} {yesterday.toLocaleString("en-IN")} yesterday
      </p>
    </div>
  );
}

function HealthRow({
  icon: Icon,
  label,
  value,
  trend,
  tone = "neutral",
}: {
  icon: IconComponent;
  label: string;
  value: string;
  trend?: number;
  tone?: "neutral" | "marigold" | "green";
}) {
  const toneClasses: Record<string, string> = {
    neutral:
      "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent",
    marigold:
      "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold",
    green:
      "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  };
  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${toneClasses[tone]}`}
      >
        <Icon className="h-4 w-4" strokeWidth={2.25} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted dark:text-dark-muted">{label}</p>
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-semibold text-charcoal dark:text-dark-text">
            {value}
          </p>
          {typeof trend === "number" && trend !== 0 && (
            <span
              className={`flex items-center text-xs font-medium ${trend >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}
            >
              {trend >= 0 ? (
                <TrendingUp className="h-3 w-3" strokeWidth={2.5} />
              ) : (
                <TrendingDown className="h-3 w-3" strokeWidth={2.5} />
              )}
              {Math.abs(trend).toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function HourlyChart({
  data,
}: {
  data: { hour: string; revenue: number; expense: number }[];
}) {
  const width = 560;
  const height = 180;
  const paddingX = 8;
  const paddingY = 16;
  const maxValue = Math.max(
    ...data.map((d) => Math.max(d.revenue, d.expense)),
    1,
  );

  function toPoints(key: "revenue" | "expense") {
    return data.map((d, i) => {
      const x = paddingX + (i / (data.length - 1)) * (width - paddingX * 2);
      const y =
        height - paddingY - (d[key] / maxValue) * (height - paddingY * 2);
      return { x, y };
    });
  }

  const revenuePoints = toPoints("revenue");
  const expensePoints = toPoints("expense");
  const revenuePath = revenuePoints
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");
  const expensePath = expensePoints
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
          d={revenuePath}
          fill="none"
          stroke="#2e5a8f"
          strokeWidth={2}
          className="dark:hidden"
        />
        <path
          d={revenuePath}
          fill="none"
          stroke="#5b8fc7"
          strokeWidth={2}
          className="hidden dark:block"
        />
        <path
          d={expensePath}
          fill="none"
          stroke="#f5a623"
          strokeWidth={2}
          strokeDasharray="4 3"
        />
        {revenuePoints.map((p, i) => (
          <circle
            key={`r${i}`}
            cx={p.x}
            cy={p.y}
            r={2.5}
            className="fill-steel-blue dark:fill-sky-accent"
          />
        ))}
        {expensePoints.map((p, i) => (
          <circle
            key={`e${i}`}
            cx={p.x}
            cy={p.y}
            r={2.5}
            className="fill-marigold"
          />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-muted dark:text-dark-muted">
        {data.map((d) => (
          <span key={d.hour}>{d.hour}</span>
        ))}
      </div>
    </div>
  );
}

function CashKhataDonut({
  data,
}: {
  data: { label: string; value: number; hex: string }[];
}) {
  const size = 140;
  const center = size / 2;
  const radius = 52;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;
  const total = data.reduce((s, d) => s + d.value, 0) || 1;

  const cumulativeStarts = data.map((_, i) =>
    data.slice(0, i).reduce((sum, d) => sum + (d.value / total) * 100, 0),
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
    >
      <g transform={`rotate(-90 ${center} ${center})`}>
        {data.map((d, i) => {
          const pct = (d.value / total) * 100;
          const dash = (pct / 100) * circumference;
          const gap = circumference - dash;
          const offset = -((cumulativeStarts[i] / 100) * circumference);
          return (
            <circle
              key={d.label}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={d.hex}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dash} ${gap}`}
              strokeDashoffset={offset}
            />
          );
        })}
      </g>
    </svg>
  );
}
