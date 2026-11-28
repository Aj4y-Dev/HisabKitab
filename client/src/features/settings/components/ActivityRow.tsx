"use client";

import { useState } from "react";
import { MapPin, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ACTIVITY_ACTION_META,
  ACTIVITY_STATUS_META,
} from "../constants";
import type { ActivityEvent } from "../types";

interface ActivityRowProps {
  event: ActivityEvent;
  highlighted?: boolean;
  reviewing?: boolean;
  onOpenDetails: (event: ActivityEvent) => void;
  onReviewed: (id: string, outcome: "confirmed" | "secure") => void;
}

export default function ActivityRow({
  event,
  highlighted = false,
  reviewing = false,
  onOpenDetails,
  onReviewed,
}: ActivityRowProps) {
  const [pendingOutcome, setPendingOutcome] = useState<
    "confirmed" | "secure" | null
  >(null);
  const action = ACTIVITY_ACTION_META[event.action];
  const status = ACTIVITY_STATUS_META[event.status];
  const ActionIcon = action.icon;
  const StatusIcon = status.icon;
  const needsReview = event.status !== "trusted" && !event.reviewed;

  function handleReview(outcome: "confirmed" | "secure") {
    setPendingOutcome(outcome);
    onReviewed(event.id, outcome);
  }

  return (
    <div
      id={`activity-row-${event.id}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpenDetails(event)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetails(event);
        }
      }}
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 outline-none transition-colors last:border-0 hover:bg-muted/40 focus-visible:bg-muted/40 cursor-pointer ${
        highlighted ? "bg-warning/10 ring-1 ring-warning" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <ActionIcon className="h-4 w-4 text-muted-foreground" strokeWidth={2.25} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-foreground">{action.label}</p>
            <Badge variant={status.badgeVariant} className="gap-1">
              <StatusIcon className="h-3 w-3" aria-hidden="true" />
              {status.label}
            </Badge>
            {event.status !== "trusted" && event.reviewed && (
              <Badge variant="secondary" className="gap-1">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Reviewed
              </Badge>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span>{event.device}</span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              {event.location}
            </span>
            <span>{event.ip}</span>
            <span>{event.time}</span>
          </div>
        </div>
      </div>

      {needsReview && (
        <div
          className="flex shrink-0 gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={reviewing}
            loading={reviewing && pendingOutcome === "confirmed"}
            onClick={() => handleReview("confirmed")}
          >
            Yes, this was me
          </Button>
          <Button
            variant="destructive"
            size="sm"
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={reviewing}
            loading={reviewing && pendingOutcome === "secure"}
            onClick={() => handleReview("secure")}
          >
            No, secure my account
          </Button>
        </div>
      )}
    </div>
  );
}
