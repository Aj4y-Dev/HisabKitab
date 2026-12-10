"use client";

import { useState, useMemo, type FormEvent, type ComponentType } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Building2,
  Search,
  Plus,
  X,
  Pencil,
  Trash2,
  Eye,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Wallet,
  UserCheck,
  UserPlus,
  ShoppingBag,
  AlertTriangle,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Printer,
  Download,
  PhoneCall,
  MailPlus,
  Banknote,
  FileText,
  Clock,
  Trophy,
  ArrowUpRight,
  ArrowDownRight,
  ClipboardList,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type SupplierStatus = "active" | "inactive";
type PaymentStatus = "paid" | "partial" | "due";
type DateRange = "all" | "today" | "week" | "month";
type ProfileTab = "overview" | "ledger" | "products" | "activity";

type PurchaseEntry = {
  id: string;
  date: string; // ISO
  billNo: string;
  description: string;
  amount: number;
};

type PaymentEntry = {
  id: string;
  date: string; // ISO
  amount: number;
  method: string;
  note?: string;
};

type ActivityEntry = {
  id: string;
  date: string;
  type: "created" | "purchase" | "payment" | "note";
  description: string;
};

type BankDetails = {
  bankName: string;
  accountName: string;
  accountNumber: string;
};

type Supplier = {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email?: string;
  address: string;
  panVat?: string;
  notes?: string;
  bankDetails?: BankDetails;
  paymentTerms: string;
  status: SupplierStatus;
  reliability: number; // 0-100, on-time payment score
  createdAt: string;
  suppliedProducts: string[];
  purchases: PurchaseEntry[];
  payments: PaymentEntry[];
  activity: ActivityEntry[];
};

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

/* ------------------------------------------------------------------ */
/* Sample data                                                         */
/* ------------------------------------------------------------------ */

const PAYMENT_TERMS = [
  "Cash on delivery",
  "Net 7",
  "Net 15",
  "Net 30",
  "Net 45",
];

