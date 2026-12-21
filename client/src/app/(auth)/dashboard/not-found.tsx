import Link from "next/link";
import { SearchX } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function DashboardNotFound() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Page not found" description="This page doesn't exist or may have moved." />
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border py-16 text-center dark:border-dark-border">
        <SearchX className="h-8 w-8 text-muted-foreground dark:text-dark-muted" strokeWidth={1.75} />
        <p className="text-sm text-muted-foreground dark:text-dark-muted">Check the link, or head back to your dashboard.</p>
        <Button asChild size="sm">
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
