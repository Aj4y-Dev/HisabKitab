"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const GLOBAL_SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Open search" },
  { keys: ["?"], label: "Show this shortcuts dialog" },
  { keys: ["Esc"], label: "Close a dialog or drawer" },
];

function isTypingInField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

const listeners = new Set<() => void>();
/** Lets the user menu's "Keyboard shortcuts" item open the same dialog the "?" key does. */
export function openKeyboardShortcuts(): void {
  listeners.forEach((listen) => listen());
}

/**
 * Mounted once (Topbar) alongside GlobalSearch's own ⌘K listener.
 * "?" is the conventional help-shortcut trigger across most apps (Gmail,
 * Linear, Slack) — guarded against firing while typing (a "?" in a search
 * box or form field shouldn't pop this open).
 */
export default function KeyboardShortcutsDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "?" && !e.metaKey && !e.ctrlKey && !isTypingInField(e.target)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    const open = () => setOpen(true);
    listeners.add(open);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      listeners.delete(open);
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Global</p>
            <ul className="flex flex-col gap-2">
              {GLOBAL_SHORTCUTS.map((s) => (
                <li key={s.label} className="flex items-center justify-between text-sm">
                  <span className="text-charcoal dark:text-dark-text">{s.label}</span>
                  <span className="flex gap-1">
                    {s.keys.map((k) => (
                      <kbd key={k} className="rounded border border-border bg-pale-blue-grey px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground dark:border-dark-border dark:bg-dark-surface-2">
                        {k}
                      </kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">This workspace</p>
            <p className="text-sm text-muted-foreground">
              Open search (<kbd className="rounded border border-border bg-pale-blue-grey px-1 py-0.5 text-[11px] dark:border-dark-border dark:bg-dark-surface-2">Ctrl K</kbd>)
              for quick actions like &quot;New sale&quot; or &quot;Add expense&quot; — results change based on the page you&apos;re in.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
