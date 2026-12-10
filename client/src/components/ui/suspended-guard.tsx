"use client";

import { cloneElement, isValidElement, type KeyboardEvent, type MouseEvent, type ReactElement } from "react";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { useSuspended } from "@/components/ui/global-error-effects";

export interface SuspendedGuardProps {
  children: ReactElement;
  message?: string;
}

function block(e: MouseEvent | KeyboardEvent) {
  e.preventDefault();
  e.stopPropagation();
}

/**
 * Wraps a single action element (a button, or a Link styled as one) and
 * disables it with an explanatory tooltip whenever the workspace/account is
 * suspended — reactive to GlobalErrorEffects' `suspended` flag, not a prop
 * any individual page has to pass down.
 *
 * Disables via a capturing click/keydown handler on the wrapper (plus
 * `pointer-events-none` for the visual/mouse case), not a cloned `disabled`
 * prop — `disabled` is a no-op on an anchor/Link, which left "New sale"-style
 * CTA links fully clickable while suspended. `pointer-events-none` alone
 * isn't enough either: it blocks mouse clicks but not an Enter/Space press on
 * a focused button or link, which still fires the default action — so the
 * child is also cloned with `tabIndex={-1}` to pull it out of the tab order,
 * leaving the wrapper's own `tabIndex={0}` as the single focusable (and
 * tooltip-bearing) stop for this control.
 */
export default function SuspendedGuard({ children, message }: SuspendedGuardProps) {
  const { suspended, message: busMessage } = useSuspended();

  if (!suspended || !isValidElement(children)) return children;

  const inertChild = cloneElement(children as ReactElement<{ tabIndex?: number }>, { tabIndex: -1 });

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          aria-disabled="true"
          className="inline-block cursor-not-allowed opacity-50 [&>*]:pointer-events-none"
          onClickCapture={block}
          onKeyDownCapture={(e) => {
            if (e.key === "Enter" || e.key === " ") block(e);
          }}
        >
          {inertChild}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {message ?? busMessage ?? "This workspace is suspended."}
      </TooltipContent>
    </Tooltip>
  );
}
