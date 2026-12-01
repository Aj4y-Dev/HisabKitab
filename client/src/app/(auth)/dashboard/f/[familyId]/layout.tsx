"use client";

import { useParams } from "next/navigation";
import { useFamilyControllerFindOne } from "@/api/generated/families/families";
import { useSyncActiveWorkspace } from "@/lib/workspace-context";
import { isNotFoundError } from "@/utils/errors";
import WorkspaceNotFound from "@/components/dashboard/workspace-not-found";

export default function FamilyWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { familyId } = useParams<{ familyId: string }>();
  const { data: family, isError, error } = useFamilyControllerFindOne(familyId);
  const notFound = isError && isNotFoundError(error);

  // Only sync once the family is confirmed to actually exist — see the
  // matching comment in the business layout for why.
  useSyncActiveWorkspace(
    { type: "family", id: familyId, name: family?.name ?? "Family" },
    Boolean(family),
  );

  if (notFound) return <WorkspaceNotFound type="family" />;
  // Don't render children until the family is confirmed to exist — see
  // the matching comment in the business layout for why.
  if (!family) return null;
  return <>{children}</>;
}
