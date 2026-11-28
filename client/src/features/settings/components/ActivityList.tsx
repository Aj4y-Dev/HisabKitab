"use client";

import { useState } from "react";
import { ShieldAlert, Download, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import ActivityFilters from "./ActivityFilters";
import ActivityRow from "./ActivityRow";
import ActivityDetailsDrawer from "./ActivityDetailsDrawer";
import { useActivityFilters } from "../hooks/useActivityFilters";
import { formatActivityDateHeading, exportActivityToCsv } from "../utils";
import type { ActivityEvent } from "../types";

interface ActivityListProps {
  events: ActivityEvent[];
  onReviewed: (id: string, outcome: "confirmed" | "secure") => void;
  loading?: boolean;
  reviewingId?: string | null;
}

export default function ActivityList({
  events,
  onReviewed,
  loading = false,
  reviewingId = null,
}: ActivityListProps) {
  const [selectedEvent, setSelectedEvent] = useState<ActivityEvent | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const {
    statusFilter,
    setStatusFilter,
    dateRange,
    setDateRange,
    search,
    setSearch,
    counts,
    unreviewedCount,
    filteredCount,
    grouped,
    hasMore,
    loadMore,
  } = useActivityFilters(events);

  function handleReviewNow() {
    const firstUnreviewed = events.find(
      (e) => e.status !== "trusted" && !e.reviewed,
    );
    if (!firstUnreviewed) return;
    const el = document.getElementById(`activity-row-${firstUnreviewed.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(firstUnreviewed.id);
    setTimeout(() => setHighlightedId(null), 2000);
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-5 w-56" />
        <div className="rounded-lg border border-border bg-card p-4 space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3.5 w-72" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {events.length} events in the last 30 days
          {unreviewedCount > 0 && `, ${unreviewedCount} needs review`}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => exportActivityToCsv(events)}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </Button>
      </div>

      {unreviewedCount > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3.5">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4.5 w-4.5 shrink-0 text-destructive" strokeWidth={2.25} aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">
              {unreviewedCount} sign-in{unreviewedCount > 1 ? "s" : ""} need
              {unreviewedCount === 1 ? "s" : ""} review
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleReviewNow}>
            Review now
          </Button>
        </div>
      )}

      <div className="mt-5">
        <ActivityFilters
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          counts={counts}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          search={search}
          onSearchChange={setSearch}
        />
      </div>

      <div className="mt-4 rounded-lg border border-border bg-card">
        {filteredCount === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No activity in this period"
            description="Try a different filter or date range."
          />
        ) : (
          <div>
            {grouped.map(([date, dateEvents]) => (
              <div key={date}>
                <p className="border-b border-border bg-muted/40 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {formatActivityDateHeading(date)}
                </p>
                {dateEvents.map((event) => (
                  <ActivityRow
                    key={event.id}
                    event={event}
                    highlighted={highlightedId === event.id}
                    reviewing={reviewingId === event.id}
                    onOpenDetails={setSelectedEvent}
                    onReviewed={onReviewed}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {hasMore && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={loadMore}>
            Load more
          </Button>
        </div>
      )}

      <ActivityDetailsDrawer
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
