"use client";

import { useParams } from "next/navigation";
import { useBusinessControllerFindOne } from "@/api/generated/businesses/businesses";
import { useSyncActiveWorkspace } from "@/lib/workspace-context";
import { isNotFoundError } from "@/utils/errors";
import WorkspaceNotFound from "@/components/dashboard/workspace-not-found";

export default function BusinessWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { businessId } = useParams<{ businessId: string }>();
  const { data: business, isError, error } = useBusinessControllerFindOne(businessId);
  const notFound = isError && isNotFoundError(error);

  // Only sync once the business is confirmed to actually exist — never
  // optimistically, with a placeholder name, before that's known (the
  // sidebar would otherwise light up a real nav for a dead workspace).
  useSyncActiveWorkspace(
    { type: "business", id: businessId, name: business?.name ?? "Business" },
    Boolean(business),
  );

  if (notFound) return <WorkspaceNotFound type="business" />;
  // Don't render children (and let them fire their own queries) until
  // the business itself is confirmed to exist — otherwise a page like
  // Overview, which doesn't validate businessId itself, happily renders
  // against an invalid id during the brief window before this query's
  // retry settles into isError.
  if (!business) return null;
  return <>{children}</>;
}
