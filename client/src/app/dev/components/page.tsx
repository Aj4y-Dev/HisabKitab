"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Wallet,
  TrendingUp,
  Package,
  AlertTriangle,
  PackageSearch,
  Sparkles,
  Lock,
  ShieldAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import StatCard from "@/components/ui/stat-card";
import { Progress } from "@/components/ui/progress";
import EmptyState from "@/components/ui/empty-state";
import ErrorState from "@/components/ui/error-state";
import TableSkeleton from "@/components/ui/skeleton-table";
import CardsSkeleton from "@/components/ui/skeleton-cards";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import FormSkeleton from "@/components/ui/skeleton-form";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import MoneyInput from "@/components/ui/money-input";
import PhoneInput from "@/components/ui/phone-input";
import QuantityInput from "@/components/ui/quantity-input";
import DatePicker from "@/components/ui/date-picker";
import DateRangePicker from "@/components/ui/date-range-picker";
import Combobox, { type ComboboxOption } from "@/components/ui/combobox";
import FileInput from "@/components/ui/file-input";
import OtpInput from "@/components/ui/otp-input";
import DataTable, { type DataTableColumn, type DataTableSort } from "@/components/ui/data-table";
import TreeView, { type TreeNode } from "@/components/ui/tree-view";
import PermissionsMatrix from "@/components/ui/permissions-matrix";
import ChartWrapper from "@/components/ui/chart-wrapper";
import FeatureLocked from "@/components/ui/feature-locked";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { mapServerErrors } from "@/api/errors";
import { publishApiError } from "@/lib/api-error-bus";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/utils/format";
import type { PermissionCatalog, EffectivePermissions } from "@/api/manual-types";

// ---- Section wrapper -------------------------------------------------

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-b border-border pb-10">
      <div>
        <h2 className="text-lg font-semibold text-charcoal dark:text-dark-text">
          {title}
        </h2>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground dark:text-dark-muted">
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

// ---- Data table demo data ---------------------------------------------

interface DemoProduct {
  id: string;
  name: string;
  category: string;
  stock: number;
  price: number;
}

const CATEGORIES = ["Grocery", "Hardware", "Electronics", "Stationery"];

const ALL_PRODUCTS: DemoProduct[] = Array.from({ length: 37 }, (_, i) => ({
  id: `prod-${i + 1}`,
  name: `Product ${i + 1}`,
  category: CATEGORIES[i % CATEGORIES.length],
  stock: (i * 7) % 60,
  price: 50 + i * 23.5,
}));

const SALES_CHART_DATA = [
  { day: "Mon", sales: 1200, expenses: 400 },
  { day: "Tue", sales: 1900, expenses: 600 },
  { day: "Wed", sales: 1500, expenses: 500 },
  { day: "Thu", sales: 2400, expenses: 700 },
  { day: "Fri", sales: 2100, expenses: 650 },
  { day: "Sat", sales: 2800, expenses: 800 },
  { day: "Sun", sales: 1700, expenses: 550 },
];

const CATEGORY_TREE: TreeNode[] = [
  {
    id: "grocery",
    label: "Grocery",
    children: [
      { id: "grains", label: "Grains & Pulses" },
      { id: "snacks", label: "Snacks" },
    ],
  },
  {
    id: "hardware",
    label: "Hardware",
    children: [
      { id: "tools", label: "Tools" },
      { id: "fasteners", label: "Fasteners" },
    ],
  },
  { id: "electronics", label: "Electronics" },
];

function flattenTree(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap((n) => [n, ...(n.children ? flattenTree(n.children) : [])]);
}

const PERMISSION_CATALOG: PermissionCatalog = {
  resources: [
    {
      key: "products",
      label: "Products",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
        { key: "delete", label: "Delete" },
      ],
    },
    {
      key: "invoices",
      label: "Invoices",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
      ],
    },
    {
      key: "staff",
      label: "Staff",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
      ],
    },
  ],
};

// ---- Form demo ----------------------------------------------------------

const demoFormSchema = z.object({
  name: z.string().min(1, "Enter a name."),
  email: z.string().min(1, "Enter an email.").email("Enter a valid email."),
  phone: z.string().min(10, "Enter a 10-digit number."),
  price: z.number({ error: "Enter a price." }).nonnegative("Must be at least 0."),
  quantity: z.number().int().min(0),
  purchaseDate: z.date({ error: "Pick a date." }),
  supplier: z.object({ value: z.string(), label: z.string() }, { error: "Pick a supplier." }),
});

