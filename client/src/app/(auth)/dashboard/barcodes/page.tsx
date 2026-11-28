"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
} from "react";
import {
  Plus,
  Search,
  ScanLine,
  Camera,
  Barcode as BarcodeIcon,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Eye,
  Pencil,
  Printer,
  Download,
  Trash2,
  X,
  Package,
  ChevronLeft,
  ChevronRight,
  Link as LinkIcon,
} from "lucide-react";
import NextLink from "next/link";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type BarcodeFormat = "code128" | "code39" | "ean13" | "upc";

type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  barcode: string | null;
  format: BarcodeFormat | null;
  generatedDate: string | null; // ISO date, set when barcode assigned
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

const FORMAT_META: Record<BarcodeFormat, { label: string; digits: number }> = {
  code128: { label: "Code-128", digits: 10 },
  code39: { label: "Code-39", digits: 8 },
  ean13: { label: "EAN-13", digits: 13 },
  upc: { label: "UPC", digits: 12 },
};

function randomDigits(length: number) {
  let out = "";
  for (let i = 0; i < length; i++) out += Math.floor(Math.random() * 10);
  return out;
}

function generateBarcodeNumber(format: BarcodeFormat) {
  return randomDigits(FORMAT_META[format].digits);
}

const INITIAL_PRODUCTS: Product[] = [
  {
    id: "1",
    name: "Basmati Rice (25kg)",
    sku: "GRC-0001",
    category: "Grocery",
    price: 3200,
    stock: 42,
    barcode: "8901030875312",
    format: "ean13",
    generatedDate: addDays(-20),
  },
  {
    id: "2",
    name: "Mustard Oil (5L)",
    sku: "GRC-0002",
    category: "Grocery",
    price: 950,
    stock: 8,
    barcode: "8901030875329",
    format: "ean13",
    generatedDate: addDays(-20),
  },
  {
    id: "3",
    name: "Sugar (1kg)",
    sku: "GRC-0003",
    category: "Grocery",
    price: 115,
    stock: 65,
    barcode: null,
    format: null,
    generatedDate: null,
  },
  {
    id: "4",
    name: "Wai Wai Noodles",
    sku: "GRC-0004",
    category: "Grocery",
    price: 20,
    stock: 0,
    barcode: "890103087540",
    format: "upc",
    generatedDate: addDays(-14),
  },
  {
    id: "5",
    name: "Coca-Cola (250ml)",
    sku: "BEV-0001",
    category: "Beverages",
    price: 35,
    stock: 120,
    barcode: "8901030875336",
    format: "ean13",
    generatedDate: addDays(-14),
  },
  {
    id: "6",
    name: "Real Juice (1L)",
    sku: "BEV-0002",
    category: "Beverages",
    price: 180,
    stock: 6,
    barcode: null,
    format: null,
    generatedDate: null,
  },
  {
    id: "7",
    name: "Surf Excel (1kg)",
    sku: "HHD-0001",
    category: "Household",
    price: 210,
    stock: 18,
    barcode: "SKU-HHD0001A",
    format: "code128",
    generatedDate: addDays(0),
  },
  {
    id: "8",
    name: "Dettol Soap",
    sku: "PCR-0001",
    category: "Personal Care",
    price: 55,
    stock: 3,
    barcode: null,
    format: null,
    generatedDate: null,
  },
  {
    id: "9",
    name: "Colgate Toothpaste",
    sku: "PCR-0002",
    category: "Personal Care",
    price: 95,
    stock: 27,
    barcode: "SKU-PCR0002A",
    format: "code39",
    generatedDate: addDays(0),
  },
  {
    id: "10",
    name: "Wheat Flour (10kg)",
    sku: "GRC-0005",
    category: "Grocery",
    price: 850,
    stock: 15,
    barcode: "8901030875343",
    format: "ean13",
    generatedDate: addDays(-7),
  },
];

const CATEGORIES = ["Grocery", "Beverages", "Household", "Personal Care"];

type ScanRecord = { productId: string; barcode: string; time: string };

