"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ACTIVITY_DATE_RANGES } from "../constants";
import type {
  ActivityDateRange,
  ActivityStatusFilter,
} from "../hooks/useActivityFilters";

interface ActivityFiltersProps {
  statusFilter: ActivityStatusFilter;
  onStatusFilterChange: (value: ActivityStatusFilter) => void;
  counts: { all: number; trusted: number; new: number; suspicious: number };
  dateRange: ActivityDateRange;
  onDateRangeChange: (value: ActivityDateRange) => void;
  search: string;
  onSearchChange: (value: string) => void;
}

const STATUS_CHIPS: { value: ActivityStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "trusted", label: "Trusted" },
  { value: "new", label: "New devices" },
  { value: "suspicious", label: "Suspicious" },
];

export default function ActivityFilters({
  statusFilter,
  onStatusFilterChange,
  counts,
  dateRange,
  onDateRangeChange,
  search,
  onSearchChange,
}: ActivityFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-1.5">
        {STATUS_CHIPS.map((chip) => {
          const isActive = statusFilter === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => onStatusFilterChange(chip.value)}
              aria-pressed={isActive}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {chip.label} ({counts[chip.value]})
            </button>
          );
        })}
      </div>

      <Select value={dateRange} onValueChange={onDateRangeChange}>
        <SelectTrigger className="w-40" aria-label="Filter by date range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ACTIVITY_DATE_RANGES.map((r) => (
            <SelectItem key={r.value} value={r.value}>
              {r.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="relative min-w-[200px] flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search by IP or location..."
          aria-label="Search activity by IP or location"
          className="pl-9"
        />
      </div>
    </div>
  );
}
