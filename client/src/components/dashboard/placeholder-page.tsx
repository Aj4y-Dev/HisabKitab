import { ConstructionIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * Stand-in for a nav destination whose real feature hasn't been built
 * yet (see the phase plan in client/docs/backend-gaps.md's companion
 * phase breakdown). Every sidebar/user-menu link must resolve to a
 * real page — this is what resolves it until its phase lands: a title
 * that matches the link, a breadcrumb, what it'll contain, and which
 * phase builds it. Never a 404, never a blank screen.
 */
export default function PlaceholderPage({
  workspaceName,
  section,
  description,
  phase,
}: {
  workspaceName: string;
  section: string;
  description: string;
  phase: number;
}) {
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground dark:text-dark-muted">
        <span>{workspaceName}</span>
        <span className="mx-1.5">/</span>
        <span className="text-charcoal dark:text-dark-text">{section}</span>
      </nav>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold text-charcoal dark:text-dark-text">
            {section}
          </h1>
          <Badge variant="warning">Coming in Phase {phase}</Badge>
        </div>
        <p className="max-w-xl text-sm text-muted-foreground dark:text-dark-muted">
          {description}
        </p>
      </div>

      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-pale-blue-grey/40 py-16 text-center dark:border-dark-border dark:bg-dark-surface/40">
        <ConstructionIcon
          className="h-8 w-8 text-muted-foreground dark:text-dark-muted"
          strokeWidth={1.75}
        />
        <p className="text-sm font-medium text-charcoal dark:text-dark-text">
          {`${section} isn't built yet`}
        </p>
        <p className="max-w-xs text-xs text-muted-foreground dark:text-dark-muted">
          This page is scaffolded so navigation never breaks. The real
          feature ships in Phase {phase}.
        </p>
      </div>
    </div>
  );
}
