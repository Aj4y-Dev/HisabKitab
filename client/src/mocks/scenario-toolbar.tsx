"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { FlaskConical, RotateCcw, ShieldCheck, Users } from "lucide-react";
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
import {
  FAMILY_VIEW_ROLES,
  FAMILY_VIEW_ROLE_LABELS,
  getFamilyViewRole,
  setFamilyViewRole,
  type FamilyViewRole,
} from "./family-role";
import {
  ADMIN_VIEW_ROLES,
  ADMIN_VIEW_ROLE_LABELS,
  getAdminViewRole,
  setAdminViewRole,
  type AdminViewRole,
} from "./admin-role";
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
  const pathname = usePathname();
  const onFamilyWorkspace = pathname?.startsWith("/dashboard/f/") ?? false;
  const onAdminPanel = pathname?.startsWith("/admin") ?? false;

  const [scenario, setScenarioState] = useState<Scenario>("normal");
  const [familyRole, setFamilyRoleState] = useState<FamilyViewRole>("admin");
  const [adminRole, setAdminRoleState] = useState<AdminViewRole>("SUPER_ADMIN");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Reading localStorage must happen post-mount (SSR has no access
    // to it) — same pattern as ThemeProvider/AuthProvider.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScenarioState(getScenario());
    setFamilyRoleState(getFamilyViewRole());
    setAdminRoleState(getAdminViewRole());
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

  function handleFamilyRoleChange(next: string) {
    setFamilyViewRole(next as FamilyViewRole);
    setFamilyRoleState(next as FamilyViewRole);
    window.location.reload();
  }

  function handleAdminRoleChange(next: string) {
    setAdminViewRole(next as AdminViewRole);
    setAdminRoleState(next as AdminViewRole);
    window.location.reload();
  }

  return (
    <div className="fixed inset-x-2 bottom-2 z-50 flex items-center gap-1.5 overflow-x-auto rounded-full border border-border bg-card px-3 py-2 shadow-lg dark:border-dark-border sm:inset-x-auto sm:right-4 sm:bottom-4 sm:gap-2">
      <FlaskConical size={16} className="shrink-0 text-marigold" />
      <Select value={scenario} onValueChange={handleChange}>
        <SelectTrigger aria-label="Mock scenario" size="sm" className="w-32 shrink-0 border-none bg-transparent sm:w-56">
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
      {onFamilyWorkspace && (
        <>
          <div className="h-5 w-px shrink-0 bg-border dark:bg-dark-border" />
          <Users size={14} className="shrink-0 text-steel-blue dark:text-sky-accent" />
          <Select value={familyRole} onValueChange={handleFamilyRoleChange}>
            <SelectTrigger aria-label="View as family role" size="sm" className="w-28 shrink-0 border-none bg-transparent sm:w-48">
              <SelectValue placeholder="View as" />
            </SelectTrigger>
            <SelectContent align="end">
              {FAMILY_VIEW_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {FAMILY_VIEW_ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}
      {onAdminPanel && (
        <>
          <div className="h-5 w-px shrink-0 bg-border dark:bg-dark-border" />
          <ShieldCheck size={14} className="shrink-0 text-steel-blue dark:text-sky-accent" />
          <Select value={adminRole} onValueChange={handleAdminRoleChange}>
            <SelectTrigger aria-label="View as admin role" size="sm" className="w-28 shrink-0 border-none bg-transparent sm:w-48">
              <SelectValue placeholder="Role" />
            </SelectTrigger>
            <SelectContent align="end">
              {ADMIN_VIEW_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ADMIN_VIEW_ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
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
