"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ChevronDown,
  CreditCard,
  HelpCircle,
  Keyboard,
  LogOut,
  Mail,
  Phone,
  Settings,
  Sparkles,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { initials } from "@/utils/format";
import { openKeyboardShortcuts } from "./keyboard-shortcuts-dialog";

const SUPPORT_EMAIL = "support@hisabkitab.app";
const SUPPORT_PHONE = "+977-1-4123456";

export default function UserMenu() {
  const router = useRouter();
  const { toast } = useToast();
  const { accessToken, user, setAccessToken, setUser } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const displayName = user?.fullName ?? user?.email ?? user?.phone ?? "Account";

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch {
      // Logout must never trap the user on a broken session.
    } finally {
      setAccessToken(null);
      setUser(null);
      router.push("/login");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`Account menu for ${displayName}`}
          className="flex items-center gap-2.5 pl-3 border-l border-border dark:border-dark-border"
        >
          <div className="w-9 h-9 rounded-full bg-navy text-white flex items-center justify-center text-sm font-semibold shrink-0">
            {initials(displayName)}
          </div>
          <div className="hidden sm:block text-left">
            <p className="text-sm font-semibold text-charcoal dark:text-dark-text leading-tight">
              {displayName}
            </p>
          </div>
          <ChevronDown size={16} className="text-muted-foreground dark:text-dark-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="truncate">{displayName}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
          <Settings size={16} />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/dashboard/settings/billing")}>
          <CreditCard size={16} />
          Billing
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <HelpCircle size={16} />
            Help
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem onClick={openKeyboardShortcuts}>
              <Keyboard size={16} />
              Keyboard shortcuts
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={`mailto:${SUPPORT_EMAIL}`}>
                <Mail size={16} />
                Email support
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={`tel:${SUPPORT_PHONE}`}>
                <Phone size={16} />
                Call support
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                toast({ title: "What's new", description: "Coming soon — a changelog of recent updates.", variant: "info" })
              }
            >
              <Sparkles size={16} />
              What&apos;s new
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={loggingOut}
          onClick={handleLogout}
        >
          <LogOut size={16} />
          {loggingOut ? "Logging out..." : "Logout"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
