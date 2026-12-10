"use client";

import { Search } from "lucide-react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

/**
 * Shared search input with icon used across most dashboard pages.
 */
export default function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
}: SearchInputProps) {
  return (
    <div className="flex items-center gap-2 bg-white dark:bg-dark-surface border border-border dark:border-dark-border rounded-lg px-3 py-2.5 w-full sm:w-72 focus-within:border-steel-blue dark:focus-within:border-sky-accent transition-colors">
      <Search
        size={16}
        className="text-steel-blue dark:text-sky-accent shrink-0"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="bg-transparent w-full text-sm text-charcoal dark:text-dark-text placeholder:text-muted-foreground dark:placeholder:text-dark-muted outline-none"
      />
    </div>
  );
}
