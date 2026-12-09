"use client";

import {
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isWithinInterval,
  format,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

export interface DateRange {
  from: Date | null;
  to: Date | null;
}

export interface CalendarProps {
  month: Date;
  onMonthChange: (date: Date) => void;
  selected?: Date | null;
  range?: DateRange;
  onSelectDate: (date: Date) => void;
}

/** Single-month grid — the shared primitive behind DatePicker and DateRangePicker. */
export default function Calendar({
  month,
  onMonthChange,
  selected,
  range,
  onSelectDate,
}: CalendarProps) {
  const start = startOfWeek(startOfMonth(month));
  const end = endOfWeek(endOfMonth(month));
  const days = eachDayOfInterval({ start, end });

  return (
    <div className="w-64">
      <div className="flex items-center justify-between pb-2">
        <button
          type="button"
          onClick={() => onMonthChange(subMonths(month, 1))}
          aria-label="Previous month"
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-medium text-foreground">
          {format(month, "MMMM yyyy")}
        </span>
        <button
          type="button"
          onClick={() => onMonthChange(addMonths(month, 1))}
          aria-label="Next month"
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
        {WEEKDAY_LABELS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const inMonth = isSameMonth(day, month);
          const isSelected = selected ? isSameDay(day, selected) : false;
          const inRange =
            range?.from && range?.to
              ? isWithinInterval(day, { start: range.from, end: range.to })
              : false;
          const isRangeEdge =
            !!range &&
            ((range.from && isSameDay(day, range.from)) ||
              (range.to && isSameDay(day, range.to)));

          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onSelectDate(day)}
              className={cn(
                "h-7 w-7 rounded-md text-xs tabular-nums transition-colors",
                !inMonth && "text-muted-foreground/40",
                inMonth &&
                  !isSelected &&
                  !isRangeEdge &&
                  !inRange &&
                  "text-foreground hover:bg-muted",
                (isSelected || isRangeEdge) &&
                  "bg-primary text-primary-foreground",
                inRange && !isRangeEdge && "bg-primary/15 text-foreground",
              )}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}
