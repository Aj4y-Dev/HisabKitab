"use client";

import { useState, useMemo, type FormEvent, type ComponentType } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Package,
  Search,
  Plus,
  X,
  Pencil,
  Trash2,
  AlertTriangle,
  Boxes,
  TrendingDown,
  Wallet,
  ChevronDown,
} from "lucide-react";

type StockStatus = "in-stock" | "low-stock" | "out-of-stock";

type InventoryItem = {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  stock: number;
  reorderLevel: number;
  price: number;
};

const CATEGORIES = [
  "All",
  "Grocery",
  "Beverages",
  "Household",
  "Personal Care",
  "Stationery",
];

const INITIAL_ITEMS: InventoryItem[] = [
  {
    id: "1",
    name: "Basmati Rice (25kg)",
    sku: "GRC-0001",
    category: "Grocery",
    unit: "sack",
    stock: 42,
    reorderLevel: 10,
    price: 3200,
  },
  {
    id: "2",
    name: "Mustard Oil (5L)",
    sku: "GRC-0002",
    category: "Grocery",
    unit: "tin",
    stock: 8,
    reorderLevel: 10,
    price: 950,
  },
  {
    id: "3",
    name: "Sugar (1kg)",
    sku: "GRC-0003",
    category: "Grocery",
    unit: "packet",
    stock: 65,
    reorderLevel: 20,
    price: 115,
  },
  {
    id: "4",
    name: "Wai Wai Noodles",
    sku: "GRC-0004",
    category: "Grocery",
    unit: "packet",
    stock: 0,
    reorderLevel: 24,
    price: 20,
  },
  {
    id: "5",
    name: "Coca-Cola (250ml)",
    sku: "BEV-0001",
    category: "Beverages",
    unit: "bottle",
    stock: 120,
    reorderLevel: 48,
    price: 35,
  },
  {
    id: "6",
    name: "Real Juice (1L)",
    sku: "BEV-0002",
    category: "Beverages",
    unit: "carton",
    stock: 6,
    reorderLevel: 12,
    price: 180,
  },
  {
    id: "7",
    name: "Surf Excel (1kg)",
    sku: "HHD-0001",
    category: "Household",
    unit: "packet",
    stock: 18,
    reorderLevel: 8,
    price: 210,
  },
  {
    id: "8",
    name: "Dettol Soap",
    sku: "PCR-0001",
    category: "Personal Care",
    unit: "piece",
    stock: 3,
    reorderLevel: 15,
    price: 55,
  },
  {
    id: "9",
    name: "Colgate Toothpaste",
    sku: "PCR-0002",
    category: "Personal Care",
    unit: "tube",
    stock: 27,
    reorderLevel: 10,
    price: 95,
  },
  {
    id: "10",
    name: "A4 Exercise Copy",
    sku: "STA-0001",
    category: "Stationery",
    unit: "piece",
    stock: 54,
    reorderLevel: 20,
    price: 40,
  },
];

function getStockStatus(item: InventoryItem): StockStatus {
  if (item.stock === 0) return "out-of-stock";
  if (item.stock <= item.reorderLevel) return "low-stock";
  return "in-stock";
}

function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

