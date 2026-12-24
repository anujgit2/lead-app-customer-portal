"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface OngoingApplicationDialogProps {
  open: boolean;
  /** The loan the customer is applying for, e.g. "business loan". */
  loanName: string;
  busy?: boolean;
  onContinue: () => void;
  onStartNew: () => void;
  onCancel: () => void;
}

/**
 * Asked when the customer starts a loan they already have an application open for. They either continue the
 * existing application or start a new one, which still counts toward the ongoing-application limit.
 */
export function OngoingApplicationDialog({
  open,
  loanName,
  busy = false,
  onContinue,
  onStartNew,
  onCancel,
}: OngoingApplicationDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>You have an application in progress</DialogTitle>
          <DialogDescription>
            You already have an ongoing {loanName} application. Would you like to continue it, or start a new one?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:justify-between">
          <button type="button" className="btn" onClick={onStartNew} disabled={busy}>
            Start a new application
          </button>
          <button type="button" className="btn p" onClick={onContinue} disabled={busy}>
            Continue existing application
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
