"use client";

import { useMemo, useState } from "react";
import type { ActivityEvent, ActivityStatus } from "../types";
import { isWithinDateRange } from "../utils";

export type ActivityStatusFilter = "all" | ActivityStatus;
export type ActivityDateRange = "7d" | "30d" | "90d" | "all";

const PAGE_SIZE = 5;

export function useActivityFilters(events: ActivityEvent[]) {
  const [statusFilter, setStatusFilter] = useState<ActivityStatusFilter>("all");
  const [dateRange, setDateRange] = useState<ActivityDateRange>("30d");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const counts = useMemo(() => {
    return {
      all: events.length,
      trusted: events.filter((e) => e.status === "trusted").length,
      new: events.filter((e) => e.status === "new").length,
      suspicious: events.filter((e) => e.status === "suspicious").length,
    };
  }, [events]);

  const unreviewedCount = useMemo(
    () => events.filter((e) => e.status !== "trusted" && !e.reviewed).length,
    [events],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return events.filter((e) => {
      const matchesStatus = statusFilter === "all" || e.status === statusFilter;
      const matchesRange = isWithinDateRange(e.date, dateRange);
      const matchesSearch =
        !query ||
        e.ip.toLowerCase().includes(query) ||
        e.location.toLowerCase().includes(query);
      return matchesStatus && matchesRange && matchesSearch;
    });
  }, [events, statusFilter, dateRange, search]);

  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const grouped = useMemo(() => {
    const map = new Map<string, ActivityEvent[]>();
    for (const event of visible) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return Array.from(map.entries()).sort(
      ([a], [b]) => new Date(b).getTime() - new Date(a).getTime(),
    );
  }, [visible]);

  return {
    statusFilter,
    setStatusFilter,
    dateRange,
    setDateRange,
    search,
    setSearch,
    counts,
    unreviewedCount,
    filteredCount: filtered.length,
    grouped,
    hasMore,
    loadMore: () => setVisibleCount((c) => c + PAGE_SIZE),
  };
}
