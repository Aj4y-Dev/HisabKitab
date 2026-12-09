"use client";

import { cloneElement, isValidElement, type ReactElement } from "react";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { useSuspended } from "@/components/ui/global-error-effects";

export interface SuspendedGuardProps {
  children: ReactElement<{ disabled?: boolean }>;
  message?: string;
}

/**
 * Wraps a single action element (a button, usually) and disables it with
 * an explanatory tooltip whenever the workspace/account is suspended —
 * reactive to GlobalErrorEffects' `suspended` flag, not a prop any
 * individual page has to pass down.
 */
export default function SuspendedGuard({ children, message }: SuspendedGuardProps) {
  const { suspended, message: busMessage } = useSuspended();

  if (!suspended || !isValidElement(children)) return children;

  const disabledChild = cloneElement(children, { disabled: true });

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-block">
          {disabledChild}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {message ?? busMessage ?? "This workspace is suspended."}
      </TooltipContent>
    </Tooltip>
  );
}
