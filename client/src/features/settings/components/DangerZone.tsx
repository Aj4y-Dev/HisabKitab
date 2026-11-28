"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import SettingsSection from "./SettingsSection";

interface DangerZoneProps {
  shopName: string;
  /** Should call the delete service and reject on failure. */
  onDeleteConfirmed: (confirmation: string) => Promise<void>;
}

export default function DangerZone({
  shopName,
  onDeleteConfirmed,
}: DangerZoneProps) {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canConfirm = confirmText.trim() === shopName;

  function handleOpenChange(next: boolean) {
    if (deleting) return;
    setOpen(next);
    if (!next) {
      setConfirmText("");
      setError(null);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      await onDeleteConfirmed(confirmText.trim());
      handleOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn't delete your account.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <SettingsSection
      title="Danger zone"
      description="These actions are permanent and cannot be undone."
      danger
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-medium text-foreground">Delete account</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Permanently delete your account and all shop data.
          </p>
        </div>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          Delete account
        </Button>
      </div>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="h-5 w-5 text-destructive" strokeWidth={2} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle>Delete {shopName}?</DialogTitle>
              <DialogDescription>
                This permanently deletes your account, shop data, and all
                history. This cannot be undone.
              </DialogDescription>
            </div>
          </div>

          <div className="mt-2">
            <label htmlFor="confirm-shop-name" className="text-sm font-medium text-foreground">
              Type <span className="font-semibold">{shopName}</span> to confirm
            </label>
            <Input
              id="confirm-shop-name"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
              disabled={deleting}
              className="mt-1.5"
            />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="mt-2 flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={deleting}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={!canConfirm}
              loading={deleting}
              onClick={handleDelete}
            >
              Delete account permanently
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
