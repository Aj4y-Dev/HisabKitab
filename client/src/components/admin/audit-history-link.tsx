"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";

/** Quick link from Account/Workspace/Subscription/Payment detail pages into the filtered Audit Log — hidden entirely for a role without audit:read rather than shown and failing. */
export default function AuditHistoryLink({ targetType, targetId }: { targetType: string; targetId: string }) {
  const { can } = useAdminPermissions();
  if (!can("audit", "read")) return null;

  return (
    <Button size="sm" variant="outline" asChild>
      <Link href={`/admin/audit?targetType=${targetType}&targetId=${targetId}`}>
        <History size={14} />
        View audit history
      </Link>
    </Button>
  );
}
