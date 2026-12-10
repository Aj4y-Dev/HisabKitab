"use client";

import { useParams } from "next/navigation";
import { useBusinessControllerFindOne } from "@/api/generated/businesses/businesses";
import { useSyncActiveWorkspace } from "@/lib/workspace-context";
import { isNotFoundError } from "@/utils/errors";
import WorkspaceNotFound from "@/components/dashboard/workspace-not-found";
import ErrorState from "@/components/ui/error-state";

export default function BusinessWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { businessId } = useParams<{ businessId: string }>();
  const { data: business, isError, error, refetch } = useBusinessControllerFindOne(businessId);
  const notFound = isError && isNotFoundError(error);

  // Only sync once the business is confirmed to actually exist — never
  // optimistically, with a placeholder name, before that's known (the
  // sidebar would otherwise light up a real nav for a dead workspace).
  useSyncActiveWorkspace(
    { type: "business", id: businessId, name: business?.name ?? "Business" },
    Boolean(business),
  );

  if (notFound) return <WorkspaceNotFound type="business" />;
  // A non-404 failure (500, rate-limited, etc.) is a transient problem,
  // not a dead workspace — show a retry rather than silently rendering
  // nothing forever (the bug this comment replaces: `if (!business)
  // return null` doesn't distinguish "still loading" from "errored and
  // never will load", so a non-404 error left the whole page blank with
  // no way to recover short of a hard reload).
  if (isError) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6">
        <ErrorState title="Couldn't load this business" description="Something went wrong. Try again." onRetry={() => refetch()} />
      </div>
    );
  }
  // Don't render children (and let them fire their own queries) until
  // the business itself is confirmed to exist — otherwise a page like
  // Overview, which doesn't validate businessId itself, happily renders
  // against an invalid id during the brief window before this query's
  // retry settles into isError.
  if (!business) return null;
  return <>{children}</>;
}