const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: "s1",
    name: "Himalaya Wholesalers",
    contactPerson: "Bishnu Adhikari",
    phone: "9841022334",
    email: "sales@himalayawholesale.com.np",
    address: "Kalimati, Kathmandu",
    panVat: "300145678",
    notes: "Reliable rice & noodles supplier. Prefers eSewa for payments.",
    bankDetails: {
      bankName: "Nabil Bank",
      accountName: "Himalaya Wholesalers Pvt. Ltd.",
      accountNumber: "01100123456781",
    },
    paymentTerms: "Net 15",
    status: "active",
    reliability: 92,
    createdAt: "2025-11-02",
    suppliedProducts: ["Basmati Rice 25kg", "Wai Wai Noodles", "Lentils"],
    purchases: [
      {
        id: "p1",
        date: "2026-07-28",
        billNo: "BILL-2201",
        description: "Basmati Rice 25kg x20 sacks",
        amount: 64000,
      },
      {
        id: "p2",
        date: "2026-06-18",
        billNo: "BILL-2207",
        description: "Wai Wai Noodles x50 cartons",
        amount: 20000,
      },
      {
        id: "p3",
        date: "2026-05-05",
        billNo: "BILL-2190",
        description: "Lentils 50kg x10 sacks",
        amount: 18500,
      },
    ],
    payments: [
      {
        id: "pay1",
        date: "2026-07-29",
        amount: 64000,
        method: "eSewa",
        note: "Full settlement",
      },
      { id: "pay2", date: "2026-06-19", amount: 20000, method: "Cash" },
    ],
    activity: [
      {
        id: "a1",
        date: "2026-07-28",
        type: "purchase",
        description: "Purchase recorded — BILL-2201, Rs. 64,000",
      },
      {
        id: "a2",
        date: "2026-07-29",
        type: "payment",
        description: "Payment of Rs. 64,000 via eSewa",
      },
      {
        id: "a3",
        date: "2026-06-18",
        type: "purchase",
        description: "Purchase recorded — BILL-2207, Rs. 20,000",
      },
      {
        id: "a4",
        date: "2025-11-02",
        type: "created",
        description: "Supplier added to HisabKitab",
      },
    ],
  },
  {
    id: "s2",
    name: "Annapurna Distributors",
    contactPerson: "Sarita Koirala",
    phone: "9851034567",
    email: "annapurna.dist@gmail.com",
    address: "Balaju Industrial Area, Kathmandu",
    panVat: "300298761",
    notes: "Oil & sugar distributor. Slow to reply on phone, prefers email.",
    paymentTerms: "Net 30",
    status: "active",
    reliability: 68,
    createdAt: "2025-08-14",
    suppliedProducts: ["Mustard Oil 5L", "Sugar 1kg"],
    purchases: [
      {
        id: "p4",
        date: "2026-07-27",
        billNo: "BILL-2202",
        description: "Mustard Oil 5L x30 tins",
        amount: 28500,
      },
      {
        id: "p5",
        date: "2026-07-15",
        billNo: "BILL-2205",
        description: "Sugar 1kg x100 packets",
        amount: 11500,
      },
    ],
    payments: [
      {
        id: "pay3",
        date: "2026-07-16",
        amount: 11500,
        method: "Bank Transfer",
      },
    ],
    activity: [
      {
        id: "a5",
        date: "2026-07-27",
        type: "purchase",
        description: "Purchase recorded — BILL-2202, Rs. 28,500",
      },
      {
        id: "a6",
        date: "2026-07-15",
        type: "purchase",
        description: "Purchase recorded — BILL-2205, Rs. 11,500",
      },
      {
        id: "a7",
        date: "2026-07-16",
        type: "payment",
        description: "Payment of Rs. 11,500 via Bank Transfer",
      },
    ],
  },
  {
    id: "s3",
    name: "Kathmandu Beverage Co.",
    contactPerson: "Rajan Maharjan",
    phone: "9803312244",
    email: "orders@ktmbeverage.com",
    address: "Tripureshwor, Kathmandu",
    panVat: "300456123",
    notes: "Bulk crate discounts above Rs. 1,00,000 per order.",
    paymentTerms: "Net 30",
    status: "active",
    reliability: 45,
    createdAt: "2025-05-20",
    suppliedProducts: ["Coca-Cola 250ml", "Fanta 250ml", "Sprite 250ml"],
    purchases: [
      {
        id: "p6",
        date: "2026-07-24",
        billNo: "BILL-2203",
        description: "Coca-Cola 250ml x50 crates",
        amount: 87500,
      },
      {
        id: "p7",
        date: "2026-04-10",
        billNo: "BILL-2160",
        description: "Fanta & Sprite x40 crates",
        amount: 62000,
      },
    ],
    payments: [],
    activity: [
      {
        id: "a8",
        date: "2026-07-24",
        type: "purchase",
        description: "Purchase recorded — BILL-2203, Rs. 87,500",
      },
      {
        id: "a9",
        date: "2026-04-10",
        type: "purchase",
        description: "Purchase recorded — BILL-2160, Rs. 62,000",
      },
      {
        id: "a10",
        date: "2025-05-20",
        type: "created",
        description: "Supplier added to HisabKitab",
      },
    ],
  },
  {
    id: "s4",
    name: "Everest Household Supplies",
    contactPerson: "Manisha Tamang",
    phone: "9813345566",
    address: "Gongabu, Kathmandu",
    notes: "Good for soap & detergent restocks on short notice.",
    paymentTerms: "Cash on delivery",
    status: "active",
    reliability: 97,
    createdAt: "2026-01-10",
    suppliedProducts: ["Surf Excel 1kg", "Dettol Soap", "Colgate Toothpaste"],
    purchases: [
      {
        id: "p8",
        date: "2026-07-20",
        billNo: "BILL-2204",
        description: "Surf Excel 1kg x40, Soap x100",
        amount: 13400,
      },
      {
        id: "p9",
        date: "2026-05-22",
        billNo: "BILL-2208",
        description: "Dettol Soap x150, Colgate x80",
        amount: 15850,
      },
    ],
    payments: [
      { id: "pay4", date: "2026-07-20", amount: 13400, method: "Cash" },
      { id: "pay5", date: "2026-05-22", amount: 15850, method: "Cash" },
    ],
    activity: [
      {
        id: "a11",
        date: "2026-07-20",
        type: "purchase",
        description: "Purchase recorded — BILL-2204, Rs. 13,400",
      },
      {
        id: "a12",
        date: "2026-07-20",
        type: "payment",
        description: "Payment of Rs. 13,400 via Cash",
      },
      {
        id: "a13",
        date: "2026-01-10",
        type: "created",
        description: "Supplier added to HisabKitab",
      },
    ],
  },
  {
    id: "s5",
    name: "Sagarmatha Stationers",
    contactPerson: "Deepak Basnet",
    phone: "9860011223",
    email: "sagarmatha.stationers@yahoo.com",
    address: "Putalisadak, Kathmandu",
    paymentTerms: "Net 15",
    status: "inactive",
    reliability: 80,
    createdAt: "2024-09-01",
    suppliedProducts: ["A4 Exercise Copy", "Pens", "Whiteboard markers"],
    purchases: [
      {
        id: "p10",
        date: "2026-06-30",
        billNo: "BILL-2206",
        description: "A4 Exercise Copy x200",
        amount: 8000,
      },
    ],
    payments: [
      { id: "pay6", date: "2026-07-05", amount: 8000, method: "Bank Transfer" },
    ],
    activity: [
      {
        id: "a14",
        date: "2026-06-30",
        type: "purchase",
        description: "Purchase recorded — BILL-2206, Rs. 8,000",
      },
      {
        id: "a15",
        date: "2026-07-05",
        type: "payment",
        description: "Payment of Rs. 8,000 via Bank Transfer",
      },
      {
        id: "a16",
        date: "2026-07-06",
        type: "note",
        description: "Marked inactive — switched to a closer stationer",
      },
    ],
  },
  {
    id: "s6",
    name: "Gorkha Dairy Products",
    contactPerson: "Suman Gurung",
    phone: "9847701122",
    email: "gorkhadairy@gmail.com",
    address: "Pokhara-8, Kaski",
    paymentTerms: "Net 7",
    status: "active",
    reliability: 88,
    createdAt: "2026-03-18",
    suppliedProducts: ["Milk Powder", "Ghee 1L", "Paneer"],
    purchases: [
      {
        id: "p11",
        date: "2026-07-22",
        billNo: "BILL-2210",
        description: "Milk Powder x20, Ghee 1L x30",
        amount: 34500,
      },
    ],
    payments: [
      {
        id: "pay7",
        date: "2026-07-25",
        amount: 20000,
        method: "eSewa",
        note: "Partial payment",
      },
    ],
    activity: [
      {
        id: "a17",
        date: "2026-07-22",
        type: "purchase",
        description: "Purchase recorded — BILL-2210, Rs. 34,500",
      },
      {
        id: "a18",
        date: "2026-07-25",
        type: "payment",
        description: "Partial payment of Rs. 20,000 via eSewa",
      },
    ],
  },
  {
    id: "s7",
    name: "Machhapuchhre Trading",
    contactPerson: "Nabin Poudel",
    phone: "9856612233",
    address: "New Road, Pokhara",
    paymentTerms: "Net 30",
    status: "active",
    reliability: 55,
    createdAt: "2026-02-04",
    suppliedProducts: ["Biscuits", "Chocolates", "Chips"],
    purchases: [
      {
        id: "p12",
        date: "2026-06-05",
        billNo: "BILL-2195",
        description: "Biscuits & Chips assorted",
        amount: 22800,
      },
    ],
    payments: [],
    activity: [
      {
        id: "a19",
        date: "2026-06-05",
        type: "purchase",
        description: "Purchase recorded — BILL-2195, Rs. 22,800",
      },
    ],
  },
  {
    id: "s8",
    name: "Pashupati Agro Suppliers",
    contactPerson: "Radha Devi Shrestha",
    phone: "9802245566",
    email: "pashupatiagro@gmail.com",
    address: "Balkhu, Kathmandu",
    paymentTerms: "Cash on delivery",
    status: "active",
    reliability: 99,
    createdAt: "2026-07-10",
    suppliedProducts: ["Fresh Vegetables", "Eggs", "Potatoes"],
    purchases: [
      {
        id: "p13",
        date: "2026-07-30",
        billNo: "BILL-2212",
        description: "Fresh Vegetables & Eggs, weekly order",
        amount: 9200,
      },
    ],
    payments: [
      { id: "pay8", date: "2026-07-30", amount: 9200, method: "Cash" },
    ],
    activity: [
      {
        id: "a20",
        date: "2026-07-10",
        type: "created",
        description: "Supplier added to HisabKitab",
      },
      {
        id: "a21",
        date: "2026-07-30",
        type: "purchase",
        description: "Purchase recorded — BILL-2212, Rs. 9,200",
      },
      {
        id: "a22",
        date: "2026-07-30",
        type: "payment",
        description: "Payment of Rs. 9,200 via Cash",
      },
    ],
  },
  {
    id: "s9",
    name: "Lumbini Textiles",
    contactPerson: "Farid Ansari",
    phone: "9815567788",
    address: "Birgunj-4, Parsa",
    paymentTerms: "Net 45",
    status: "inactive",
    reliability: 30,
    createdAt: "2024-12-11",
    suppliedProducts: ["Cotton Sacks", "Packaging Bags"],
    purchases: [
      {
        id: "p14",
        date: "2026-03-02",
        billNo: "BILL-2140",
        description: "Packaging Bags x500",
        amount: 17250,
      },
    ],
    payments: [],
    activity: [
      {
        id: "a23",
        date: "2026-03-02",
        type: "purchase",
        description: "Purchase recorded — BILL-2140, Rs. 17,250",
      },
      {
        id: "a24",
        date: "2026-04-20",
        type: "note",
        description: "Marked inactive — no response after repeated follow-ups",
      },
    ],
  },
];