type DemoFormValues = z.infer<typeof demoFormSchema>;

const SUPPLIERS: ComboboxOption[] = [
  { value: "sup-1", label: "Shrestha Traders" },
  { value: "sup-2", label: "Gopal Suppliers" },
  { value: "sup-3", label: "Himal Distributors" },
  { value: "sup-4", label: "Sagarmatha Wholesale" },
];

async function searchSuppliers(query: string): Promise<ComboboxOption[]> {
  await new Promise((r) => setTimeout(r, 200));
  const q = query.toLowerCase();
  return SUPPLIERS.filter((s) => s.label.toLowerCase().includes(q));
}

export default function DevComponentsPage() {
  const { toast } = useToast();

  // Data table state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sort, setSort] = useState<DataTableSort | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());
  const [tableState, setTableState] = useState<"data" | "loading" | "error" | "empty">("data");

  const sortedProducts = useMemo(() => {
    if (!sort) return ALL_PRODUCTS;
    const dir = sort.direction === "asc" ? 1 : -1;
    return [...ALL_PRODUCTS].sort((a, b) => {
      const av = a[sort.key as keyof DemoProduct];
      const bv = b[sort.key as keyof DemoProduct];
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [sort]);

  const pagedProducts =
    tableState === "empty"
      ? []
      : sortedProducts.slice((page - 1) * pageSize, page * pageSize);

  const productColumns: DataTableColumn<DemoProduct>[] = [
    { key: "name", header: "Name", cell: (r) => r.name, sortable: true, hideable: false },
    { key: "category", header: "Category", cell: (r) => r.category, sortable: true },
    { key: "stock", header: "Stock", cell: (r) => r.stock, sortable: true },
    {
      key: "price",
      header: "Price",
      cell: (r) => formatMoney(r.price),
      sortable: true,
      className: "text-right",
    },
  ];

  // Tree view state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>("grains");
  const moveTargets = useMemo(() => flattenTree(CATEGORY_TREE), []);

  // Permissions matrix state
  const [permissions, setPermissions] = useState<EffectivePermissions>({
    products: ["view", "create", "edit"],
    invoices: ["view"],
    staff: [],
  });

  // Suspended-guard demo
  const [simulateSuspended, setSimulateSuspended] = useState(false);

  // Form
  const form = useForm<DemoFormValues>({
    resolver: zodResolver(demoFormSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      price: 0,
      quantity: 1,
      purchaseDate: undefined,
      supplier: undefined,
    },
  });

  function simulateServerFieldErrors() {
    const fakeError = {
      response: {
        status: 409,
        data: {
          statusCode: 409,
          message: "Validation failed.",
          errors: {
            name: "This name is already in use.",
            email: "This email is already registered.",
          },
        },
      },
    };
    mapServerErrors(fakeError, form.setError);
  }

  if (process.env.NODE_ENV === "production") {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Not available in production.
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-10">
      <div>
        <Badge variant="warning" className="mb-2">
          Dev only
        </Badge>
        <h1 className="text-2xl font-bold text-charcoal dark:text-dark-text">
          Component &amp; state review
        </h1>
        <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
          Phase 3 shared component library — every component and state in one
          place for visual review. Not linked from any nav.
        </p>
      </div>

      <Section title="Breadcrumbs">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#">Shrestha Kirana Pasal</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#">Products</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Rice, 5kg</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </Section>

      <Section title="Stat card variants">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Today's sales" value="Rs 12,450" icon={Wallet} change="+8.2%" trend="up" tone="blue" />
          <StatCard label="Net profit" value="Rs 3,210" icon={TrendingUp} change="+2.1%" trend="up" tone="green" />
          <StatCard label="Low stock items" value="4" icon={Package} tone="marigold" alert />
          <StatCard label="Overdue invoices" value="2" icon={AlertTriangle} change="-1" trend="down" tone="red" />
        </div>
      </Section>

      <Section title="Progress bar">
        <div className="flex max-w-sm flex-col gap-4">
          <div>
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>Storage used</span>
              <span>72%</span>
            </div>
            <Progress value={72} />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>Products (20 / 20 on Free plan)</span>
              <span>100%</span>
            </div>
            <Progress value={100} indicatorClassName="bg-destructive" />
          </div>
        </div>
      </Section>

      <Section
        title="Chart wrapper"
        description="Recharts, themed off the app's CSS vars — same chart in light and dark."
      >
        <div className="rounded-xl border border-border p-4">
          <ChartWrapper
            data={SALES_CHART_DATA}
            xKey="day"
            series={[
              { key: "sales", label: "Sales", type: "bar" },
              { key: "expenses", label: "Expenses", type: "line" },
            ]}
          />
        </div>
      </Section>

      <Section title="OTP input">
        <OtpInputDemo />
      </Section>

      <Section
        title="Inputs"
        description="money-input, phone-input, quantity-input, date-picker, date-range-picker, combobox, file-input"
      >
        <InputsDemo />
      </Section>

      <Section
        title="Form kit"
        description="Form / FormField / FormMessage bound to react-hook-form + Zod, plus mapServerErrors() for backend 400/409 shapes."
      >
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(() => toast({ title: "Form valid", variant: "success" }))}
            className="flex max-w-md flex-col gap-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Product name</FormLabel>
                  <FormControl>
                    <Input placeholder="Basmati Rice 5kg" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact email</FormLabel>
                  <FormControl>
                    <Input placeholder="you@business.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <PhoneInput value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Price</FormLabel>
                    <FormControl>
                      <MoneyInput value={field.value ?? null} onChange={(v) => field.onChange(v ?? 0)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Quantity</FormLabel>
                    <FormControl>
                      <QuantityInput value={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="purchaseDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Purchase date</FormLabel>
                  <FormControl>
                    <DatePicker value={field.value ?? null} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="supplier"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Supplier</FormLabel>
                  <FormControl>
                    <Combobox
                      value={field.value ?? null}
                      onChange={field.onChange}
                      loadOptions={searchSuppliers}
                      placeholder="Search suppliers…"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex items-center gap-2">
              <Button type="submit">Save</Button>
              <Button type="button" variant="outline" onClick={simulateServerFieldErrors}>
                Simulate 409 field errors
              </Button>
            </div>
          </form>
        </Form>
      </Section>

      <Section
        title="Data table"
        description="Sorting, server-style pagination, column visibility, row actions, bulk select, sticky header, card layout below sm."
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {(["data", "loading", "error", "empty"] as const).map((s) => (
            <Button
              key={s}
              size="sm"
              variant={tableState === s ? "default" : "outline"}
              onClick={() => setTableState(s)}
            >
              {s}
            </Button>
          ))}
        </div>
        <DataTable
          columns={productColumns}
          data={tableState === "data" ? pagedProducts : tableState === "empty" ? [] : pagedProducts}
          getRowId={(r) => r.id}
          sort={sort}
          onSortChange={setSort}
          page={page}
          pageSize={pageSize}
          total={tableState === "empty" ? 0 : ALL_PRODUCTS.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          selectable
          selectedIds={selectedIds}
          onSelectedIdsChange={setSelectedIds}
          bulkActions={[
            {
              label: "Delete selected",
              destructive: true,
              onClick: (ids) => {
                toast({ title: `Deleted ${ids.size} product(s)`, variant: "success" });
                setSelectedIds(new Set());
              },
            },
          ]}
          rowActions={(row) => [
            { label: "Edit", onClick: () => toast({ title: `Editing ${row.name}` }) },
            {
              label: "Delete",
              destructive: true,
              onClick: () => toast({ title: `Deleted ${row.name}`, variant: "success" }),
            },
          ]}
          hiddenKeys={hiddenKeys}
          onHiddenKeysChange={setHiddenKeys}
          isLoading={tableState === "loading"}
          isError={tableState === "error"}
          onRetry={() => setTableState("data")}
          emptyIcon={PackageSearch}
          emptyTitle="No products yet"
          emptyDescription="Add your first product to see it here."
        />
      </Section>

      <Section title="Tree view" description="expand/collapse, select, and a Move to… action in place of native drag-and-drop.">
        <div className="max-w-sm rounded-xl border border-border p-3">
          <TreeView
            nodes={CATEGORY_TREE}
            selectedId={selectedNodeId}
            onSelect={(n) => setSelectedNodeId(n.id)}
            moveTargets={moveTargets}
            onMove={(node, targetId) =>
              toast({ title: `Moved "${node.label}" under "${targetId}"` })
            }
            defaultExpandedIds={["grocery"]}
          />
        </div>
      </Section>

      <Section title="Permissions matrix">
        <PermissionsMatrix
          catalog={PERMISSION_CATALOG}
          value={permissions}
          onChange={setPermissions}
        />
      </Section>

      <Section title="Empty state">
        <div className="max-w-md rounded-xl border border-border">
          <EmptyState icon={PackageSearch} title="No customers yet" description="Add your first customer to start tracking khata." />
        </div>
      </Section>

      <Section title="Error state (with retry)">
        <div className="max-w-md rounded-xl border border-border">
          <ErrorState onRetry={() => toast({ title: "Retried" })} />
        </div>
      </Section>

      <Section title="Loading skeletons" description="Table, cards, detail, and form layouts.">
        <div className="flex flex-col gap-6">
          <TableSkeleton rows={3} columns={4} />
          <CardsSkeleton count={4} />
          <DetailSkeleton />
          <div className="max-w-sm">
            <FormSkeleton fields={3} />
          </div>
        </div>
      </Section>

      <Section
        title="Plan/feature/suspended states"
        description="PLAN_LIMIT_REACHED and FEATURE_NOT_IN_PLAN fire through the same global error bus every generated hook error goes through — these buttons simulate a real one arriving, so the dialogs you see are the real global ones, not a local copy."
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              publishApiError({
                code: "PLAN_LIMIT_REACHED",
                resource: "products",
                limit: 20,
                used: 20,
                planExpired: false,
              })
            }
          >
            <Sparkles size={14} />
            Trigger upgrade dialog
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              publishApiError({
                code: "FEATURE_NOT_IN_PLAN",
                feature: "Advanced analytics",
                planExpired: false,
              })
            }
          >
            <Lock size={14} />
            Trigger feature-locked dialog
          </Button>
        </div>

        <div className="mt-2">
          <p className="mb-2 text-sm font-medium text-charcoal dark:text-dark-text">
            Feature-locked — inline page swap
          </p>
          <FeatureLocked feature="Advanced analytics" />
        </div>

        <div className="mt-2 flex flex-col gap-3">
          <p className="text-sm font-medium text-charcoal dark:text-dark-text">
            Suspended workspace — disabled actions
          </p>
          <div className="flex items-center gap-2">
            <Switch
              checked={simulateSuspended}
              onCheckedChange={(checked) => {
                setSimulateSuspended(checked);
                if (checked) {
                  publishApiError({
                    code: "WORKSPACE_SUSPENDED",
                    message: "Demo: this workspace is suspended.",
                  });
                }
              }}
            />
            <span className="text-sm text-muted-foreground">
              Simulate suspended (reloads to clear — the flag is session-only)
            </span>
          </div>
          <SuspendedActionDemo />
          {simulateSuspended && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldAlert size={13} />
              Any button wrapped in SuspendedGuard anywhere in the app is now
              disabled, app-wide — not just this one.
            </p>
          )}
        </div>
      </Section>
    </div>
  );
}

function OtpInputDemo() {
  const [otp, setOtp] = useState("");
  return (
    <div className="max-w-xs">
      <OtpInput value={otp} onChange={setOtp} />
      <p className="mt-2 text-xs text-muted-foreground">Value: {otp || "(empty)"}</p>
    </div>
  );
}

function InputsDemo() {
  const [money, setMoney] = useState<number | null>(1250.5);
  const [phone, setPhone] = useState("9812345678");
  const [quantity, setQuantity] = useState(3);
  const [date, setDate] = useState<Date | null>(new Date());
  const [range, setRange] = useState<{ from: Date | null; to: Date | null }>({
    from: null,
    to: null,
  });
  const [supplier, setSupplier] = useState<ComboboxOption | null>(null);

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Money input</label>
        <MoneyInput value={money} onChange={setMoney} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Phone input</label>
        <PhoneInput value={phone} onChange={setPhone} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Quantity input</label>
        <QuantityInput value={quantity} onChange={setQuantity} min={0} max={99} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Date picker</label>
        <DatePicker value={date} onChange={setDate} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Date range picker</label>
        <DateRangePicker value={range} onChange={setRange} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground">Combobox (async search)</label>
        <Combobox value={supplier} onChange={setSupplier} loadOptions={searchSuppliers} />
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label className="text-xs font-medium text-muted-foreground">File input (placeholder)</label>
        <FileInput />
      </div>
    </div>
  );
}

function SuspendedActionDemo() {
  return (
    <div className="flex items-center gap-2">
      <SuspendedGuard>
        <Button>Create invoice</Button>
      </SuspendedGuard>
    </div>
  );
}