const INITIAL_SCAN_HISTORY: ScanRecord[] = [
  { productId: "1", barcode: "8901030875312", time: "10:14 AM" },
  { productId: "5", barcode: "8901030875336", time: "9:52 AM" },
  { productId: "7", barcode: "SKU-HHD0001A", time: "9:30 AM" },
];

function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

type BarcodeStatusFilter = "all" | "with" | "without";

const PAGE_SIZE = 6;

export default function BarcodeManagementPage() {
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [scanHistory, setScanHistory] =
    useState<ScanRecord[]>(INITIAL_SCAN_HISTORY);

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<BarcodeStatusFilter>("all");
  const [page, setPage] = useState(1);

  const [scanInput, setScanInput] = useState("");
  const [scanResult, setScanResult] = useState<Product | null>(null);
  const [scanNotFound, setScanNotFound] = useState<string | null>(null);
  const [assignTarget, setAssignTarget] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [selectedForGenerate, setSelectedForGenerate] = useState<Set<string>>(
    new Set(),
  );
  const [generateFormat, setGenerateFormat] = useState<BarcodeFormat>("ean13");

  const [printOpen, setPrintOpen] = useState(false);
  const [printProduct, setPrintProduct] = useState<Product | null>(null);
  const [printSize, setPrintSize] = useState<
    "small" | "medium" | "large" | "a4"
  >("medium");
  const [printCopies, setPrintCopies] = useState(4);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailMode, setDetailMode] = useState<"view" | "edit">("view");
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    sku: "",
    category: "",
    price: 0,
    stock: 0,
  });

  const today = todayISO();

  const summary = useMemo(() => {
    const withBarcode = products.filter((p) => p.barcode).length;
    const withoutBarcode = products.filter((p) => !p.barcode).length;
    const generatedToday = products.filter(
      (p) => p.generatedDate === today,
    ).length;
    const scannedToday = scanHistory.length;
    return { withBarcode, withoutBarcode, generatedToday, scannedToday };
  }, [products, scanHistory, today]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const q = query.trim().toLowerCase();
      const matchesQuery =
        q.length === 0 ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode ?? "").toLowerCase().includes(q);
      const matchesCategory =
        categoryFilter === "all" || p.category === categoryFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "with" && p.barcode) ||
        (statusFilter === "without" && !p.barcode);
      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [products, query, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function handleScanSubmit(code: string) {
    const trimmed = code.trim();
    if (!trimmed) return;
    const match = products.find((p) => p.barcode === trimmed);
    if (match) {
      setScanResult(match);
      setScanNotFound(null);
      setScanHistory((h) => [
        {
          productId: match.id,
          barcode: trimmed,
          time: new Date().toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          }),
        },
        ...h,
      ]);
    } else {
      setScanResult(null);
      setScanNotFound(trimmed);
    }
    setScanInput("");
  }

  function assignScannedBarcode() {
    if (!scanNotFound || !assignTarget) return;
    const format: BarcodeFormat =
      scanNotFound.length === 13
        ? "ean13"
        : scanNotFound.length === 12
          ? "upc"
          : "code128";
    setProducts((list) =>
      list.map((p) =>
        p.id === assignTarget
          ? { ...p, barcode: scanNotFound, format, generatedDate: today }
          : p,
      ),
    );
    setScanNotFound(null);
    setAssignTarget("");
  }

  async function openCamera() {
    setCameraOpen(true);
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      setCameraError(
        "Camera access was denied or is unavailable on this device.",
      );
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const unassignedProducts = products.filter((p) => !p.barcode);

  function toggleGenerateSelection(id: string) {
    setSelectedForGenerate((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleGenerate() {
    setProducts((list) =>
      list.map((p) =>
        selectedForGenerate.has(p.id)
          ? {
              ...p,
              barcode: generateBarcodeNumber(generateFormat),
              format: generateFormat,
              generatedDate: today,
            }
          : p,
      ),
    );
    setSelectedForGenerate(new Set());
    setGenerateOpen(false);
  }

  function openView(product: Product) {
    setDetailMode("view");
    setDetailProduct(product);
    setDetailOpen(true);
  }

  function openEdit(product: Product) {
    setDetailMode("edit");
    setDetailProduct(product);
    setEditForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      price: product.price,
      stock: product.stock,
    });
    setDetailOpen(true);
  }

  function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!detailProduct) return;
    setProducts((list) =>
      list.map((p) => (p.id === detailProduct.id ? { ...p, ...editForm } : p)),
    );
    setDetailOpen(false);
  }

  function openPrint(product: Product) {
    setPrintProduct(product);
    setPrintSize("medium");
    setPrintCopies(4);
    setPrintOpen(true);
  }

  function downloadBarcode(product: Product) {
    if (!product.barcode) return;
    const svg = buildBarcodeSVG(product.barcode, 260, 90);
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${product.sku}-barcode.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function removeBarcode(id: string) {
    if (confirm("Remove the barcode assigned to this product?")) {
      setProducts((list) =>
        list.map((p) =>
          p.id === id
            ? { ...p, barcode: null, format: null, generatedDate: null }
            : p,
        ),
      );
    }
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Barcode Management
          </h1>
          <p className="mt-1 text-sm text-muted dark:text-dark-muted">
            Generate barcodes, print labels, and scan products for sale.
          </p>
        </div>
        <button
          onClick={() => setGenerateOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Generate Barcode
        </button>
      </div>

      {/* Summary cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={BarcodeIcon}
          label="Products with barcodes"
          value={summary.withBarcode.toString()}
          tone="blue"
        />
        <StatCard
          icon={AlertTriangle}
          label="Products without barcodes"
          value={summary.withoutBarcode.toString()}
          tone="marigold"
        />
        <StatCard
          icon={CheckCircle2}
          label="Barcodes generated today"
          value={summary.generatedToday.toString()}
          tone="green"
        />
        <StatCard
          icon={ScanLine}
          label="Recently scanned"
          value={summary.scannedToday.toString()}
          tone="neutral"
        />
      </div>

      {/* Scan section */}
      <div className="mt-6 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
        <div className="flex items-center gap-2">
          <ScanLine
            className="h-4 w-4 text-steel-blue dark:text-sky-accent"
            strokeWidth={2.25}
          />
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
            Scan Barcode
          </h2>
        </div>
        <p className="mt-1 text-xs text-muted dark:text-dark-muted">
          Click the field below and scan with a USB scanner, or use your camera.
          USB scanners type the code and press Enter automatically.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <ScanLine
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-steel-blue dark:text-sky-accent"
              strokeWidth={2}
            />
            <input
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleScanSubmit(scanInput);
              }}
              placeholder="Scan or type a barcode number, then press Enter..."
              className="w-full rounded-lg border-2 border-dashed border-border dark:border-dark-border bg-pale-blue-grey/30 dark:bg-dark-surface-2/40 py-4 pl-12 pr-4 text-base font-medium text-charcoal dark:text-dark-text outline-none transition-colors placeholder:text-muted dark:placeholder:text-dark-muted focus:border-steel-blue dark:focus:border-sky-accent"
            />
          </div>
          <button
            onClick={openCamera}
            className="flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border dark:border-dark-border px-5 py-4 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:border-steel-blue hover:bg-pale-blue-grey/60 dark:hover:bg-dark-surface-2"
          >
            <Camera className="h-4 w-4" strokeWidth={2.25} />
            Scan with camera
          </button>
        </div>

        {scanResult && (
          <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-dark-surface">
              <Package
                className="h-6 w-6 text-emerald-600 dark:text-emerald-400"
                strokeWidth={2}
              />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-1.5">
                <CheckCircle2
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  strokeWidth={2.25}
                />
                <p className="text-sm font-semibold text-charcoal dark:text-dark-text">
                  {scanResult.name}
                </p>
              </div>
              <p className="mt-0.5 text-xs text-muted dark:text-dark-muted">
                SKU {scanResult.sku} · {scanResult.category} ·{" "}
                {scanResult.barcode}
              </p>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold text-charcoal dark:text-dark-text">
                {formatNPR(scanResult.price)}
              </p>
              <p
                className={`text-xs font-medium ${scanResult.stock === 0 ? "text-red-500 dark:text-red-400" : "text-muted dark:text-dark-muted"}`}
              >
                {scanResult.stock === 0
                  ? "Out of stock"
                  : `${scanResult.stock} in stock`}
              </p>
            </div>
          </div>
        )}

        {scanNotFound && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/30 dark:bg-red-500/10">
            <div className="flex items-start gap-2.5">
              <XCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-red-500 dark:text-red-400"
                strokeWidth={2.25}
              />
              <div className="flex-1">
                <p className="text-sm font-semibold text-charcoal dark:text-dark-text">
                  No product matches barcode &ldquo;{scanNotFound}&rdquo;
                </p>
                <p className="mt-0.5 text-xs text-muted dark:text-dark-muted">
                  Assign this code to an existing product, or create a new
                  product first.
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    value={assignTarget}
                    onChange={(e) => setAssignTarget(e.target.value)}
                    className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                  >
                    <option value="">
                      Select a product without a barcode...
                    </option>
                    {unassignedProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={assignScannedBarcode}
                    disabled={!assignTarget}
                    className="rounded-lg bg-steel-blue dark:bg-sky-accent px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-steel-blue"
                  >
                    Assign barcode
                  </button>
                  <NextLink
                    href="/dashboard/inventory"
                    className="flex items-center gap-1 text-sm font-medium text-steel-blue transition-colors hover:text-sky-accent dark:text-sky-accent dark:hover:text-steel-blue"
                  >
                    <LinkIcon className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Create new product
                  </NextLink>
                </div>
              </div>
            </div>
          </div>
        )}

        {cameraOpen && (
          <div className="mt-4 rounded-xl border border-border dark:border-dark-border bg-charcoal p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-white/70">
                Camera preview
              </p>
              <button
                onClick={closeCamera}
                className="rounded-lg p-1 text-white/70 hover:bg-white/10"
              >
                <X className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>
            {cameraError ? (
              <p className="mt-3 text-sm text-red-300">{cameraError}</p>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="mt-3 w-full rounded-lg"
                />
                <p className="mt-2 text-[11px] text-white/50">
                  Live decoding needs a barcode-reading library (e.g.
                  @zxing/browser) — not yet installed. For now, type the code
                  into the field above.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Search + filters */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted dark:text-dark-muted"
            strokeWidth={2.25}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, SKU, or barcode..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors placeholder:text-muted dark:placeholder:text-dark-muted focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
        >
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as BarcodeStatusFilter);
            setPage(1);
          }}
          className="rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
        >
          <option value="all">All statuses</option>
          <option value="with">Has barcode</option>
          <option value="without">No barcode</option>
        </select>
      </div>

      {/* Table */}
      <div className="mt-4 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border dark:border-dark-border bg-pale-blue-grey/40 dark:bg-dark-surface-2/40 text-left text-muted dark:text-dark-muted">
                <th className="px-5 py-3 font-medium">Product</th>
                <th className="px-5 py-3 font-medium">SKU</th>
                <th className="px-5 py-3 font-medium">Barcode</th>
                <th className="px-5 py-3 font-medium">Category</th>
                <th className="px-5 py-3 font-medium">Price</th>
                <th className="px-5 py-3 font-medium">Stock</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center text-sm text-muted dark:text-dark-muted"
                  >
                    No products match your filters.
                  </td>
                </tr>
              ) : (
                paginated.map((product) => (
                  <tr
                    key={product.id}
                    className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                  >
                    <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                      {product.name}
                    </td>
                    <td className="px-5 py-3.5 text-muted dark:text-dark-muted">
                      {product.sku}
                    </td>
                    <td className="px-5 py-3.5">
                      {product.barcode ? (
                        <span className="font-mono text-xs text-charcoal dark:text-dark-text">
                          {product.barcode}
                        </span>
                      ) : (
                        <span className="text-xs text-muted dark:text-dark-muted">
                          Not assigned
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-muted dark:text-dark-muted">
                      {product.category}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-charcoal dark:text-dark-text">
                      {formatNPR(product.price)}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={
                          product.stock === 0
                            ? "font-medium text-red-500 dark:text-red-400"
                            : "text-muted dark:text-dark-muted"
                        }
                      >
                        {product.stock}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {product.barcode ? (
                        <span className="flex w-fit items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" strokeWidth={2.5} />
                          Active
                        </span>
                      ) : (
                        <span className="flex w-fit items-center gap-1 rounded-full bg-marigold-light px-2.5 py-1 text-[11px] font-semibold text-marigold-dark dark:bg-marigold/20 dark:text-marigold">
                          <AlertTriangle
                            className="h-3 w-3"
                            strokeWidth={2.5}
                          />
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <IconButton
                          icon={Eye}
                          label="View"
                          onClick={() => openView(product)}
                        />
                        <IconButton
                          icon={Pencil}
                          label="Edit"
                          onClick={() => openEdit(product)}
                        />
                        <IconButton
                          icon={Printer}
                          label="Print label"
                          onClick={() => openPrint(product)}
                          disabled={!product.barcode}
                        />
                        <IconButton
                          icon={Download}
                          label="Download barcode"
                          onClick={() => downloadBarcode(product)}
                          disabled={!product.barcode}
                        />
                        <IconButton
                          icon={Trash2}
                          label="Remove barcode"
                          onClick={() => removeBarcode(product.id)}
                          disabled={!product.barcode}
                          danger
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border dark:border-dark-border px-5 py-3.5">
          <p className="text-xs text-muted dark:text-dark-muted">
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
            <span className="px-2 text-xs font-medium text-muted dark:text-dark-muted">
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

      {/* Generate barcode modal */}
      {generateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
            <div className="flex items-center justify-between border-b border-border dark:border-dark-border pb-4">
              <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
                Generate barcodes
              </h2>
              <button
                onClick={() => setGenerateOpen(false)}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
              >
                <X className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <Field label="Barcode format">
                <select
                  value={generateFormat}
                  onChange={(e) =>
                    setGenerateFormat(e.target.value as BarcodeFormat)
                  }
                  className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                >
                  {(Object.keys(FORMAT_META) as BarcodeFormat[]).map((f) => (
                    <option key={f} value={f}>
                      {FORMAT_META[f].label}
                    </option>
                  ))}
                </select>
              </Field>

              <div>
                <p className="text-xs font-medium text-muted dark:text-dark-muted">
                  Select products without a barcode ({unassignedProducts.length}{" "}
                  available)
                </p>
                <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border dark:border-dark-border p-2">
                  {unassignedProducts.length === 0 ? (
                    <p className="px-2 py-4 text-center text-xs text-muted dark:text-dark-muted">
                      Every product already has a barcode.
                    </p>
                  ) : (
                    unassignedProducts.map((p) => (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-pale-blue-grey/60 dark:hover:bg-dark-surface-2"
                      >
                        <input
                          type="checkbox"
                          checked={selectedForGenerate.has(p.id)}
                          onChange={() => toggleGenerateSelection(p.id)}
                          className="h-4 w-4 rounded border-border text-steel-blue focus:ring-steel-blue dark:border-dark-border"
                        />
                        <span className="flex-1 text-charcoal dark:text-dark-text">
                          {p.name}
                        </span>
                        <span className="text-xs text-muted dark:text-dark-muted">
                          {p.sku}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => setGenerateOpen(false)}
                  className="rounded-lg border border-border dark:border-dark-border px-4 py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
                >
                  Cancel
                </button>
                <button
                  onClick={handleGenerate}
                  disabled={selectedForGenerate.size === 0}
                  className="rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-steel-blue"
                >
                  Generate{" "}
                  {selectedForGenerate.size > 0
                    ? `(${selectedForGenerate.size})`
                    : ""}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View / Edit modal */}
      {detailOpen && detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
            <div className="flex items-center justify-between border-b border-border dark:border-dark-border pb-4">
              <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
                {detailMode === "view" ? "Product details" : "Edit product"}
              </h2>
              <button
                onClick={() => setDetailOpen(false)}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
              >
                <X className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>

            {detailMode === "view" ? (
              <div className="mt-5 space-y-4">
                {detailProduct.barcode ? (
                  <div className="flex flex-col items-center rounded-lg border border-border dark:border-dark-border p-4">
                    <BarcodeVisual
                      value={detailProduct.barcode}
                      width={240}
                      height={80}
                    />
                    <p className="mt-2 font-mono text-sm text-charcoal dark:text-dark-text">
                      {detailProduct.barcode}
                    </p>
                    <p className="text-xs text-muted dark:text-dark-muted">
                      {FORMAT_META[detailProduct.format!].label}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border dark:border-dark-border p-6 text-sm text-muted dark:text-dark-muted">
                    <AlertTriangle className="h-4 w-4" strokeWidth={2.25} />
                    No barcode assigned
                  </div>
                )}
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <DetailRow label="Name" value={detailProduct.name} />
                  <DetailRow label="SKU" value={detailProduct.sku} />
                  <DetailRow label="Category" value={detailProduct.category} />
                  <DetailRow
                    label="Price"
                    value={formatNPR(detailProduct.price)}
                  />
                  <DetailRow
                    label="Stock"
                    value={detailProduct.stock.toString()}
                  />
                </dl>
              </div>
            ) : (
              <form onSubmit={saveEdit} className="mt-5 space-y-4">
                <Field label="Product name">
                  <TextInput
                    value={editForm.name}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, name: e.target.value }))
                    }
                    required
                  />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="SKU">
                    <TextInput
                      value={editForm.sku}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, sku: e.target.value }))
                      }
                      required
                    />
                  </Field>
                  <Field label="Category">
                    <select
                      value={editForm.category}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, category: e.target.value }))
                      }
                      className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Selling price (Rs.)">
                    <TextInput
                      type="number"
                      min="0"
                      value={editForm.price}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          price: Number(e.target.value),
                        }))
                      }
                      required
                    />
                  </Field>
                  <Field label="Current stock">
                    <TextInput
                      type="number"
                      min="0"
                      value={editForm.stock}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          stock: Number(e.target.value),
                        }))
                      }
                      required
                    />
                  </Field>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setDetailOpen(false)}
                    className="rounded-lg border border-border dark:border-dark-border px-4 py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
                  >
                    Save changes
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Print modal */}
      {printOpen && printProduct && printProduct.barcode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:p-6">
            <div className="flex items-center justify-between border-b border-border dark:border-dark-border pb-4 print:hidden">
              <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
                Print barcode label
              </h2>
              <button
                onClick={() => setPrintOpen(false)}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-pale-blue-grey dark:text-dark-muted dark:hover:bg-dark-surface-2"
              >
                <X className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 print:hidden">
              <Field label="Label size">
                <select
                  value={printSize}
                  onChange={(e) =>
                    setPrintSize(e.target.value as typeof printSize)
                  }
                  className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                >
                  <option value="small">Small sticker (25 x 15mm)</option>
                  <option value="medium">Medium sticker (40 x 25mm)</option>
                  <option value="large">Large sticker (50 x 30mm)</option>
                  <option value="a4">A4 sheet (grid layout)</option>
                </select>
              </Field>
              <Field label="Number of copies">
                <TextInput
                  type="number"
                  min="1"
                  max="100"
                  value={printCopies}
                  onChange={(e) => setPrintCopies(Number(e.target.value))}
                />
              </Field>
            </div>

            <div className="mt-5 rounded-lg border border-border dark:border-dark-border bg-pale-blue-grey/30 dark:bg-dark-surface-2/40 p-4">
              <div
                className={
                  printSize === "a4"
                    ? "grid grid-cols-3 gap-3"
                    : "flex flex-wrap gap-3"
                }
              >
                {Array.from({ length: printCopies }).map((_, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-2"
                  >
                    <BarcodeVisual
                      value={printProduct.barcode!}
                      width={
                        printSize === "small"
                          ? 110
                          : printSize === "medium"
                            ? 150
                            : 180
                      }
                      height={
                        printSize === "small"
                          ? 40
                          : printSize === "medium"
                            ? 55
                            : 65
                      }
                    />
                    <p className="mt-1 truncate text-[10px] font-medium text-charcoal dark:text-dark-text">
                      {printProduct.name}
                    </p>
                    <p className="font-mono text-[10px] text-muted dark:text-dark-muted">
                      {printProduct.barcode}
                    </p>
                    <p className="text-[10px] font-semibold text-steel-blue dark:text-sky-accent">
                      {formatNPR(printProduct.price)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3 print:hidden">
              <button
                onClick={() => setPrintOpen(false)}
                className="rounded-lg border border-border dark:border-dark-border px-4 py-2.5 text-sm font-semibold text-charcoal dark:text-dark-text transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-lg bg-steel-blue dark:bg-sky-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent dark:hover:bg-steel-blue"
              >
                <Printer className="h-4 w-4" strokeWidth={2.25} />
                Print
              </button>
            </div>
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
        <span className="text-xs font-medium text-muted dark:text-dark-muted">
          {label}
        </span>
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
        {value}
      </p>
    </div>
  );
}

function IconButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  danger,
}: {
  icon: IconComponent;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`rounded-lg p-1.5 text-muted transition-colors disabled:cursor-not-allowed disabled:opacity-30 dark:text-dark-muted ${
        danger
          ? "hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
          : "hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
      }`}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
    </button>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted dark:text-dark-muted">{label}</dt>
      <dd className="mt-0.5 font-medium text-charcoal dark:text-dark-text">
        {value}
      </dd>
    </div>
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
      <label className="text-xs font-medium text-muted dark:text-dark-muted">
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

/**
 * Deterministic visual barcode (bars generated from character codes).
 * This renders a barcode-*looking* SVG for labels/screen display — it is
 * NOT a real Code-128/EAN-13 encoder, so it won't scan with a real reader.
 * Swap in a library like `jsbarcode` for scannable output; see notes below.
 */
function buildBars(value: string) {
  const bars: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    bars.push(1 + (code % 3));
    bars.push(1 + ((code * 7) % 2));
  }
  return bars;
}

function BarcodeVisual({
  value,
  width = 200,
  height = 70,
}: {
  value: string;
  width?: number;
  height?: number;
}) {
  const bars = buildBars(value);
  const totalUnits = bars.reduce((a, b) => a + b, 0);
  const unitWidth = width / totalUnits;
  const barStarts = bars.map((_, i) =>
    bars.slice(0, i).reduce((sum, w) => sum + w * unitWidth, 0),
  );

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <rect x={0} y={0} width={width} height={height} fill="white" />
      {bars.map((w, i) => {
        if (i % 2 !== 0) return null;
        return (
          <rect
            key={i}
            x={barStarts[i]}
            y={4}
            width={w * unitWidth}
            height={height - 16}
            fill="#1f2937"
          />
        );
      })}
    </svg>
  );
}

function buildBarcodeSVG(value: string, width: number, height: number) {
  const bars = buildBars(value);
  const totalUnits = bars.reduce((a, b) => a + b, 0);
  const unitWidth = width / totalUnits;
  let x = 0;
  let rects = "";
  bars.forEach((w, i) => {
    const barX = x;
    x += w * unitWidth;
    if (i % 2 === 0) {
      rects += `<rect x="${barX}" y="4" width="${w * unitWidth}" height="${height - 24}" fill="#1f2937" />`;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="white"/>${rects}<text x="${width / 2}" y="${height - 6}" font-size="11" text-anchor="middle" font-family="monospace" fill="#1f2937">${value}</text></svg>`;
}
