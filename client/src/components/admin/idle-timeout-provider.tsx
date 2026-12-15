"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAdminAuth } from "@/lib/admin-auth-context";

const WARNING_MINUTES = 25;
const LOGOUT_MINUTES = 30;
const ACTIVITY_EVENTS = ["mousedown", "keydown", "scroll", "touchstart"] as const;

/**
 * Task requirement, verbatim: idle warning at 25 minutes, forced logout
 * at 30. Mirrors the real `ADMIN_SESSION_IDLE_TIMEOUT_MINUTES=30` default
 * the backend's own refresh endpoint enforces (docs/admin-overview.md) —
 * this is the client-side early warning for the same cutoff, not a
 * separate policy.
 */
export default function IdleTimeoutProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { setAccessToken, setAdmin } = useAdminAuth();
  const [warningOpen, setWarningOpen] = useState(false);
  const warningTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const logout = useCallback(() => {
    setAccessToken(null);
    setAdmin(null);
    router.push("/admin/login?reason=idle");
  }, [router, setAccessToken, setAdmin]);

  const resetTimers = useCallback(() => {
    if (warningTimer.current) clearTimeout(warningTimer.current);
    if (logoutTimer.current) clearTimeout(logoutTimer.current);
    setWarningOpen(false);
    warningTimer.current = setTimeout(() => setWarningOpen(true), WARNING_MINUTES * 60_000);
    logoutTimer.current = setTimeout(logout, LOGOUT_MINUTES * 60_000);
  }, [logout]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    resetTimers();
    function onActivity() {
      // Don't reset while the warning dialog itself is showing — moving
      // the mouse to click "Stay signed in" shouldn't silently dismiss
      // the warning without the admin explicitly choosing to continue.
      if (!warningOpen) resetTimers();
    }
    for (const evt of ACTIVITY_EVENTS) document.addEventListener(evt, onActivity);
    return () => {
      for (const evt of ACTIVITY_EVENTS) document.removeEventListener(evt, onActivity);
      if (warningTimer.current) clearTimeout(warningTimer.current);
      if (logoutTimer.current) clearTimeout(logoutTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warningOpen]);

  return (
    <>
      {children}
      <Dialog open={warningOpen} onOpenChange={(open) => !open && resetTimers()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock size={18} className="text-marigold-dark dark:text-marigold" />
              Still there?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            You&apos;ve been inactive for a while. For security, you&apos;ll be signed out automatically in a few minutes
            unless you stay active.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={logout}>
              Log out now
            </Button>
            <Button onClick={resetTimers}>Stay signed in</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
