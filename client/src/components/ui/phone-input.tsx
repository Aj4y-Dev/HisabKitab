"use client";

import type { InputHTMLAttributes } from "react";
import { cn } from "cn";

export interface PhoneInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "value" | "onChange" | "type"
  > {
  value: string;
  onChange: (value: string) => void;
}

/** Nepal mobile number input — fixed +977 prefix, 10-digit local number. */
export default function PhoneInput({
  id,
  value,
  onChange,
  placeholder = "98XXXXXXXX",
  disabled,
  className,
  ...props
}: PhoneInputProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg border border-input bg-transparent pl-3 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <span className="shrink-0 text-sm font-medium text-muted-foreground">
        +977
      </span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
        className="w-full bg-transparent py-2 pr-3 text-sm tabular-nums outline-none disabled:cursor-not-allowed"
        {...props}
      />
    </div>
  );
}
