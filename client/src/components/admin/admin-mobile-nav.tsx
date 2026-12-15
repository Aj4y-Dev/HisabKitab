"use client";

import { useState } from "react";
import { ShieldCheck, Menu } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import AdminSidebarNavContent from "./sidebar-nav-content";

/** Hamburger + drawer shown below md, where the fixed sidebar (admin-sidebar.tsx) is hidden. */
export default function AdminMobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-pale-blue-grey md:hidden dark:hover:bg-dark-surface-2"
          aria-label="Open navigation menu"
        >
          <Menu size={20} className="text-charcoal dark:text-dark-text" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-72 flex-col p-0">
        <SheetHeader className="h-20 flex-row items-center gap-2 border-b border-border px-4 dark:border-dark-border">
          <ShieldCheck size={22} className="shrink-0 text-navy dark:text-marigold" />
          <SheetTitle className="text-lg font-bold tracking-tight text-navy dark:text-dark-text">
            HisabKitab Admin
          </SheetTitle>
        </SheetHeader>
        <AdminSidebarNavContent onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
