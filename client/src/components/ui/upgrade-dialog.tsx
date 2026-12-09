"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Button, buttonVariants } from "@/components/ui/button";

export interface UpgradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resource: string;
  limit: number;
  used: number;
  planExpired: boolean;
}

/** Opened automatically by GlobalErrorEffects on a PLAN_LIMIT_REACHED error. */
export default function UpgradeDialog({
  open,
  onOpenChange,
  resource,
  limit,
  used,
  planExpired,
}: UpgradeDialogProps) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-marigold/15">
            <Sparkles size={18} className="text-marigold-dark" />
          </div>
          <DialogTitle>
            {planExpired
              ? "Your plan has expired"
              : `You've reached your ${resource} limit`}
          </DialogTitle>
          <DialogDescription>
            {planExpired
              ? "Renew or upgrade your plan to keep using this feature."
              : `You're using ${used} of ${limit} ${resource}. Upgrade to add more.`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5">
          <Progress value={pct} />
          <p className="text-xs tabular-nums text-muted-foreground">
            {used} / {limit} {resource}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Maybe later
          </Button>
          <Link href="/dashboard/settings/billing" className={buttonVariants()}>
            Upgrade plan
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