const STATUS_CONFIG: Record<StockStatus, { label: string; className: string }> =
  {
    "in-stock": {
      label: "In stock",
      className:
        "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent",
    },
    "low-stock": {
      label: "Low stock",
      className:
        "bg-marigold-light text-marigold-dark dark:bg-marigold/20 dark:text-marigold",
    },
    "out-of-stock": {
      label: "Out of stock",
      className: "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400",
    },
  };

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>(INITIAL_ITEMS);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"all" | StockStatus>("all");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItem, setNewItem] = useState({
    name: "",
    sku: "",
    category: "Grocery",
    unit: "",
    stock: "",
    reorderLevel: "",
    price: "",
  });

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchesQuery =
        item.name.toLowerCase().includes(query.toLowerCase()) ||
        item.sku.toLowerCase().includes(query.toLowerCase());
      const matchesCategory = category === "All" || item.category === category;
      const matchesStatus =
        statusFilter === "all" || getStockStatus(item) === statusFilter;
      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [items, query, category, statusFilter]);

  const stats = useMemo(() => {
    const totalItems = items.length;
    const lowStock = items.filter(
      (i) => getStockStatus(i) === "low-stock",
    ).length;
    const outOfStock = items.filter(
      (i) => getStockStatus(i) === "out-of-stock",
    ).length;
    const totalValue = items.reduce((sum, i) => sum + i.stock * i.price, 0);
    return { totalItems, lowStock, outOfStock, totalValue };
  }, [items]);

  function handleAddItem(e: FormEvent) {
    e.preventDefault();
    if (!newItem.name.trim() || !newItem.sku.trim()) return;

    const item: InventoryItem = {
      id: crypto.randomUUID(),
      name: newItem.name.trim(),
      sku: newItem.sku.trim(),
      category: newItem.category,
      unit: newItem.unit.trim() || "piece",
      stock: Number(newItem.stock) || 0,
      reorderLevel: Number(newItem.reorderLevel) || 0,
      price: Number(newItem.price) || 0,
    };

    setItems((prev) => [item, ...prev]);
    setNewItem({
      name: "",
      sku: "",
      category: "Grocery",
      unit: "",
      stock: "",
      reorderLevel: "",
      price: "",
    });
    setShowAddModal(false);
  }

  function handleDelete(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Inventory
          </h1>
          <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
            Track stock levels across your shop.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 rounded-lg bg-steel-blue px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} />
          Add item
        </button>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Boxes}
          label="Total items"
          value={stats.totalItems.toString()}
        />
        <StatCard
          icon={AlertTriangle}
          label="Low stock"
          value={stats.lowStock.toString()}
          accent={stats.lowStock > 0}
        />
        <StatCard
          icon={TrendingDown}
          label="Out of stock"
          value={stats.outOfStock.toString()}
          danger={stats.outOfStock > 0}
        />
        <StatCard
          icon={Wallet}
          label="Stock value"
          value={formatNPR(stats.totalValue)}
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
            placeholder="Search by name or SKU..."
            className="w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-9 pr-3 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent"
          />
        </div>

        <div className="relative">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-dark-muted"
            strokeWidth={2.25}
          />
        </div>

        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | StockStatus)
            }
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="all">All status</option>
            <option value="in-stock">In stock</option>
            <option value="low-stock">Low stock</option>
            <option value="out-of-stock">Out of stock</option>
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
                Item
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                SKU
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Category
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Stock
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Price
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Value
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground dark:text-dark-muted">
                Status
              </th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-dark-surface">
            <AnimatePresence initial={false}>
              {filtered.map((item) => {
                const status = getStockStatus(item);
                return (
                  <motion.tr
                    key={item.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="border-b border-border dark:border-dark-border last:border-0 hover:bg-pale-blue-grey/30 dark:hover:bg-dark-surface-2/40"
                  >
                    <td className="px-4 py-3 font-medium text-charcoal dark:text-dark-text">
                      {item.name}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground dark:text-dark-muted">
                      {item.sku}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground dark:text-dark-muted">
                      {item.category}
                    </td>
                    <td className="px-4 py-3 text-charcoal dark:text-dark-text">
                      {item.stock} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-charcoal dark:text-dark-text">
                      {formatNPR(item.price)}
                    </td>
                    <td className="px-4 py-3 text-charcoal dark:text-dark-text">
                      {formatNPR(item.stock * item.price)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CONFIG[status].className}`}
                      >
                        {STATUS_CONFIG[status].label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="rounded-md p-1.5 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey hover:text-steel-blue dark:hover:bg-dark-surface-2 dark:hover:text-sky-accent cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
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
            <Package
              className="h-8 w-8 text-muted-foreground dark:text-dark-muted"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">
              No items found
            </p>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">
              Try a different search or filter.
            </p>
          </div>
        )}
      </div>

      {/* Add item modal */}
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
                  Add item
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-md p-1 text-muted-foreground dark:text-dark-muted hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" strokeWidth={2.25} />
                </button>
              </div>

              <form onSubmit={handleAddItem} className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Item name
                  </label>
                  <input
                    type="text"
                    required
                    value={newItem.name}
                    onChange={(e) =>
                      setNewItem((f) => ({ ...f, name: e.target.value }))
                    }
                    placeholder="e.g. Basmati Rice (25kg)"
                    className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      SKU
                    </label>
                    <input
                      type="text"
                      required
                      value={newItem.sku}
                      onChange={(e) =>
                        setNewItem((f) => ({ ...f, sku: e.target.value }))
                      }
                      placeholder="GRC-0011"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Category
                    </label>
                    <select
                      value={newItem.category}
                      onChange={(e) =>
                        setNewItem((f) => ({ ...f, category: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
                    >
                      {CATEGORIES.filter((c) => c !== "All").map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Stock
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newItem.stock}
                      onChange={(e) =>
                        setNewItem((f) => ({ ...f, stock: e.target.value }))
                      }
                      placeholder="0"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Unit
                    </label>
                    <input
                      type="text"
                      value={newItem.unit}
                      onChange={(e) =>
                        setNewItem((f) => ({ ...f, unit: e.target.value }))
                      }
                      placeholder="piece"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                      Reorder at
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newItem.reorderLevel}
                      onChange={(e) =>
                        setNewItem((f) => ({
                          ...f,
                          reorderLevel: e.target.value,
                        }))
                      }
                      placeholder="10"
                      className="mt-1 w-full rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-sm text-charcoal dark:text-dark-text outline-none focus:border-steel-blue dark:focus:border-sky-accent"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground dark:text-dark-muted">
                    Price per unit (Rs.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newItem.price}
                    onChange={(e) =>
                      setNewItem((f) => ({ ...f, price: e.target.value }))
                    }
                    placeholder="0"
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
                    Add item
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
  danger,
}: {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  value: string;
  accent?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${
            danger
              ? "bg-red-50 dark:bg-red-500/15"
              : accent
                ? "bg-marigold-light dark:bg-marigold/20"
                : "bg-pale-blue-grey dark:bg-dark-surface-2"
          }`}
        >
          <Icon
            className={`h-4.5 w-4.5 ${
              danger
                ? "text-red-600 dark:text-red-400"
                : accent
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
