"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Store, Users, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useBusinessControllerCreate } from "@/api/generated/businesses/businesses";
import { useFamilyControllerCreate } from "@/api/generated/families/families";
import { useAuth } from "@/lib/auth-context";
import { useWorkspace } from "@/lib/workspace-context";

type WorkspaceType = "business" | "family";
type TenantType = WorkspaceType | "both";

const OPTIONS = [
  {
    type: "business" as const,
    icon: Store,
    label: "Business",
    desc: "Shop management",
    fieldLabel: "Business name",
    placeholder: "Shrestha Kirana Pasal",
    fallbackName: "My Business",
    path: "b",
  },
  {
    type: "family" as const,
    icon: Users,
    label: "Family",
    desc: "Household finance",
    fieldLabel: "Family name",
    placeholder: "Shrestha Family",
    fallbackName: "My Family",
    path: "f",
  },
];

/**
 * Shown when the account owns zero workspaces. Asks only for what was chosen
 * at registration; shows the picker if no choice is available.
 */
export default function CreateWorkspacePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setActiveWorkspace } = useWorkspace();
  const { user } = useAuth();
  const intended = (
    user as { intendedTenantType?: TenantType } | null | undefined
  )?.intendedTenantType;

  const [choice, setChoice] = useState<WorkspaceType | null>(null);
  const [names, setNames] = useState({ business: "", family: "" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Remembers what was created, so a retry doesn't create duplicates
  const created = useRef<
    Partial<Record<WorkspaceType, { id: string; name: string }>>
  >({});

  const createBusiness = useBusinessControllerCreate();
  const createFamily = useFamilyControllerCreate();

  const needed: WorkspaceType[] =
    intended === "both"
      ? ["business", "family"]
      : intended
        ? [intended]
        : choice
          ? [choice]
          : [];
  const fields = OPTIONS.filter((option) => needed.includes(option.type));

  async function handleCreate(e: { preventDefault: () => void }) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      for (const field of fields) {
        if (created.current[field.type]) continue;
        const name = names[field.type].trim() || field.fallbackName;
        const create =
          field.type === "business" ? createBusiness : createFamily;
        created.current[field.type] = await create.mutateAsync({
          data: { name },
        });
      }

      const first = fields[0];
      const { id, name } = created.current[first.type]!;
      await queryClient.invalidateQueries();
      setActiveWorkspace({ type: first.type, id, name });
      router.push(`/dashboard/${first.path}/${id}`);
    } catch {
      setError("Couldn't create your workspace. Try again.");
      setSubmitting(false);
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
          {intended === "both"
            ? "Let's set up your workspaces"
            : "Let's set up your first workspace"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground dark:text-dark-muted">
          A Business tracks shop inventory, sales, and credit. A Family tracks
          household income, budgets, and savings.
        </p>
      </div>

      {!intended && (
        <div className="grid w-full max-w-xl gap-4 sm:grid-cols-2">
          {OPTIONS.map((option) => (
            <button
              key={option.type}
              type="button"
              aria-pressed={choice === option.type}
              disabled={submitting}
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
              <span className="text-xs text-muted-foreground dark:text-dark-muted">
                {option.desc}
              </span>
            </button>
          ))}
        </div>
      )}

      {fields.length > 0 && (
        <Card className="w-full max-w-xl">
          <CardContent className="pt-6">
            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              {fields.map((field) => (
                <div key={field.type}>
                  <label
                    htmlFor={`${field.type}-name`}
                    className="mb-1.5 block text-sm font-medium text-charcoal dark:text-dark-text"
                  >
                    {field.fieldLabel}
                  </label>
                  <Input
                    id={`${field.type}-name`}
                    value={names[field.type]}
                    onChange={(e) =>
                      setNames((current) => ({
                        ...current,
                        [field.type]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                  />
                </div>
              ))}

              {error && (
                <p
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={submitting}
                className="self-start"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : fields.length > 1 ? (
                  "Create workspaces"
                ) : (
                  "Create workspace"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
