"use client";

import { Info } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type {
  NotificationChannel,
  NotificationEventKey,
  NotificationMatrix as NotificationMatrixType,
} from "../types";

interface NotificationsMatrixProps {
  matrix: NotificationMatrixType;
  onToggle: (
    event: NotificationEventKey,
    channel: NotificationChannel,
    value: boolean,
  ) => void;
  /** `${event}:${channel}` key currently being saved, if any. */
  savingKey?: string | null;
}

const EVENT_LABELS: Record<NotificationEventKey, string> = {
  newOrder: "New order",
  lowStock: "Low stock",
  paymentReceived: "Payment received",
  newCustomer: "New customer",
  securityAlerts: "Security alerts",
};

const CHANNELS: { key: NotificationChannel; label: string }[] = [
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
  { key: "push", label: "Push" },
];

function SecurityTooltip({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1">{children}</span>
      </TooltipTrigger>
      <TooltipContent>
        Security alerts can&apos;t be turned off to keep your account safe.
      </TooltipContent>
    </Tooltip>
  );
}

export default function NotificationsMatrix({
  matrix,
  onToggle,
  savingKey = null,
}: NotificationsMatrixProps) {
  const events = Object.keys(EVENT_LABELS) as NotificationEventKey[];

  return (
    <div>
      {/* Desktop/tablet: event x channel table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="w-full px-4 py-3 font-medium text-muted-foreground">
                Event
              </th>
              {CHANNELS.map((c) => (
                <th
                  key={c.key}
                  className="px-4 py-3 text-center font-medium text-muted-foreground"
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {events.map((eventKey) => {
              const isSecurityRow = eventKey === "securityAlerts";
              return (
                <tr key={eventKey} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium text-foreground">
                    {EVENT_LABELS[eventKey]}
                  </td>
                  {CHANNELS.map((c) => {
                    const switchEl = (
                      <Switch
                        checked={matrix[eventKey][c.key]}
                        disabled={
                          isSecurityRow || savingKey === `${eventKey}:${c.key}`
                        }
                        onCheckedChange={(v) => onToggle(eventKey, c.key, v)}
                        aria-label={`${EVENT_LABELS[eventKey]} via ${c.label}`}
                      />
                    );
                    return (
                      <td key={c.key} className="px-4 py-3 text-center">
                        {isSecurityRow ? (
                          <SecurityTooltip>{switchEl}</SecurityTooltip>
                        ) : (
                          switchEl
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: one stacked card per event */}
      <div className="divide-y divide-border md:hidden">
        {events.map((eventKey) => {
          const isSecurityRow = eventKey === "securityAlerts";
          return (
            <div key={eventKey} className="p-4">
              <p className="text-sm font-medium text-foreground">
                {EVENT_LABELS[eventKey]}
              </p>
              <div className="mt-3 space-y-3">
                {CHANNELS.map((c) => {
                  const switchEl = (
                    <Switch
                      checked={matrix[eventKey][c.key]}
                      disabled={
                        isSecurityRow || savingKey === `${eventKey}:${c.key}`
                      }
                      onCheckedChange={(v) => onToggle(eventKey, c.key, v)}
                      aria-label={`${EVENT_LABELS[eventKey]} via ${c.label}`}
                    />
                  );
                  return (
                    <div
                      key={c.key}
                      className="flex items-center justify-between"
                    >
                      <span className="text-sm text-muted-foreground">
                        {c.label}
                      </span>
                      {isSecurityRow ? (
                        <SecurityTooltip>{switchEl}</SecurityTooltip>
                      ) : (
                        switchEl
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <p className="flex items-center gap-1.5 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Security alerts are always on to keep your account safe.
      </p>
    </div>
  );
}