const MONTHLY_PURCHASE_TREND = [
  { month: "Feb", amount: 132000 },
  { month: "Mar", amount: 149000 },
  { month: "Apr", amount: 160000 },
  { month: "May", amount: 137000 },
  { month: "Jun", amount: 163000 },
  { month: "Jul", amount: 171000 },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function formatNPR(amount: number) {
  return `Rs. ${Math.round(amount).toLocaleString("en-IN")}`;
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

function isWithinRange(iso: string | null, range: DateRange) {
  if (range === "all") return true;
  if (!iso) return false;
  const diffDays = daysSince(iso);
  if (range === "today") return diffDays === 0;
  if (range === "week") return diffDays >= 0 && diffDays <= 7;
  if (range === "month") return diffDays >= 0 && diffDays <= 30;
  return true;
}

function getSupplierSummary(supplier: Supplier) {
  const totalPurchases = supplier.purchases.reduce((s, p) => s + p.amount, 0);
  const totalPaid = supplier.payments.reduce((s, p) => s + p.amount, 0);
  const outstanding = Math.max(totalPurchases - totalPaid, 0);
  const lastPurchaseDate = supplier.purchases.length
    ? supplier.purchases.reduce(
        (latest, p) => (p.date > latest ? p.date : latest),
        supplier.purchases[0].date,
      )
    : null;

  let paymentStatus: PaymentStatus = "paid";
  if (outstanding > 0 && totalPaid > 0) paymentStatus = "partial";
  else if (outstanding > 0) paymentStatus = "due";

  const overdue =
    paymentStatus !== "paid" &&
    lastPurchaseDate !== null &&
    daysSince(lastPurchaseDate) > 30;

  return {
    totalPurchases,
    totalPaid,
    outstanding,
    lastPurchaseDate,
    paymentStatus,
    overdue,
  };
}

const PAYMENT_STATUS_CONFIG: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  paid: {
    label: "Paid",
    className:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  partial: {
    label: "Partial",
    className:
      "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent",
  },
  due: {
    label: "Due",
    className:
      "bg-marigold-light text-marigold-dark dark:bg-marigold/20 dark:text-marigold",
  },
};

function downloadCSV(filename: string, rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const s = String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((row) => row.map(escape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const PAGE_SIZE = 5;

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

type Panel =
  | { mode: "add" }
  | { mode: "edit"; supplierId: string }
  | { mode: "profile"; supplierId: string; tab: ProfileTab }
  | null;

const emptyForm = {
  name: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  panVat: "",
  notes: "",
  bankName: "",
  accountName: "",
  accountNumber: "",
  paymentTerms: PAYMENT_TERMS[2],
  status: "active" as SupplierStatus,
};

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | SupplierStatus>(
    "all",
  );
  const [paymentFilter, setPaymentFilter] = useState<"all" | PaymentStatus>(
    "all",
  );
  const [dateRange, setDateRange] = useState<DateRange>("all");
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState<Panel>(null);
  const [form, setForm] = useState(emptyForm);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    method: "Cash",
    note: "",
  });
  const [showRecordPayment, setShowRecordPayment] = useState(false);

  const summaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getSupplierSummary>>();
    suppliers.forEach((s) => map.set(s.id, getSupplierSummary(s)));
    return map;
  }, [suppliers]);

  const filtered = useMemo(() => {
    return suppliers
      .filter((s) => {
        const summary = summaries.get(s.id)!;
        const matchesQuery =
          s.name.toLowerCase().includes(query.toLowerCase()) ||
          s.contactPerson.toLowerCase().includes(query.toLowerCase()) ||
          s.phone.includes(query);
        const matchesStatus =
          statusFilter === "all" || s.status === statusFilter;
        const matchesPayment =
          paymentFilter === "all" || summary.paymentStatus === paymentFilter;
        const matchesDate = isWithinRange(summary.lastPurchaseDate, dateRange);
        return matchesQuery && matchesStatus && matchesPayment && matchesDate;
      })
      .sort((a, b) => {
        const sb = summaries.get(b.id)!.outstanding;
        const sa = summaries.get(a.id)!.outstanding;
        return sb - sa;
      });
  }, [suppliers, query, statusFilter, paymentFilter, dateRange, summaries]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageSafe = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (pageSafe - 1) * PAGE_SIZE,
    pageSafe * PAGE_SIZE,
  );

  const stats = useMemo(() => {
    const now = new Date();
    const totalSuppliers = suppliers.length;
    const activeSuppliers = suppliers.filter(
      (s) => s.status === "active",
    ).length;
    const outstandingPayables = suppliers.reduce(
      (sum, s) => sum + summaries.get(s.id)!.outstanding,
      0,
    );
    const totalPurchasesThisMonth = suppliers
      .flatMap((s) => s.purchases)
      .filter(
        (p) =>
          new Date(p.date).getMonth() === now.getMonth() &&
          new Date(p.date).getFullYear() === now.getFullYear(),
      )
      .reduce((sum, p) => sum + p.amount, 0);
    const newSuppliersThisMonth = suppliers.filter(
      (s) =>
        new Date(s.createdAt).getMonth() === now.getMonth() &&
        new Date(s.createdAt).getFullYear() === now.getFullYear(),
    ).length;

    return {
      totalSuppliers,
      activeSuppliers,
      outstandingPayables,
      totalPurchasesThisMonth,
      newSuppliersThisMonth,
    };
  }, [suppliers, summaries]);

  const topByVolume = useMemo(() => {
    return [...suppliers]
      .map((s) => ({ supplier: s, total: summaries.get(s.id)!.totalPurchases }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [suppliers, summaries]);

  const topByOutstanding = useMemo(() => {
    return [...suppliers]
      .map((s) => ({
        supplier: s,
        outstanding: summaries.get(s.id)!.outstanding,
      }))
      .filter((s) => s.outstanding > 0)
      .sort((a, b) => b.outstanding - a.outstanding)
      .slice(0, 5);
  }, [suppliers, summaries]);

  const topByReliability = useMemo(() => {
    return [...suppliers]
      .filter((s) => s.status === "active")
      .sort((a, b) => b.reliability - a.reliability)
      .slice(0, 5);
  }, [suppliers]);

  const maxTrend = Math.max(...MONTHLY_PURCHASE_TREND.map((m) => m.amount), 1);
  const maxVolume = Math.max(...topByVolume.map((t) => t.total), 1);
  const maxOutstanding = Math.max(
    ...topByOutstanding.map((t) => t.outstanding),
    1,
  );

  const activeSupplier =
    panel && (panel.mode === "edit" || panel.mode === "profile")
      ? (suppliers.find((s) => s.id === panel.supplierId) ?? null)
      : null;

  function openAdd() {
    setForm(emptyForm);
    setPanel({ mode: "add" });
  }

  function openEdit(s: Supplier) {
    setForm({
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email ?? "",
      address: s.address,
      panVat: s.panVat ?? "",
      notes: s.notes ?? "",
      bankName: s.bankDetails?.bankName ?? "",
      accountName: s.bankDetails?.accountName ?? "",
      accountNumber: s.bankDetails?.accountNumber ?? "",
      paymentTerms: s.paymentTerms,
      status: s.status,
    });
    setPanel({ mode: "edit", supplierId: s.id });
  }

  function openProfile(s: Supplier, tab: ProfileTab = "overview") {
    setShowRecordPayment(false);
    setPanel({ mode: "profile", supplierId: s.id, tab });
  }

  function closePanel() {
    setPanel(null);
    setShowRecordPayment(false);
  }

  function handleDelete(id: string) {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Delete this supplier? This cannot be undone.")
    ) {
      return;
    }
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    if (panel && "supplierId" in panel && panel.supplierId === id) closePanel();
  }

  function handleSubmitForm(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.contactPerson.trim() || !form.phone.trim())
      return;

    const bankDetails: BankDetails | undefined =
      form.bankName.trim() ||
      form.accountName.trim() ||
      form.accountNumber.trim()
        ? {
            bankName: form.bankName.trim(),
            accountName: form.accountName.trim(),
            accountNumber: form.accountNumber.trim(),
          }
        : undefined;

    if (panel?.mode === "edit") {
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === panel.supplierId
            ? {
                ...s,
                name: form.name.trim(),
                contactPerson: form.contactPerson.trim(),
                phone: form.phone.trim(),
                email: form.email.trim() || undefined,
                address: form.address.trim(),
                panVat: form.panVat.trim() || undefined,
                notes: form.notes.trim() || undefined,
                bankDetails,
                paymentTerms: form.paymentTerms,
                status: form.status,
              }
            : s,
        ),
      );
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const newSupplier: Supplier = {
        id: crypto.randomUUID(),
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        address: form.address.trim(),
        panVat: form.panVat.trim() || undefined,
        notes: form.notes.trim() || undefined,
        bankDetails,
        paymentTerms: form.paymentTerms,
        status: form.status,
        reliability: 100,
        createdAt: today,
        suppliedProducts: [],
        purchases: [],
        payments: [],
        activity: [
          {
            id: crypto.randomUUID(),
            date: today,
            type: "created",
            description: "Supplier added to HisabKitab",
          },
        ],
      };
      setSuppliers((prev) => [newSupplier, ...prev]);
    }

    closePanel();
  }

  function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    if (!activeSupplier || !paymentForm.amount) return;
    const today = new Date().toISOString().slice(0, 10);
    const entry: PaymentEntry = {
      id: crypto.randomUUID(),
      date: today,
      amount: Number(paymentForm.amount) || 0,
      method: paymentForm.method,
      note: paymentForm.note.trim() || undefined,
    };
    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === activeSupplier.id
          ? {
              ...s,
              payments: [entry, ...s.payments],
              activity: [
                {
                  id: crypto.randomUUID(),
                  date: today,
                  type: "payment",
                  description: `Payment of ${formatNPR(entry.amount)} via ${entry.method}${
                    entry.note ? ` — ${entry.note}` : ""
                  }`,
                },
                ...s.activity,
              ],
            }
          : s,
      ),
    );
    setPaymentForm({ amount: "", method: "Cash", note: "" });
    setShowRecordPayment(false);
  }

  function exportLedger(s: Supplier) {
    const rows: (string | number)[][] = [
      ["Date", "Type", "Reference", "Description", "Amount"],
      ...s.purchases.map((p) => [
        p.date,
        "Purchase",
        p.billNo,
        p.description,
        p.amount,
      ]),
      ...s.payments.map((p) => [
        p.date,
        "Payment",
        p.method,
        p.note ?? "",
        -p.amount,
      ]),
    ];
    downloadCSV(`${s.name.replace(/\s+/g, "_")}_ledger.csv`, rows);
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Suppliers
          </h1>
          <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
            Manage suppliers, track purchases, and stay on top of what you owe.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="flex items-center gap-2 rounded-lg bg-steel-blue px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} />
          Add supplier
        </button>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          icon={Building2}
          label="Total suppliers"
          value={stats.totalSuppliers.toString()}
        />
        <StatCard
          icon={UserCheck}
          label="Active suppliers"
          value={stats.activeSuppliers.toString()}
        />
        <StatCard
          icon={Wallet}
          label="Outstanding payables"
          value={formatNPR(stats.outstandingPayables)}
          accent={stats.outstandingPayables > 0}
        />
        <StatCard
          icon={ShoppingBag}
          label="Purchases this month"
          value={formatNPR(stats.totalPurchasesThisMonth)}
        />
        <StatCard
          icon={UserPlus}
          label="New this month"
          value={stats.newSuppliersThisMonth.toString()}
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
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, contact, or phone..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>

        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | SupplierStatus);
              setPage(1);
            }}
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
        </div>

        <div className="relative">
          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value as "all" | PaymentStatus);
              setPage(1);
            }}
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All payment status</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="due">Due</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
        </div>

        <div className="relative">
          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value as DateRange);
              setPage(1);
            }}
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
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/50 dark:bg-dark-surface-2/50">
                <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                  Supplier
                </th>
                <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                  Contact
                </th>
                <th className="hidden px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted lg:table-cell">
                  Address
                </th>
                <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                  Total purchases
                </th>
                <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                  Outstanding
                </th>
                <th className="hidden px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted md:table-cell">
                  Last purchase
                </th>
                <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                  Payment
                </th>
                <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                  Status
                </th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-dark-surface">
              <AnimatePresence initial={false}>
                {paginated.map((s) => {
                  const summary = summaries.get(s.id)!;
                  return (
                    <motion.tr
                      key={s.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openProfile(s)}
                          className="text-left font-medium text-charcoal dark:text-dark-text hover:text-steel-blue dark:hover:text-sky-accent cursor-pointer"
                        >
                          {s.name}
                        </button>
                        {s.email && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground dark:text-dark-muted">
                            <Mail className="h-3 w-3" strokeWidth={2} />
                            {s.email}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground dark:text-dark-muted">
                        <p className="text-charcoal dark:text-dark-text">
                          {s.contactPerson}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs">
                          <Phone className="h-3 w-3" strokeWidth={2} />
                          {s.phone}
                        </p>
                      </td>
                      <td className="hidden px-4 py-3 text-muted-foreground dark:text-dark-muted lg:table-cell">
                        {s.address}
                      </td>
                      <td className="px-4 py-3 font-medium text-charcoal dark:text-dark-text">
                        {formatNPR(summary.totalPurchases)}
                      </td>
                      <td className="px-4 py-3 font-medium text-charcoal dark:text-dark-text">
                        {formatNPR(summary.outstanding)}
                      </td>
                      <td className="hidden px-4 py-3 text-muted-foreground dark:text-dark-muted md:table-cell">
                        {summary.lastPurchaseDate
                          ? formatDate(summary.lastPurchaseDate)
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${PAYMENT_STATUS_CONFIG[summary.paymentStatus].className}`}
                        >
                          {summary.overdue && (
                            <AlertTriangle
                              className="h-3 w-3"
                              strokeWidth={2.5}
                            />
                          )}
                          {PAYMENT_STATUS_CONFIG[summary.paymentStatus].label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                            s.status === "active"
                              ? "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent"
                              : "bg-pale-blue-grey/60 text-muted-foreground dark:bg-dark-surface-2/60 dark:text-dark-muted"
                          }`}
                        >
                          {s.status === "active" ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openProfile(s, "overview")}
                            title="View"
                            className="rounded-md p-1.5 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey hover:text-steel-blue dark:hover:bg-dark-surface-2 dark:hover:text-sky-accent cursor-pointer"
                          >
                            <Eye className="h-4 w-4" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openProfile(s, "ledger")}
                            title="View ledger"
                            className="rounded-md p-1.5 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey hover:text-steel-blue dark:hover:bg-dark-surface-2 dark:hover:text-sky-accent cursor-pointer"
                          >
                            <BookOpen className="h-4 w-4" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            title="Edit"
                            className="rounded-md p-1.5 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey hover:text-steel-blue dark:hover:bg-dark-surface-2 dark:hover:text-sky-accent cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(s.id)}
                            title="Delete"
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
        </div>

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-center bg-white dark:bg-dark-surface">
            <Building2
              className="h-8 w-8 text-muted-foreground dark:text-dark-muted"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">
              No suppliers found
            </p>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">
              Try a different search or filter.
            </p>
          </div>
        )}

        {filtered.length > 0 && (
          <div className="flex items-center justify-between border-t border-border dark:border-dark-border bg-white dark:bg-dark-surface px-4 py-3">
            <p className="text-xs text-muted-foreground dark:text-dark-muted">
              Showing {(pageSafe - 1) * PAGE_SIZE + 1}–
              {Math.min(pageSafe * PAGE_SIZE, filtered.length)} of{" "}
              {filtered.length}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={pageSafe <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-border dark:border-dark-border text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.25} />
              </button>
              <span className="px-2 text-xs font-medium text-charcoal dark:text-dark-text">
                Page {pageSafe} of {totalPages}
              </span>
              <button
                type="button"
                disabled={pageSafe >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-border dark:border-dark-border text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Analytics */}
      <div className="mt-8 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
        <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
          Monthly purchase trend
        </h2>
        <div className="mt-6 flex items-end gap-3 lg:gap-5">
          {MONTHLY_PURCHASE_TREND.map((m, i) => (
            <div
              key={m.month}
              className="flex flex-1 flex-col items-center gap-2"
            >
              <div className="flex h-40 w-full items-end justify-center">
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${(m.amount / maxTrend) * 100}%` }}
                  transition={{ duration: 0.4, delay: i * 0.04 }}
                  className="w-full max-w-[28px] rounded-t-sm bg-steel-blue dark:bg-sky-accent"
                  title={formatNPR(m.amount)}
                />
              </div>
              <span className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                {m.month}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-marigold" strokeWidth={2.25} />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Top suppliers by volume
            </h2>
          </div>
          <div className="mt-5 space-y-4">
            {topByVolume.map((t, i) => (
              <div key={t.supplier.id}>
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-charcoal dark:text-dark-text">
                    {i + 1}. {t.supplier.name}
                  </span>
                  <span className="shrink-0 pl-2 text-muted-foreground dark:text-dark-muted">
                    {formatNPR(t.total)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(t.total / maxVolume) * 100}%` }}
                    transition={{ duration: 0.4, delay: i * 0.05 }}
                    className="h-full rounded-full bg-steel-blue dark:bg-sky-accent"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 text-marigold"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Highest outstanding balance
            </h2>
          </div>
          <div className="mt-5 space-y-4">
            {topByOutstanding.length === 0 && (
              <p className="text-xs text-muted-foreground dark:text-dark-muted">
                Nothing outstanding right now.
              </p>
            )}
            {topByOutstanding.map((t, i) => (
              <div key={t.supplier.id}>
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-charcoal dark:text-dark-text">
                    {i + 1}. {t.supplier.name}
                  </span>
                  <span className="shrink-0 pl-2 text-marigold-dark dark:text-marigold">
                    {formatNPR(t.outstanding)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{
                      width: `${(t.outstanding / maxOutstanding) * 100}%`,
                    }}
                    transition={{ duration: 0.4, delay: i * 0.05 }}
                    className="h-full rounded-full bg-marigold"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
          <div className="flex items-center gap-2">
            <ClipboardList
              className="h-4 w-4 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.25}
            />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Supplier reliability
            </h2>
          </div>
          <div className="mt-5 space-y-4">
            {topByReliability.map((s, i) => {
              const color =
                s.reliability >= 90
                  ? "bg-emerald-500"
                  : s.reliability >= 70
                    ? "bg-marigold"
                    : "bg-red-500";
              return (
                <div key={s.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-charcoal dark:text-dark-text">
                      {i + 1}. {s.name}
                    </span>
                    <span className="shrink-0 pl-2 text-muted-foreground dark:text-dark-muted">
                      {s.reliability}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${s.reliability}%` }}
                      transition={{ duration: 0.4, delay: i * 0.05 }}
                      className={`h-full rounded-full ${color}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground dark:text-dark-muted">
            Reliability reflects how consistently payments are made on time
            against each supplier&apos;s agreed payment terms.
          </p>
        </div>
      </div>

      {/* Add / Edit supplier drawer */}
      <AnimatePresence>
        {(panel?.mode === "add" || panel?.mode === "edit") && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/40"
            onClick={closePanel}
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-md flex-col bg-white dark:bg-dark-surface"
            >
              <div className="flex items-center justify-between border-b border-border dark:border-dark-border px-6 py-4">
                <h2 className="text-lg font-semibold text-charcoal dark:text-dark-text">
                  {panel.mode === "edit" ? "Edit supplier" : "Add supplier"}
                </h2>
                <button
                  type="button"
                  onClick={closePanel}
                  className="rounded-md p-1 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" strokeWidth={2.25} />
                </button>
              </div>

              <form
                onSubmit={handleSubmitForm}
                className="flex-1 space-y-4 overflow-y-auto px-6 py-5"
              >
                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Supplier name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, name: e.target.value }))
                    }
                    placeholder="e.g. Himalaya Wholesalers"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Contact person
                    </label>
                    <input
                      type="text"
                      required
                      value={form.contactPerson}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          contactPerson: e.target.value,
                        }))
                      }
                      placeholder="e.g. Bishnu Adhikari"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Phone number
                    </label>
                    <input
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, phone: e.target.value }))
                      }
                      placeholder="98XXXXXXXX"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, email: e.target.value }))
                    }
                    placeholder="supplier@example.com"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, address: e.target.value }))
                    }
                    placeholder="e.g. Kalimati, Kathmandu"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      PAN / VAT (optional)
                    </label>
                    <input
                      type="text"
                      value={form.panVat}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, panVat: e.target.value }))
                      }
                      placeholder="300XXXXXX"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Payment terms
                    </label>
                    <select
                      value={form.paymentTerms}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, paymentTerms: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                    >
                      {PAYMENT_TERMS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="rounded-lg border border-border dark:border-dark-border p-3">
                  <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground dark:text-dark-muted">
                    <Banknote className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Bank details (optional)
                  </p>
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={form.bankName}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, bankName: e.target.value }))
                      }
                      placeholder="Bank name"
                      className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={form.accountName}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            accountName: e.target.value,
                          }))
                        }
                        placeholder="Account name"
                        className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                      />
                      <input
                        type="text"
                        value={form.accountNumber}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            accountNumber: e.target.value,
                          }))
                        }
                        placeholder="Account number"
                        className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Notes (optional)
                  </label>
                  <textarea
                    value={form.notes}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    placeholder="Anything worth remembering about this supplier..."
                    rows={3}
                    className="mt-1 w-full resize-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Status
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({ ...f, status: "active" }))
                      }
                      className={`rounded-lg border py-2 text-sm font-medium transition-colors cursor-pointer ${
                        form.status === "active"
                          ? "border-steel-blue bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent dark:border-sky-accent"
                          : "border-border dark:border-dark-border text-muted-foreground dark:text-dark-muted hover:border-steel-blue dark:hover:border-sky-accent"
                      }`}
                    >
                      Active
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({ ...f, status: "inactive" }))
                      }
                      className={`rounded-lg border py-2 text-sm font-medium transition-colors cursor-pointer ${
                        form.status === "inactive"
                          ? "border-charcoal bg-pale-blue-grey/70 text-charcoal dark:bg-dark-surface-2 dark:text-dark-text dark:border-dark-muted"
                          : "border-border dark:border-dark-border text-muted-foreground dark:text-dark-muted hover:border-steel-blue dark:hover:border-sky-accent"
                      }`}
                    >
                      Inactive
                    </button>
                  </div>
                </div>
              </form>

              <div className="flex gap-3 border-t border-border dark:border-dark-border px-6 py-4">
                <button
                  type="button"
                  onClick={closePanel}
                  className="flex-1 rounded-lg border border-border dark:border-dark-border py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  onClick={handleSubmitForm}
                  className="flex-1 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white hover:bg-sky-accent cursor-pointer"
                >
                  {panel.mode === "edit" ? "Save changes" : "Add supplier"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Supplier profile drawer */}
      <AnimatePresence>
        {panel?.mode === "profile" && activeSupplier && (
          <SupplierProfileDrawer
            supplier={activeSupplier}
            tab={panel.tab}
            onTabChange={(tab) =>
              setPanel({ mode: "profile", supplierId: activeSupplier.id, tab })
            }
            onClose={closePanel}
            onEdit={() => openEdit(activeSupplier)}
            onDelete={() => handleDelete(activeSupplier.id)}
            onExport={() => exportLedger(activeSupplier)}
            showRecordPayment={showRecordPayment}
            onToggleRecordPayment={() => setShowRecordPayment((v) => !v)}
            paymentForm={paymentForm}
            setPaymentForm={setPaymentForm}
            onSubmitPayment={handleRecordPayment}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Supplier profile drawer                                             */
/* ------------------------------------------------------------------ */

function SupplierProfileDrawer({
  supplier,
  tab,
  onTabChange,
  onClose,
  onEdit,
  onDelete,
  onExport,
  showRecordPayment,
  onToggleRecordPayment,
  paymentForm,
  setPaymentForm,
  onSubmitPayment,
}: {
  supplier: Supplier;
  tab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onExport: () => void;
  showRecordPayment: boolean;
  onToggleRecordPayment: () => void;
  paymentForm: { amount: string; method: string; note: string };
  setPaymentForm: (
    updater: (f: { amount: string; method: string; note: string }) => {
      amount: string;
      method: string;
      note: string;
    },
  ) => void;
  onSubmitPayment: (e: FormEvent) => void;
}) {
  const summary = getSupplierSummary(supplier);

  const ledger = [
    ...supplier.purchases.map((p) => ({
      id: p.id,
      date: p.date,
      type: "purchase" as const,
      label: p.billNo,
      description: p.description,
      amount: p.amount,
    })),
    ...supplier.payments.map((p) => ({
      id: p.id,
      date: p.date,
      type: "payment" as const,
      label: p.method,
      description: p.note ?? "Payment",
      amount: -p.amount,
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "ledger", label: "Ledger" },
    { id: "products", label: "Products" },
    { id: "activity", label: "Activity" },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      onClick={onClose}
    >
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-white dark:bg-dark-surface"
      >
        {/* Header */}
        <div className="border-b border-border dark:border-dark-border px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-charcoal dark:text-dark-text">
                {supplier.name}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground dark:text-dark-muted">
                {supplier.contactPerson} &middot; {supplier.paymentTerms}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-md p-1 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
            >
              <X className="h-4.5 w-4.5" strokeWidth={2.25} />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${PAYMENT_STATUS_CONFIG[summary.paymentStatus].className}`}
            >
              {summary.overdue && (
                <AlertTriangle className="h-3 w-3" strokeWidth={2.5} />
              )}
              {PAYMENT_STATUS_CONFIG[summary.paymentStatus].label}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                supplier.status === "active"
                  ? "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent"
                  : "bg-pale-blue-grey/60 text-muted-foreground dark:bg-dark-surface-2/60 dark:text-dark-muted"
              }`}
            >
              {supplier.status === "active" ? "Active" : "Inactive"}
            </span>
          </div>

          {/* Quick actions */}
          <div className="mt-4 flex flex-wrap gap-2">
            <QuickAction
              icon={Banknote}
              label="Record payment"
              onClick={onToggleRecordPayment}
            />
            <QuickAction
              icon={FileText}
              label="New purchase order"
              href={`/dashboard/purchases?supplier=${encodeURIComponent(supplier.name)}`}
            />
            <QuickAction
              icon={Printer}
              label="Print statement"
              onClick={() => window.print()}
            />
            <QuickAction
              icon={Download}
              label="Export ledger"
              onClick={onExport}
            />
            {supplier.phone && (
              <QuickAction
                icon={PhoneCall}
                label="Call"
                href={`tel:${supplier.phone}`}
              />
            )}
            {supplier.email && (
              <QuickAction
                icon={MailPlus}
                label="Email"
                href={`mailto:${supplier.email}`}
              />
            )}
          </div>

          <AnimatePresence initial={false}>
            {showRecordPayment && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                onSubmit={onSubmitPayment}
                className="mt-3 overflow-hidden rounded-lg border border-border dark:border-dark-border p-3"
              >
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min="0"
                    required
                    value={paymentForm.amount}
                    onChange={(e) =>
                      setPaymentForm((f) => ({ ...f, amount: e.target.value }))
                    }
                    placeholder="Amount (Rs.)"
                    className="col-span-1 rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-2.5 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                  <select
                    value={paymentForm.method}
                    onChange={(e) =>
                      setPaymentForm((f) => ({ ...f, method: e.target.value }))
                    }
                    className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-2.5 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                  >
                    <option>Cash</option>
                    <option>eSewa</option>
                    <option>Khalti</option>
                    <option>Bank Transfer</option>
                  </select>
                  <input
                    type="text"
                    value={paymentForm.note}
                    onChange={(e) =>
                      setPaymentForm((f) => ({ ...f, note: e.target.value }))
                    }
                    placeholder="Note (optional)"
                    className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-2.5 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>
                <button
                  type="submit"
                  className="mt-2 w-full rounded-lg bg-steel-blue py-2 text-sm font-semibold text-white hover:bg-sky-accent cursor-pointer"
                >
                  Save payment
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border dark:border-dark-border px-6">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`border-b-2 px-3 py-3 text-sm font-medium transition-colors cursor-pointer ${
                tab === t.id
                  ? "border-steel-blue text-steel-blue dark:border-sky-accent dark:text-sky-accent"
                  : "border-transparent text-muted-foreground dark:text-dark-muted hover:text-charcoal dark:hover:text-dark-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === "overview" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <MiniStat
                  label="Total purchases"
                  value={formatNPR(summary.totalPurchases)}
                />
                <MiniStat
                  label="Total paid"
                  value={formatNPR(summary.totalPaid)}
                />
                <MiniStat
                  label="Outstanding"
                  value={formatNPR(summary.outstanding)}
                  accent={summary.outstanding > 0}
                />
                <MiniStat
                  label="Last purchase"
                  value={
                    summary.lastPurchaseDate
                      ? formatDate(summary.lastPurchaseDate)
                      : "—"
                  }
                />
              </div>

              <div className="space-y-2.5 text-sm">
                <InfoRow icon={Phone} label={supplier.phone} />
                {supplier.email && (
                  <InfoRow icon={Mail} label={supplier.email} />
                )}
                {supplier.address && (
                  <InfoRow icon={MapPin} label={supplier.address} />
                )}
                {supplier.panVat && (
                  <InfoRow
                    icon={CreditCard}
                    label={`PAN/VAT: ${supplier.panVat}`}
                  />
                )}
              </div>

              {supplier.bankDetails && (
                <div className="rounded-lg border border-border dark:border-dark-border p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground dark:text-dark-muted">
                    <Banknote className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Bank details
                  </p>
                  <p className="text-sm text-charcoal dark:text-dark-text">
                    {supplier.bankDetails.bankName}
                  </p>
                  <p className="text-xs text-muted-foreground dark:text-dark-muted">
                    {supplier.bankDetails.accountName} &middot;{" "}
                    {supplier.bankDetails.accountNumber}
                  </p>
                </div>
              )}

              {supplier.notes && (
                <div className="rounded-lg bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 p-3">
                  <p className="mb-1 text-xs font-semibold text-muted-foreground dark:text-dark-muted">
                    Notes
                  </p>
                  <p className="text-sm text-charcoal dark:text-dark-text">
                    {supplier.notes}
                  </p>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={onEdit}
                  className="flex-1 rounded-lg border border-border dark:border-dark-border py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
                >
                  Edit supplier
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  className="flex-1 rounded-lg border border-red-200 dark:border-red-500/30 py-2.5 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                >
                  Delete supplier
                </button>
              </div>
            </div>
          )}

          {tab === "ledger" && (
            <div className="space-y-2.5">
              {ledger.length === 0 && (
                <p className="text-sm text-muted-foreground dark:text-dark-muted">
                  No transactions yet.
                </p>
              )}
              {ledger.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border dark:border-dark-border px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        entry.type === "purchase"
                          ? "bg-marigold-light dark:bg-marigold/20"
                          : "bg-pale-blue-grey dark:bg-dark-surface-2"
                      }`}
                    >
                      {entry.type === "purchase" ? (
                        <ArrowUpRight
                          className="h-3.5 w-3.5 text-marigold-dark dark:text-marigold"
                          strokeWidth={2.5}
                        />
                      ) : (
                        <ArrowDownRight
                          className="h-3.5 w-3.5 text-steel-blue dark:text-sky-accent"
                          strokeWidth={2.5}
                        />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-charcoal dark:text-dark-text">
                        {entry.label}
                      </p>
                      <p className="truncate text-xs text-muted-foreground dark:text-dark-muted">
                        {entry.description}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-semibold ${
                        entry.amount < 0
                          ? "text-steel-blue dark:text-sky-accent"
                          : "text-charcoal dark:text-dark-text"
                      }`}
                    >
                      {entry.amount < 0 ? "−" : ""}
                      {formatNPR(Math.abs(entry.amount))}
                    </p>
                    <p className="text-xs text-muted-foreground dark:text-dark-muted">
                      {formatDate(entry.date)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "products" && (
            <div>
              {supplier.suppliedProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground dark:text-dark-muted">
                  No products recorded for this supplier yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {supplier.suppliedProducts.map((prod) => (
                    <span
                      key={prod}
                      className="rounded-full border border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 px-3 py-1.5 text-sm text-charcoal dark:text-dark-text"
                    >
                      {prod}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-4">
              {supplier.activity
                .slice()
                .sort((a, b) => (a.date < b.date ? 1 : -1))
                .map((a) => (
                  <div key={a.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                        <Clock
                          className="h-3.5 w-3.5 text-steel-blue dark:text-sky-accent"
                          strokeWidth={2.25}
                        />
                      </span>
                      <span className="mt-1 w-px flex-1 bg-border dark:bg-dark-border" />
                    </div>
                    <div className="pb-4">
                      <p className="text-sm text-charcoal dark:text-dark-text">
                        {a.description}
                      </p>
                      <p className="text-xs text-muted-foreground dark:text-dark-muted">
                        {formatDate(a.date)}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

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

function MiniStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border dark:border-dark-border p-3">
      <p className="text-xs text-muted-foreground dark:text-dark-muted">{label}</p>
      <p
        className={`mt-1 text-base font-semibold ${
          accent
            ? "text-marigold-dark dark:text-marigold"
            : "text-charcoal dark:text-dark-text"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
}: {
  icon: IconComponent;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2.5 text-charcoal dark:text-dark-text">
      <Icon
        className="h-4 w-4 shrink-0 text-muted-foreground dark:text-dark-muted"
        strokeWidth={2}
      />
      <span className="truncate">{label}</span>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onClick,
  href,
}: {
  icon: IconComponent;
  label: string;
  onClick?: () => void;
  href?: string;
}) {
  const className =
    "flex items-center gap-1.5 rounded-lg border border-border dark:border-dark-border px-2.5 py-1.5 text-xs font-medium text-charcoal dark:text-dark-text hover:border-steel-blue hover:bg-pale-blue-grey/60 dark:hover:border-sky-accent dark:hover:bg-dark-surface-2 cursor-pointer";

  if (href) {
    return (
      <a href={href} className={className}>
        <Icon
          className="h-3.5 w-3.5 text-steel-blue dark:text-sky-accent"
          strokeWidth={2.25}
        />
        {label}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      <Icon
        className="h-3.5 w-3.5 text-steel-blue dark:text-sky-accent"
        strokeWidth={2.25}
      />
      {label}
    </button>
  );
}
