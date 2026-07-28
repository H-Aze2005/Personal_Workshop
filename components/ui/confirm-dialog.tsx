"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

// Confirmation gate for destructive actions. Built on the existing Dialog rather
// than @radix-ui/react-alert-dialog to avoid a new dependency — the repo keeps
// components/ui/ self-contained.
//
// `consequences` is for effects the user cannot see coming (e.g. deleting a
// category also deletes its budget). Pass it whenever the action reaches beyond
// the thing being named.
export function ConfirmDialog({
  trigger,
  title,
  description,
  consequences,
  confirmLabel = "Delete",
  onConfirm,
  pending,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  consequences?: string[];
  confirmLabel?: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        {consequences && consequences.length > 0 && (
          <ul className="list-disc space-y-1 rounded-lg border border-destructive/25 bg-destructive/[0.06] p-3 pl-7 text-sm text-muted-foreground">
            {consequences.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
