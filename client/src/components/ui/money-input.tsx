"use client";

import { useState, type InputHTMLAttributes } from "react";
import { cn } from "cn";

export interface MoneyInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "value" | "onChange" | "type"
  > {
  value: number | null;
  onChange: (value: number | null) => void;
}

function formatForDisplay(value: number): string {
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** NPR amount input — Nepali (lakh/crore) grouping, always 2 decimals on blur. */
export default function MoneyInput({
  id,
  value,
  onChange,
  placeholder = "0.00",
  disabled,
  className,
  ...props
}: MoneyInputProps) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState(value !== null ? String(value) : "");

  // `raw` only matters while focused — unfocused display always reads
  // `value` directly (below), and onFocus reseeds `raw` from it.
  const displayValue = focused
    ? raw
    : value !== null
      ? formatForDisplay(value)
      : "";

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const next = e.target.value;
    if (next !== "" && !/^\d*\.?\d{0,2}$/.test(next)) return;
    setRaw(next);
    if (next === "" || next === ".") {
      onChange(null);
      return;
    }
    const parsed = parseFloat(next);
    onChange(Number.isNaN(parsed) ? null : parsed);
  }

  return (
    <div className={cn("relative", className)}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
        Rs
      </span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={displayValue}
        placeholder={placeholder}
        onFocus={() => {
          setFocused(true);
          setRaw(value !== null ? String(value) : "");
        }}
        onBlur={() => setFocused(false)}
        onChange={handleChange}
        className="w-full rounded-lg border border-input bg-transparent py-2 pr-3 pl-8 text-sm tabular-nums outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
    </div>
  );
}
