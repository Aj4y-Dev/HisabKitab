"use client";

import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { initials } from "@/utils/format";

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  SUPPORT: "Support",
  BILLING: "Billing",
  MODERATOR: "Moderator",
  ANALYST: "Analyst",
};

export default function AdminUserMenu() {
  const router = useRouter();
  const { admin, setAccessToken, setAdmin } = useAdminAuth();
  const displayName = admin?.fullName ?? admin?.email ?? "Admin";

  function handleLogout() {
    setAccessToken(null);
    setAdmin(null);
    router.push("/admin/login");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`Account menu for ${displayName}`}
          className="flex items-center gap-2.5 border-l border-border pl-3 dark:border-dark-border"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white">
            {initials(displayName)}
          </div>
          <div className="hidden text-left sm:block">
            <p className="text-sm font-semibold leading-tight text-charcoal dark:text-dark-text">{displayName}</p>
            <p className="text-xs leading-tight text-muted-foreground">{admin ? ROLE_LABEL[admin.roleName] : ""}</p>
          </div>
          <ChevronDown size={16} className="text-muted-foreground dark:text-dark-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="truncate">{displayName}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/admin/account")}>
          <User size={16} />
          My Account
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={handleLogout}>
          <LogOut size={16} />
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
