"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useBusinessControllerFindAll } from "@/api/generated/businesses/businesses";
import { useFamilyControllerFindAll } from "@/api/generated/families/families";
import { useWorkspace } from "@/lib/workspace-context";

/**
 * `/dashboard` itself is just a resolver, never a page someone stays
 * on: it sends the user to whichever workspace was last active, the
 * first one available, or onboarding if the account owns none yet.
 */
export default function DashboardResolverPage() {
  const router = useRouter();
  const { activeWorkspace } = useWorkspace();
  const { data: businesses, isLoading: loadingBusinesses } =
    useBusinessControllerFindAll();
  const { data: families, isLoading: loadingFamilies } =
    useFamilyControllerFindAll();

  useEffect(() => {
    if (loadingBusinesses || loadingFamilies) return;

    if (activeWorkspace) {
      const stillExists =
        activeWorkspace.type === "business"
          ? businesses?.some((b) => b.id === activeWorkspace.id)
          : families?.some((f) => f.id === activeWorkspace.id);
      if (stillExists) {
        router.replace(
          activeWorkspace.type === "business"
            ? `/dashboard/b/${activeWorkspace.id}`
            : `/dashboard/f/${activeWorkspace.id}`,
        );
        return;
      }
    }

    if (businesses && businesses.length > 0) {
      router.replace(`/dashboard/b/${businesses[0].id}`);
    } else if (families && families.length > 0) {
      router.replace(`/dashboard/f/${families[0].id}`);
    } else {
      router.replace("/onboarding/create-workspace");
    }
  }, [activeWorkspace, businesses, families, loadingBusinesses, loadingFamilies, router]);

  return (
    <div className="flex h-[60vh] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-steel-blue dark:text-sky-accent" />
    </div>
  );
}
