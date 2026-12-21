"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChartWrapperProps } from "./chart-wrapper-impl";

export type { ChartSeriesDef, ChartWrapperProps } from "./chart-wrapper-impl";

// recharts pulls in its own internal Redux store (@reduxjs/toolkit, redux,
// react-redux, immer, reselect) plus victory-vendor/d3-shape — ~1.7MB
// stat / ~490KB parsed, the single heaviest dependency in the app. Every
// consumer imported this wrapper eagerly, so that cost loaded synchronously
// on 7 routes (dashboard overview, reports, expenses) even though the chart
// renders below the KPI cards and its data arrives async anyway. Loading
// the real implementation on demand defers it to its own chunk, fetched
// after the page's own JS, instead of blocking each route's First Load JS.
const ChartWrapperImpl = dynamic(() => import("./chart-wrapper-impl"), {
  ssr: false,
});

export default function ChartWrapper({ height = 280, ...props }: ChartWrapperProps) {
  return (
    // Suspense (not dynamic()'s own `loading` option, which can't see
    // props) so the fallback matches the caller's own height — no layout
    // shift once the chunk resolves and the real chart swaps in.
    <Suspense fallback={<Skeleton className="w-full" style={{ height }} />}>
      <ChartWrapperImpl height={height} {...props} />
    </Suspense>
  );
}
