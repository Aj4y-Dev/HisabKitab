import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-6 text-center dark:bg-dark-bg">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
        <SearchX className="h-7 w-7 text-steel-blue dark:text-sky-accent" strokeWidth={2} />
      </div>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">Page not found</h1>
        <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
      </div>
      <Button asChild className="mt-2">
        <Link href="/">Back to home</Link>
      </Button>
    </div>
  );
}
