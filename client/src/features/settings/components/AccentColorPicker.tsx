"use client";

import { Check } from "lucide-react";
import { ACCENT_COLORS } from "../constants";

interface AccentColorPickerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export default function AccentColorPicker({
  value,
  onChange,
  disabled = false,
}: AccentColorPickerProps) {
  return (
    <div role="radiogroup" aria-label="Accent color" className="flex gap-2.5">
      {ACCENT_COLORS.map((color) => {
        const isActive = value === color.value;
        return (
          <button
            key={color.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={color.label}
            disabled={disabled}
            onClick={() => onChange(color.value)}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              backgroundColor: color.hex,
              boxShadow: isActive
                ? `0 0 0 2px var(--background), 0 0 0 4px ${color.hex}`
                : undefined,
            }}
          >
            {isActive && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
