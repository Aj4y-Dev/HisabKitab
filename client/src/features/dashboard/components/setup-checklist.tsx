"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { SetupStep } from "@/features/dashboard/hooks";

export default function SetupChecklist({
  steps,
  completedCount,
  onDismiss,
}: {
  steps: SetupStep[];
  completedCount: number;
  onDismiss: () => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-white p-6 dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-charcoal dark:text-dark-text">
            Let&apos;s get your business set up
          </h2>
          <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
            {completedCount} of {steps.length} steps done
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onDismiss} aria-label="Dismiss checklist">
          <X size={16} />
        </Button>
      </div>

      <Progress value={(completedCount / steps.length) * 100} className="mt-3" />

      <div className="mt-5 flex flex-col gap-2">
        {steps.map((step) => (
          <div
            key={step.key}
            className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 dark:border-dark-border"
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  step.done
                    ? "bg-emerald-500 text-white"
                    : "border border-border text-transparent dark:border-dark-border"
                }`}
              >
                <Check size={14} />
              </div>
              <span
                className={`text-sm font-medium ${
                  step.done
                    ? "text-muted-text line-through dark:text-dark-muted"
                    : "text-charcoal dark:text-dark-text"
                }`}
              >
                {step.label}
              </span>
            </div>
            {!step.done && (
              <Link href={step.href} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Start
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
