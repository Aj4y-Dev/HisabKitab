"use client";

import { useState } from "react";
import { BookOpen, Menu } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useWorkspace } from "@/lib/workspace-context";
import SidebarNavContent from "./sidebar-nav-content";

/** Hamburger + drawer shown below md, where the fixed sidebar is hidden. */
export default function MobileNav() {
  const { activeWorkspace } = useWorkspace();
  const [open, setOpen] = useState(false);

  if (!activeWorkspace) return null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          className="flex md:hidden items-center justify-center w-9 h-9 rounded-lg hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu size={20} className="text-charcoal dark:text-dark-text" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="flex flex-col p-0 w-72">
        <SheetHeader className="h-20 flex-row items-center gap-2 border-b border-border px-4 dark:border-dark-border">
          <BookOpen size={22} className="text-navy dark:text-marigold shrink-0" />
          <SheetTitle className="font-bold text-lg tracking-tight text-navy dark:text-dark-text">
            HisabKitab
          </SheetTitle>
        </SheetHeader>
        <SidebarNavContent
          workspace={activeWorkspace}
          onNavigate={() => setOpen(false)}
        />
      </SheetContent>
    </Sheet>
  );
}
