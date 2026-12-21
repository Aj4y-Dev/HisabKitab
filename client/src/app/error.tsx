"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-6 text-center dark:bg-dark-bg">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 dark:bg-red-400/10">
        <AlertTriangle className="h-7 w-7 text-red-500 dark:text-red-400" strokeWidth={2} />
      </div>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">Something went wrong</h1>
        <p className="mt-1.5 max-w-sm text-sm text-muted-text dark:text-dark-muted">
          This page hit an unexpected error. Try again, or come back in a moment.
        </p>
      </div>
      <Button onClick={() => reset()} className="mt-2">Try again</Button>
    </div>
  );
}
