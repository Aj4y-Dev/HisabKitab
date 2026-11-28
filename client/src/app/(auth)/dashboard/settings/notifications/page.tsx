"use client";

import { useState } from "react";
import PageHeader from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import SettingsSection from "@/features/settings/components/SettingsSection";
import NotificationsMatrix from "@/features/settings/components/NotificationsMatrix";
import { updateNotificationPreference } from "@/features/settings/services/notificationsService";
import { MOCK_NOTIFICATIONS } from "@/features/settings/data";
import type {
  NotificationChannel,
  NotificationEventKey,
} from "@/features/settings/types";

export default function NotificationsSettingsPage() {
  const { toast } = useToast();
  const [matrix, setMatrix] = useState(MOCK_NOTIFICATIONS);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  async function handleToggle(
    event: NotificationEventKey,
    channel: NotificationChannel,
    value: boolean,
  ) {
    const key = `${event}:${channel}`;
    const previousValue = matrix[event][channel];

    setMatrix((prev) => ({
      ...prev,
      [event]: { ...prev[event], [channel]: value },
    }));
    setSavingKey(key);

    try {
      await updateNotificationPreference(event, channel, value);
      toast({ title: "Notification preferences saved", variant: "success" });
    } catch (err) {
      setMatrix((prev) => ({
        ...prev,
        [event]: { ...prev[event], [channel]: previousValue },
      }));
      toast({
        title: "Couldn't save preference",
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Choose what you want to be alerted about, and where."
      />
      <div className="mt-6 settings-stack">
        <SettingsSection title="Alerts">
          <NotificationsMatrix
            matrix={matrix}
            onToggle={handleToggle}
            savingKey={savingKey}
          />
        </SettingsSection>
      </div>
    </div>
  );
}
