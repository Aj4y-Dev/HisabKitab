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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Dashboard
          </h1>
          <p className="text-sm text-muted dark:text-dark-muted mt-1">
            Welcome back! Here is what is happening with your shop today.
          </p>
        </div>
        <span className="text-xs font-medium text-muted dark:text-dark-muted bg-pale-blue-grey dark:bg-dark-surface-2 border border-border dark:border-dark-border rounded-full px-3 py-1.5">
          {today}
        </span>
      </div>

      {/* Stat cards */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className={
                stat.alert
                  ? "bg-white dark:bg-dark-surface border border-border dark:border-dark-border border-l-4 border-l-marigold rounded-xl p-4"
                  : "bg-white dark:bg-dark-surface border border-border dark:border-dark-border rounded-xl p-4"
              }
            >
              <div className="flex items-center justify-between mb-3">
                <div
                  className={
                    stat.alert
                      ? "w-9 h-9 rounded-lg flex items-center justify-center bg-marigold-light dark:bg-marigold/20"
                      : "w-9 h-9 rounded-lg flex items-center justify-center bg-pale-blue-grey dark:bg-dark-surface-2"
                  }
                >
                  <Icon
                    size={18}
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
                    <ArrowUpRight size={14} />
                  ) : (
                    <ArrowDownRight size={14} />
                  )}
                  {stat.change}
                </span>
              </div>
              <p className="text-xl font-semibold text-charcoal dark:text-dark-text tracking-tight">
                {stat.value}
              </p>
              <p className="text-xs font-medium text-muted dark:text-dark-muted mt-1">
                {stat.label}
              </p>
            </div>
          );
        })}
      </div>

      {/* Quick actions */}
      <div className="mt-6 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted dark:text-dark-muted mb-3">
          Quick actions
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-border dark:border-dark-border flex items-center justify-between">
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Recent Sales
            </h2>
            <a
              href="/dashboard/sales"
              className="flex items-center gap-1 text-sm font-medium text-steel-blue dark:text-sky-accent hover:text-sky-accent"
            >
              View all
              <ArrowUpRight size={14} />
            </a>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted dark:text-dark-muted border-b border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40">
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
                      <span className="text-charcoal dark:text-dark-text font-medium">
                        {sale.customer}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-muted dark:text-dark-muted">
                    {sale.item}
                  </td>
                  <td className="px-5 py-3.5 text-charcoal dark:text-dark-text font-medium">
                    {sale.amount}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={
                        sale.status === "Paid"
                          ? "text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "text-xs font-semibold px-2.5 py-1 rounded-full bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold"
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

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-border dark:border-dark-border flex items-center justify-between">
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Khata Due Soon
            </h2>
            <a
              href="/dashboard/khata"
              className="flex items-center gap-1 text-sm font-medium text-steel-blue dark:text-sky-accent hover:text-sky-accent"
            >
              View all
              <ArrowUpRight size={14} />
            </a>
          </div>
          <div className="divide-y divide-border dark:divide-dark-border">
            {khataDue.map((khata, i) => (
              <div
                key={i}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2 text-[11px] font-semibold text-steel-blue dark:text-sky-accent">
                    {initials(khata.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-charcoal dark:text-dark-text truncate">
                      {khata.name}
                    </p>
                    <p
                      className={
                        khata.urgency === "overdue"
                          ? "text-xs font-medium text-red-600 dark:text-red-400"
                          : khata.urgency === "today"
                            ? "text-xs font-medium text-marigold-dark dark:text-marigold"
                            : "text-xs text-muted dark:text-dark-muted"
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
