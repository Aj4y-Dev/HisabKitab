"use client";

import { useRouter } from "next/navigation";
import { ChevronsUpDown, Plus, Store, Users } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useBusinessControllerFindAll } from "@/api/generated/businesses/businesses";
import { useFamilyControllerFindAll } from "@/api/generated/families/families";
import { useWorkspace } from "@/lib/workspace-context";

export default function WorkspaceSwitcher() {
  const router = useRouter();
  const { activeWorkspace, setActiveWorkspace } = useWorkspace();
  const { data: businesses } = useBusinessControllerFindAll();
  const { data: families } = useFamilyControllerFindAll();

  const hasAnyWorkspace = (businesses?.length ?? 0) + (families?.length ?? 0) > 0;
  if (!hasAnyWorkspace && !activeWorkspace) return null;

  const ActiveIcon = activeWorkspace?.type === "family" ? Users : Store;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="flex items-center gap-2 rounded-lg border border-border bg-transparent px-3 py-2 text-sm font-medium text-charcoal transition-colors hover:bg-pale-blue-grey dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2 max-w-48"
          aria-label="Switch workspace"
        >
          <ActiveIcon size={16} className="shrink-0 text-steel-blue dark:text-sky-accent" />
          <span className="truncate">
            {activeWorkspace?.name ?? "Select workspace"}
          </span>
          <ChevronsUpDown size={14} className="shrink-0 text-muted-foreground dark:text-dark-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {!!businesses?.length && (
          <>
            <DropdownMenuLabel>Businesses</DropdownMenuLabel>
            {businesses.map((b) => (
              <DropdownMenuItem
                key={b.id}
                onClick={() => {
                  setActiveWorkspace({ type: "business", id: b.id, name: b.name });
                  router.push(`/dashboard/b/${b.id}`);
                }}
              >
                <Store size={16} className="text-steel-blue dark:text-sky-accent" />
                <span className="truncate">{b.name}</span>
              </DropdownMenuItem>
            ))}
          </>
        )}
        {!!families?.length && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Families</DropdownMenuLabel>
            {families.map((f) => (
              <DropdownMenuItem
                key={f.id}
                onClick={() => {
                  setActiveWorkspace({ type: "family", id: f.id, name: f.name });
                  router.push(`/dashboard/f/${f.id}`);
                }}
              >
                <Users size={16} className="text-steel-blue dark:text-sky-accent" />
                <span className="truncate">{f.name}</span>
              </DropdownMenuItem>
            ))}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/onboarding/create-workspace")}>
          <Plus size={16} />
          Create new workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
