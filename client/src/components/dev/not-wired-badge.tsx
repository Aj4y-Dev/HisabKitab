"use client";

import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

/**
 * Marks a feature that's built against a mocked/target-contract endpoint
 * the backend doesn't serve yet (see docs/backend-gaps.md). Renders nothing
 * in production builds or when mocking is off, so it can never leak to a
 * real deployment.
 */
export function NotWiredBadge({ gap }: { gap: string }) {
  if (process.env.NODE_ENV === "production" || !MOCKING_ENABLED) return null;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="warning" className="cursor-help">
          <FlaskConical size={12} />
          Not wired yet
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <p className="max-w-60 text-xs">
          Backed by a mock — the backend doesn&apos;t serve this yet.
          <br />
          Gap: {gap} (see docs/backend-gaps.md)
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
