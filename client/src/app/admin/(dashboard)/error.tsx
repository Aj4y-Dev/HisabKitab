"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";

export default function AdminDashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Something went wrong" description="This page hit an unexpected error." />
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-red-200 bg-red-50/40 py-16 text-center dark:border-red-400/20 dark:bg-red-400/5">
        <AlertTriangle className="h-8 w-8 text-red-500 dark:text-red-400" strokeWidth={1.75} />
        <p className="text-sm text-muted-foreground dark:text-dark-muted">Try again, or come back in a moment.</p>
        <Button size="sm" onClick={() => reset()}>Try again</Button>
      </div>
    </div>
  );
}
