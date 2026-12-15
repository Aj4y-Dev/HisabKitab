"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const KATHMANDU_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kathmandu",
  dateStyle: "medium",
  timeStyle: "short",
});

const UTC_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  dateStyle: "medium",
  timeStyle: "medium",
});

/**
 * Every admin-panel timestamp renders in Asia/Kathmandu (native
 * `Intl.DateTimeFormat` already handles the +5:45 offset correctly — no
 * date-fns-tz dependency needed) with the exact UTC instant on hover,
 * per the task's own requirement.
 */
export default function Timestamp({ iso, className }: { iso: string | null; className?: string }) {
  if (!iso) return <span className={className}>—</span>;
  const date = new Date(iso);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={className} tabIndex={0}>
          {KATHMANDU_FORMAT.format(date)}
        </span>
      </TooltipTrigger>
      <TooltipContent>{UTC_FORMAT.format(date)} UTC</TooltipContent>
    </Tooltip>
  );
}
