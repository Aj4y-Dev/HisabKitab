"use client";

import { useEffect, useState } from "react";
import { FlaskConical, RotateCcw } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  SCENARIOS,
  SCENARIO_LABELS,
  getScenario,
  setScenario,
  type Scenario,
} from "./scenario";
import { resetMockData } from "./mock-db";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

/**
 * Dev-only floating control for switching the active mock scenario
 * (see ./scenario.ts). Reloads the page on change — every query
 * re-fetches against the new scenario cleanly rather than needing
 * bespoke cache-invalidation wiring for every page. Never rendered in
 * a production build, and never rendered at all unless mocking is on.
 */
export default function ScenarioToolbar() {
  const [scenario, setScenarioState] = useState<Scenario>("normal");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Reading localStorage must happen post-mount (SSR has no access
    // to it) — same pattern as ThemeProvider/AuthProvider.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScenarioState(getScenario());
    setMounted(true);
  }, []);

  if (!MOCKING_ENABLED || process.env.NODE_ENV === "production" || !mounted) {
    return null;
  }

  function handleChange(next: string) {
    setScenario(next as Scenario);
    setScenarioState(next as Scenario);
    window.location.reload();
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 shadow-lg dark:border-dark-border">
      <FlaskConical size={16} className="shrink-0 text-marigold" />
      <Select value={scenario} onValueChange={handleChange}>
        <SelectTrigger size="sm" className="w-56 border-none bg-transparent">
          <SelectValue placeholder="Scenario" />
        </SelectTrigger>
        <SelectContent align="end">
          {SCENARIOS.map((s) => (
            <SelectItem key={s} value={s}>
              {SCENARIO_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reset mock data"
            onClick={() => {
              if (window.confirm("Reset all mock data (products, customers, invoices, etc.) back to the seed? This can't be undone.")) {
                resetMockData();
              }
            }}
          >
            <RotateCcw size={14} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Reset mock data to seed</TooltipContent>
      </Tooltip>
    </div>
  );
}
