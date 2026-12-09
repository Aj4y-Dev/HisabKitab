"use client";

import { useState, forwardRef } from "react";
import type { InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon: LucideIcon;
  error?: string;
  isPassword?: boolean;
}

const FormField = forwardRef<HTMLInputElement, FormFieldProps>(
  ({ label, icon: Icon, error, isPassword, type, id, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const inputType = isPassword
      ? visible
        ? "text"
        : "password"
      : (type ?? "text");

    return (
      <div>
        <label
          htmlFor={id}
          className="mb-1.5 block text-sm font-medium text-charcoal dark:text-dark-text"
        >
          {label}
        </label>
        <div className="relative">
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-muted-text dark:text-dark-muted"
            strokeWidth={2}
          />
          <input
            ref={ref}
            id={id}
            type={inputType}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            className={`[&::-ms-reveal]:hidden [&::-ms-clear]:hidden w-full rounded-lg border bg-white py-2.5 pl-10 dark:bg-dark-surface ${
              isPassword ? "pr-10" : "pr-3.5"
            } text-sm text-charcoal outline-none transition-colors placeholder:text-muted-text focus:border-steel-blue focus:ring-2 focus:ring-sky-accent/25 dark:text-dark-text dark:placeholder:text-dark-muted dark:focus:border-sky-accent dark:focus:ring-sky-accent/20 ${
              error
                ? "border-red-400 dark:border-red-400/70"
                : "border-border dark:border-dark-border"
            }`}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-muted-text transition-colors hover:text-charcoal dark:text-dark-muted dark:hover:text-dark-text"
              aria-label={visible ? "Hide password" : "Show password"}
            >
              {visible ? (
                <Eye className="h-4.5 w-4.5" strokeWidth={2} />
              ) : (
                <EyeOff className="h-4.5 w-4.5" strokeWidth={2} />
              )}
            </button>
          )}
        </div>
        {error && (
          <p
            id={`${id}-error`}
            role="alert"
            className="mt-1.5 text-xs font-medium text-red-500 dark:text-red-400"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);

FormField.displayName = "FormField";
export default FormField;
