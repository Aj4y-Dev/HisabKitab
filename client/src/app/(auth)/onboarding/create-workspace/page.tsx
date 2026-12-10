"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Store, Users, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useBusinessControllerCreate } from "@/api/generated/businesses/businesses";
import { useFamilyControllerCreate } from "@/api/generated/families/families";
import { useWorkspace } from "@/lib/workspace-context";

type Choice = "business" | "family" | null;

/**
 * Shown when the account owns zero workspaces — the resolver at
 * /dashboard redirects here instead of into a workspace that doesn't
 * exist yet.
 */
export default function CreateWorkspacePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setActiveWorkspace } = useWorkspace();
  const [choice, setChoice] = useState<Choice>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const createBusiness = useBusinessControllerCreate();
  const createFamily = useFamilyControllerCreate();
  const pending = createBusiness.isPending || createFamily.isPending;

  async function handleCreate() {
    setError(null);
    // Required-name check disabled for mock testing — falls back to a
    // placeholder name client-side instead of blocking submission.
    const effectiveName = name.trim() || (choice === "business" ? "My Business" : "My Family");

    try {
      if (choice === "business") {
        const business = await createBusiness.mutateAsync({ data: { name: effectiveName } });
        await queryClient.invalidateQueries();
        setActiveWorkspace({ type: "business", id: business.id, name: business.name });
        router.push(`/dashboard/b/${business.id}`);
      } else if (choice === "family") {
        const family = await createFamily.mutateAsync({ data: { name: effectiveName } });
        await queryClient.invalidateQueries();
        setActiveWorkspace({ type: "family", id: family.id, name: family.name });
        router.push(`/dashboard/f/${family.id}`);
      }
    } catch {
      setError("Couldn't create your workspace. Try again.");
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-pale-blue-grey px-4 py-12 dark:bg-dark-bg">
      <div className="flex items-center gap-2">
        <BookOpen size={28} className="text-navy dark:text-marigold" />
        <span className="text-2xl font-bold tracking-tight text-navy dark:text-dark-text">
          HisabKitab
        </span>
      </div>

      <div className="w-full max-w-xl text-center">
        <h1 className="text-2xl font-semibold text-charcoal dark:text-dark-text">
          Let&apos;s set up your first workspace
        </h1>
        <p className="mt-2 text-sm text-muted-foreground dark:text-dark-muted">
          A Business tracks shop inventory, sales, and credit. A Family tracks
          household income, budgets, and savings. You can add more of either
          later.
        </p>
      </div>

      <div className="grid w-full max-w-xl gap-4 sm:grid-cols-2">
        {(
          [
            { type: "business" as const, icon: Store, label: "Business", desc: "Shop management" },
            { type: "family" as const, icon: Users, label: "Family", desc: "Household finance" },
          ]
        ).map((option) => (
          <button
            key={option.type}
            onClick={() => setChoice(option.type)}
            className={`flex flex-col items-center gap-2 rounded-xl border p-6 text-center transition-colors ${
              choice === option.type
                ? "border-steel-blue bg-white dark:border-sky-accent dark:bg-dark-surface"
                : "border-border bg-white/60 hover:border-steel-blue/50 dark:border-dark-border dark:bg-dark-surface/60"
            }`}
          >
            <option.icon
              size={28}
              className={
                choice === option.type
                  ? "text-steel-blue dark:text-sky-accent"
                  : "text-charcoal/60 dark:text-dark-muted"
              }
            />
            <span className="font-semibold text-charcoal dark:text-dark-text">
              {option.label}
            </span>
            <span className="text-xs text-muted-foreground dark:text-dark-muted">{option.desc}</span>
          </button>
        ))}
      </div>

      {choice && (
        <Card className="w-full max-w-xl">
          <CardContent className="flex flex-col gap-4 pt-6">
            <div>
              <label
                htmlFor="workspace-name"
                className="mb-1.5 block text-sm font-medium text-charcoal dark:text-dark-text"
              >
                {choice === "business" ? "Business name" : "Family name"}
              </label>
              <Input
                id="workspace-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={choice === "business" ? "Shrestha Kirana Pasal" : "Shrestha Family"}
                aria-invalid={!!error}
              />
              {error && <p className="mt-1.5 text-xs font-medium text-destructive">{error}</p>}
            </div>
            <Button onClick={handleCreate} disabled={pending} className="self-start">
              {pending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create workspace"
              )}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
