import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { ACTIVITY_ACTION_META, ACTIVITY_STATUS_META } from "../constants";
import type { ActivityEvent } from "../types";

interface ActivityDetailsDrawerProps {
  event: ActivityEvent | null;
  onClose: () => void;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border py-2.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

export default function ActivityDetailsDrawer({
  event,
  onClose,
}: ActivityDetailsDrawerProps) {
  const status = event ? ACTIVITY_STATUS_META[event.status] : null;
  const StatusIcon = status?.icon;

  return (
    <Sheet open={!!event} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {event && (
          <>
            <SheetHeader>
              <SheetTitle>{ACTIVITY_ACTION_META[event.action].label}</SheetTitle>
              <SheetDescription>
                Details for this sign-in event.
              </SheetDescription>
            </SheetHeader>
            <div className="px-4">
              {status && StatusIcon && (
                <Badge variant={status.badgeVariant} className="gap-1 mb-3">
                  <StatusIcon className="h-3 w-3" aria-hidden="true" />
                  {status.label}
                </Badge>
              )}
              <DetailRow label="Device" value={event.device} />
              <DetailRow label="Browser" value={event.browser} />
              <DetailRow label="Location" value={event.location} />
              <DetailRow label="IP address" value={event.ip} />
              <DetailRow label="Date" value={event.date} />
              <DetailRow label="Time" value={event.time} />
              <DetailRow
                label="Review status"
                value={
                  event.status === "trusted"
                    ? "No review needed"
                    : event.reviewed
                      ? "Reviewed"
                      : "Needs review"
                }
              />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
