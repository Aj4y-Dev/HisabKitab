import {
  TrendingUp,
  Package,
  Users,
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight,
  ReceiptText,
  ShoppingCart,
  PackagePlus,
  Wallet,
} from "lucide-react";

const today = new Date().toLocaleDateString("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const stats = [
  {
    label: "Today's Sales",
    value: "Rs. 24,850",
    change: "+12.5%",
    trend: "up",
    icon: TrendingUp,
  },
  {
    label: "Total Products",
    value: "348",
    change: "+4 new",
    trend: "up",
    icon: Package,
  },
  {
    label: "Active Customers",
    value: "1,204",
    change: "+8.2%",
    trend: "up",
    icon: Users,
  },
  {
    label: "Khata Due",
    value: "Rs. 45,200",
    change: "18 pending",
    trend: "down",
    icon: AlertCircle,
    alert: true,
  },
];

const quickActions = [
  { label: "New Sale", href: "/dashboard/sales", icon: ShoppingCart },
  { label: "New Purchase", href: "/dashboard/purchases", icon: ReceiptText },
  { label: "Add Product", href: "/dashboard/inventory", icon: PackagePlus },
  { label: "Settle Khata", href: "/dashboard/khata", icon: Wallet },
];

const recentSales = [
  {
    customer: "Sita Sharma",
    item: "Rice - 25kg",
    amount: "Rs. 1,250",
    status: "Paid",
  },
  {
    customer: "Hari Thapa",
    item: "Cooking Oil - 5L",
    amount: "Rs. 950",
    status: "Khata",
  },
  {
    customer: "Gita Rai",
    item: "Sugar - 10kg",
    amount: "Rs. 620",
    status: "Paid",
  },
  {
    customer: "Bikash KC",
    item: "Wheat Flour - 20kg",
    amount: "Rs. 1,800",
    status: "Khata",
  },
];

const khataDue = [
  {
    name: "Hari Thapa",
    due: "Rs. 950",
    days: "Due in 2 days",
    urgency: "upcoming",
  },
  { name: "Bikash KC", due: "Rs. 1,800", days: "Due today", urgency: "today" },
  {
    name: "Sunita Gurung",
    due: "Rs. 3,200",
    days: "Overdue 3 days",
    urgency: "overdue",
  },
];

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function DashboardPage() {
  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted dark:text-dark-muted">
            Welcome back! Here is what is happening with your shop today.
          </p>
        </div>
        <span className="rounded-full border border-border dark:border-dark-border bg-pale-blue-grey dark:bg-dark-surface-2 px-3 py-1.5 text-xs font-medium text-muted dark:text-dark-muted">
          {today}
        </span>
      </div>

      {/* Stat cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className={
                stat.alert
                  ? "rounded-xl border border-l-4 border-border border-l-marigold dark:border-dark-border dark:border-l-marigold bg-white dark:bg-dark-surface p-4"
                  : "rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4"
              }
            >
              <div className="flex items-center justify-between">
                <div
                  className={
                    stat.alert
                      ? "flex h-9 w-9 items-center justify-center rounded-lg bg-marigold-light dark:bg-marigold/20"
                      : "flex h-9 w-9 items-center justify-center rounded-lg bg-pale-blue-grey dark:bg-dark-surface-2"
                  }
                >
                  <Icon
                    size={18}
                    strokeWidth={2}
                    className={
                      stat.alert
                        ? "text-marigold-dark dark:text-marigold"
                        : "text-steel-blue dark:text-sky-accent"
                    }
                  />
                </div>
                <span
                  className={
                    stat.trend === "up"
                      ? "flex items-center gap-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400"
                      : "flex items-center gap-0.5 text-xs font-semibold text-marigold-dark dark:text-marigold"
                  }
                >
                  {stat.trend === "up" ? (
                    <ArrowUpRight size={14} strokeWidth={2.5} />
                  ) : (
                    <ArrowDownRight size={14} strokeWidth={2.5} />
                  )}
                  {stat.change}
                </span>
              </div>
              <p className="mt-3 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                {stat.value}
              </p>
              <p className="mt-1 text-xs font-medium text-muted dark:text-dark-muted">
                {stat.label}
              </p>
            </div>
          );
        })}
      </div>

      {/* Quick actions */}
      <div className="mt-6 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
        <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
          Quick actions
        </h2>
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <a
                key={action.label}
                href={action.href}
                className="flex items-center gap-2.5 rounded-lg border border-border dark:border-dark-border px-3.5 py-3 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:border-steel-blue hover:bg-pale-blue-grey/60 dark:hover:bg-dark-surface-2"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-pale-blue-grey dark:bg-dark-surface-2">
                  <Icon
                    size={16}
                    strokeWidth={2.25}
                    className="text-steel-blue dark:text-sky-accent"
                  />
                </span>
                {action.label}
              </a>
            );
          })}
        </div>
      </div>

      {/* Recent sales + Khata due */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 overflow-hidden rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface">
          <div className="flex items-center justify-between border-b border-border dark:border-dark-border px-5 py-4">
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Recent Sales
            </h2>
            <a
              href="/dashboard/sales"
              className="flex items-center gap-1 text-sm font-medium text-steel-blue dark:text-sky-accent hover:text-sky-accent"
            >
              View all
              <ArrowUpRight size={14} strokeWidth={2.25} />
            </a>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 text-left text-muted dark:text-dark-muted">
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-5 py-3 font-medium">Item</th>
                <th className="px-5 py-3 font-medium">Amount</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentSales.map((sale, i) => (
                <tr
                  key={i}
                  className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2 text-[11px] font-semibold text-steel-blue dark:text-sky-accent">
                        {initials(sale.customer)}
                      </span>
                      <span className="font-medium text-charcoal dark:text-dark-text">
                        {sale.customer}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-muted dark:text-dark-muted">
                    {sale.item}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                    {sale.amount}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={
                        sale.status === "Paid"
                          ? "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                          : "rounded-full bg-marigold-light px-2.5 py-1 text-xs font-semibold text-marigold-dark dark:bg-marigold/20 dark:text-marigold"
                      }
                    >
                      {sale.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="overflow-hidden rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface">
          <div className="flex items-center justify-between border-b border-border dark:border-dark-border px-5 py-4">
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Khata Due Soon
            </h2>
            <a
              href="/dashboard/khata"
              className="flex items-center gap-1 text-sm font-medium text-steel-blue dark:text-sky-accent hover:text-sky-accent"
            >
              View all
              <ArrowUpRight size={14} strokeWidth={2.25} />
            </a>
          </div>
          <div className="divide-y divide-border dark:divide-dark-border">
            {khataDue.map((khata, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2 text-[11px] font-semibold text-steel-blue dark:text-sky-accent">
                    {initials(khata.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-charcoal dark:text-dark-text">
                      {khata.name}
                    </p>
                    <p
                      className={
                        khata.urgency === "overdue"
                          ? "mt-0.5 text-xs font-medium text-red-600 dark:text-red-400"
                          : khata.urgency === "today"
                            ? "mt-0.5 text-xs font-medium text-marigold-dark dark:text-marigold"
                            : "mt-0.5 text-xs text-muted dark:text-dark-muted"
                      }
                    >
                      {khata.days}
                    </p>
                  </div>
                </div>
                <span className="badge-due shrink-0">{khata.due}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
