import Link from "next/link";
import { CompassIcon } from "lucide-react";

/**
 * Rendered by the b/[businessId] and f/[familyId] layouts when the id
 * in the URL doesn't match any workspace the account has access to —
 * a mistyped link, a deleted workspace, or someone else's id. Never a
 * crash: the mock (and, later, the real API) returns a 404 for an
 * unknown id, and this is what that 404 turns into on screen.
 */
export default function WorkspaceNotFound({
  type,
}: {
  type: "business" | "family";
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
        <CompassIcon className="h-6 w-6 text-steel-blue dark:text-sky-accent" strokeWidth={1.75} />
      </div>
      <h1 className="text-lg font-semibold text-charcoal dark:text-dark-text">
        Workspace not found
      </h1>
      <p className="max-w-sm text-sm text-muted-foreground dark:text-dark-muted">
        {`This ${type} doesn't exist, or you don't have access to it. It may have been removed, or the link may be incorrect.`}
      </p>
      <Link
        href="/dashboard"
        className="mt-2 text-sm font-medium text-steel-blue underline dark:text-sky-accent"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
