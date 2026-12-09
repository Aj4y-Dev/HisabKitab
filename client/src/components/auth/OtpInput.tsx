"use client";

import { useRef } from "react";
import type { ClipboardEvent, KeyboardEvent } from "react";

interface OtpInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  length?: number;
  error?: boolean;
  disabled?: boolean;
}

/**
 * Six boxes sharing one logical value. Paste, mobile SMS autofill, and
 * manual typing all funnel through the same "spread digits starting at
 * this index" path so none of them need special-casing.
 */
export default function OtpInput({
  id,
  value,
  onChange,
  length = 6,
  error,
  disabled,
}: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  function spreadFrom(startIndex: number, chars: string) {
    const next = digits.slice();
    let i = startIndex;
    for (const char of chars) {
      if (i >= length) break;
      next[i] = char;
      i++;
    }
    onChange(next.join("").slice(0, length));
    refs.current[Math.min(i, length - 1)]?.focus();
  }

  function handleChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = digits.slice();
      next[index] = "";
      onChange(next.join("").slice(0, length));
      return;
    }
    spreadFrom(index, clean);
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      const next = digits.slice();
      next[index - 1] = "";
      onChange(next.join("").slice(0, length));
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  }

  function handlePaste(index: number, e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    spreadFrom(index, pasted);
  }

  return (
    <div
      role="group"
      aria-label="Verification code"
      className="flex items-center justify-between gap-2"
    >
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={i === 0 ? id : undefined}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-invalid={!!error}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          className={`h-12 w-11 rounded-lg border bg-white text-center text-lg font-semibold text-charcoal outline-none transition-colors focus:border-steel-blue focus:ring-2 focus:ring-sky-accent/25 disabled:opacity-60 dark:bg-dark-surface dark:text-dark-text dark:focus:border-sky-accent ${
            error
              ? "border-red-400 dark:border-red-400/70"
              : "border-border dark:border-dark-border"
          }`}
        />
      ))}
    </div>
  );
}
