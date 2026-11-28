"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import ActivityList from "@/features/settings/components/ActivityList";
import { reviewActivityEvent } from "@/features/settings/services/activityService";
import { MOCK_ACTIVITY_EVENTS } from "@/features/settings/data";

export default function ActivitySettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [events, setEvents] = useState(MOCK_ACTIVITY_EVENTS);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  async function handleReviewed(id: string, outcome: "confirmed" | "secure") {
    setReviewingId(id);
    try {
      await reviewActivityEvent(id, outcome);
      setEvents((prev) =>
        prev.map((e) => (e.id === id ? { ...e, reviewed: true } : e)),
      );

      if (outcome === "confirmed") {
        toast({ title: "Marked as reviewed", variant: "success" });
        return;
      }

      toast({
        title: "Let's secure your account",
        description: "Change your password and sign out other sessions.",
        variant: "warning",
      });
      router.push("/dashboard/settings/security");
    } catch (err) {
      toast({
        title: "Couldn't save your review",
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Activity Log"
        description="Review sign-ins, devices, and locations tied to your account."
      />
      <div className="mt-6 settings-stack">
        <ActivityList
          events={events}
          onReviewed={handleReviewed}
          reviewingId={reviewingId}
        />
      </div>
    </div>
  );
}
