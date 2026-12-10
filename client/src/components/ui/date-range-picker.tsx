"use client";

import { useState } from "react";
import {
  format,
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subDays,
} from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import Calendar, { type DateRange } from "@/components/ui/calendar";
import { nepaliFiscalYearRange } from "@/utils/nepali-date";
import { cn } from "cn";

export interface DateRangePreset {
  label: string;
  getRange: () => DateRange;
}

/** Individual preset builders, reusable by callers assembling their own list (e.g. the dashboard header's Today/Yesterday/This week/This month/This fiscal year). */
export const DATE_RANGE_PRESET_BUILDERS = {
  today: (): DateRangePreset => ({
    label: "Today",
    getRange: () => ({ from: startOfDay(new Date()), to: endOfDay(new Date()) }),
  }),
  yesterday: (): DateRangePreset => ({
    label: "Yesterday",
    getRange: () => ({
      from: startOfDay(subDays(new Date(), 1)),
      to: endOfDay(subDays(new Date(), 1)),
    }),
  }),
  thisWeek: (): DateRangePreset => ({
    label: "This week",
    getRange: () => ({ from: startOfWeek(new Date()), to: endOfWeek(new Date()) }),
  }),
  thisMonth: (): DateRangePreset => ({
    label: "This month",
    getRange: () => ({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) }),
  }),
  last30Days: (): DateRangePreset => ({
    label: "Last 30 days",
    getRange: () => ({ from: subDays(new Date(), 29), to: new Date() }),
  }),
  thisFiscalYear: (): DateRangePreset => ({
    label: "This fiscal year",
    getRange: () => nepaliFiscalYearRange(new Date()),
  }),
};

const DEFAULT_PRESETS: DateRangePreset[] = [
  DATE_RANGE_PRESET_BUILDERS.today(),
  DATE_RANGE_PRESET_BUILDERS.thisWeek(),
  DATE_RANGE_PRESET_BUILDERS.thisMonth(),
  DATE_RANGE_PRESET_BUILDERS.last30Days(),
  DATE_RANGE_PRESET_BUILDERS.thisFiscalYear(),
];

export interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  disabled?: boolean;
  className?: string;
  /** Override the default preset list (Today/This week/This month/Last 30 days/This fiscal year). */
  presets?: DateRangePreset[];
}

export default function DateRangePicker({
  value,
  onChange,
  disabled,
  className,
  presets = DEFAULT_PRESETS,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.from ?? new Date());
  const [pendingFrom, setPendingFrom] = useState<Date | null>(null);

  function handleSelectDate(day: Date) {
    if (!pendingFrom) {
      setPendingFrom(day);
      onChange({ from: day, to: null });
      return;
    }
    const [from, to] = day < pendingFrom ? [day, pendingFrom] : [pendingFrom, day];
    onChange({ from, to });
    setPendingFrom(null);
    setOpen(false);
  }

  const label =
    value.from && value.to
      ? `${format(value.from, "d MMM")} – ${format(value.to, "d MMM yyyy")}`
      : value.from
        ? format(value.from, "d MMM yyyy")
        : "Pick a date range";

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setPendingFrom(null);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "flex items-center gap-2 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
            !value.from && "text-muted-foreground",
            className,
          )}
        >
          <CalendarIcon size={14} className="shrink-0" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <div className="flex">
          <div className="flex flex-col gap-0.5 border-r border-border p-2">
            {presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  const range = preset.getRange();
                  onChange(range);
                  setMonth(range.from ?? new Date());
                  setPendingFrom(null);
                  setOpen(false);
                }}
                className="rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="p-3">
            <Calendar
              month={month}
              onMonthChange={setMonth}
              range={value}
              onSelectDate={handleSelectDate}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
