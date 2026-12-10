"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { customInstance } from "@/api/axios-instance";
import { formatMoney } from "@/utils/format";
import type { Product } from "@/api/generated/models/product";

/**
 * Always-focused-after-add product search for the POS. A USB/Bluetooth
 * barcode scanner types the barcode then sends Enter — handled the same way
 * as a person typing a SKU/name and pressing Enter: on Enter we re-query
 * synchronously for an exact SKU/barcode match first (so a scan never waits
 * on the debounce), falling back to the first fuzzy result.
 */
export default function ProductSearchBar({
  businessId,
  onAdd,
  inputRef,
}: {
  businessId: string;
  onAdd: (product: Product) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [highlighted, setHighlighted] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  // Derived, not its own state — avoids a synchronous setState-in-effect
  // just to clear it when the query empties out (see the effect below,
  // which only ever sets state inside the async/debounced branch).
  const open = !dismissed && query.trim().length > 0 && results.length > 0;

  useEffect(() => {
    if (!query.trim()) return;
    let active = true;
    const handle = setTimeout(async () => {
      const res = await customInstance<{ data: Product[] }>({
        url: `/businesses/${businessId}/products`,
        method: "GET",
        params: { search: query, limit: 8, status: "ACTIVE" },
      });
      if (!active) return;
      setResults(res.data);
      setHighlighted(0);
      setDismissed(false);
    }, 180);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [query, businessId]);

  function addAndReset(product: Product) {
    onAdd(product);
    setQuery("");
    setResults([]);
    inputRef.current?.focus();
  }

  async function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((h) => Math.min(h + 1, results.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => Math.max(h - 1, 0));
      return;
    }
    if (e.key === "Escape") {
      setQuery("");
      setResults([]);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const trimmed = query.trim();
      if (!trimmed) return;
      // Exact SKU/barcode match wins outright — the scanner case.
      const exact = results.find((p) => p.sku.toLowerCase() === trimmed.toLowerCase() || p.barcode === trimmed);
      if (exact) {
        addAndReset(exact);
        return;
      }
      if (results.length > 0) {
        addAndReset(results[highlighted] ?? results[0]);
        return;
      }
      // Debounce hasn't resolved yet (fast scanner) — query directly for an exact match.
      const res = await customInstance<{ data: Product[] }>({
        url: `/businesses/${businessId}/products`,
        method: "GET",
        params: { search: trimmed, limit: 1, status: "ACTIVE" },
      });
      if (res.data[0]) addAndReset(res.data[0]);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-2 rounded-lg border border-input bg-transparent px-3 py-2.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        <Search size={16} className="shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setDismissed(false)}
          onBlur={() => setTimeout(() => setDismissed(true), 150)}
          placeholder="Search name, SKU, or scan barcode…  (press / to focus)"
          className="w-full bg-transparent text-sm outline-none"
          aria-label="Search products"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open ? `${listboxId}-option-${highlighted}` : undefined}
          autoComplete="off"
        />
      </div>
      {open && results.length > 0 && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg dark:border-dark-border"
        >
          {results.map((p, i) => {
            const isOut = p.currentStock === 0;
            return (
              <button
                key={p.id}
                id={`${listboxId}-option-${i}`}
                role="option"
                aria-selected={i === highlighted}
                type="button"
                onClick={() => addAndReset(p)}
                onMouseEnter={() => setHighlighted(i)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors ${
                  i === highlighted ? "bg-pale-blue-grey dark:bg-dark-surface-2" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-charcoal dark:text-dark-text">{p.name}</p>
                  <p className="font-mono text-xs text-muted-foreground dark:text-dark-muted">{p.sku}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {isOut ? (
                    <Badge variant="destructive">Out of stock</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground dark:text-dark-muted">{p.currentStock} in stock</span>
                  )}
                  <span className="font-semibold tabular-nums">{formatMoney(p.sellingPrice)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
