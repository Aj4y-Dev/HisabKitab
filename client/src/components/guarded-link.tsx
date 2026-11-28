"use client";

import Link, { type LinkProps } from "next/link";
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";
import { useGuardedNav } from "@/lib/guarded-navigation";

type GuardedLinkProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> & {
    children: ReactNode;
  };

/**
 * A next/link that, only when a form registered via useUnsavedChanges is
 * dirty, intercepts a plain left-click and prompts Leave/Stay instead of
 * navigating immediately. Modifier-clicks (new tab, etc.) and clicks while
 * the page is clean pass straight through to Link's normal behavior.
 */
export default function GuardedLink({
  href,
  onClick,
  ...props
}: GuardedLinkProps) {
  const { isDirty, requestNavigation } = useGuardedNav();

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    if (!isDirty) return;
    e.preventDefault();
    requestNavigation(href.toString());
  }

  return <Link href={href} onClick={handleClick} {...props} />;
}
