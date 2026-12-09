"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "cn";

export interface QuantityInputProps {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  className?: string;
}

/** Integer stepper — clamps to [min, max], typing is digits-only. */
export default function QuantityInput({
  id,
  value,
  onChange,
  min = 0,
  max,
  disabled,
  className,
}: QuantityInputProps) {
  function clamp(n: number): number {
    let v = n;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    return v;
  }

  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const digits = e.target.value.replace(/\D/g, "");
    if (digits === "") {
      onChange(min);
      return;
    }
    onChange(clamp(parseInt(digits, 10)));
  }

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-lg border border-input",
        disabled && "opacity-50",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= min}
        aria-label="Decrease"
        className="flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus size={14} />
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        value={value}
        onChange={handleInput}
        className="w-12 border-x border-input bg-transparent py-1.5 text-center text-sm tabular-nums outline-none disabled:cursor-not-allowed"
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || (max !== undefined && value >= max)}
        aria-label="Increase"
        className="flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
