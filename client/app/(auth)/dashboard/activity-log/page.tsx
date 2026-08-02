"use client";

import ActivityLogContent from "@/components/dashboard/activity-log-content";

export default function ActivityLogPage() {
  return (
    <div className="p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
          Login &amp; Device Activity
        </h1>
        <p className="mt-1 text-sm text-muted dark:text-dark-muted">
          Review sign-ins, devices, and locations tied to your account.
        </p>
      </div>
      <ActivityLogContent />
    </div>
  );
}
