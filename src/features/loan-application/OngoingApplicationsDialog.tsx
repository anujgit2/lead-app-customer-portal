"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate } from "@/lib/utils";
import type { OngoingApplicationItem } from "@/services/ongoing-applications.service";

interface OngoingApplicationsDialogProps {
  open: boolean;
  /** The loan the customer is applying for, e.g. "business loan". */
  loanName: string;
  items: OngoingApplicationItem[];
  busy?: boolean;
  onView: (item: OngoingApplicationItem) => void;
  onContinue: (item: OngoingApplicationItem) => void;
  onStartNew: () => void;
  onClose: () => void;
}

function statusLabel(status: string): string {
  const text = status.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function updatedLabel(value: string | null): string {
  if (!value) return "";
  try {
    return `Updated ${formatDate(value)}`;
  } catch {
    return "";
  }
}

/**
 * Lists the customer's ongoing applications for a loan. Each can be viewed or continued, and the customer can
 * also start a new application, which still counts toward the ongoing-application limit.
 */
export function OngoingApplicationsDialog({
  open,
  loanName,
  items,
  busy = false,
  onView,
  onContinue,
  onStartNew,
  onClose,
}: OngoingApplicationsDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>You have an application in progress</DialogTitle>
          <DialogDescription>
            You have {items.length === 1 ? "an ongoing" : `${items.length} ongoing`} {loanName}{" "}
            {items.length === 1 ? "application" : "applications"}. View or continue one, or start a new application.
          </DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-2" aria-label="Ongoing applications">
          {items.map((item) => (
            <li
              key={`${item.kind}-${item.id}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border p-3"
            >
              <div className="min-w-0">
                <p className="font-mono text-[13px] font-semibold">{item.reference}</p>
                <p className="text-[12.5px] text-muted-foreground">
                  {statusLabel(item.status)}
                  {updatedLabel(item.updatedAt) ? ` · ${updatedLabel(item.updatedAt)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="btn xs" onClick={() => onView(item)} disabled={busy}>
                  View
                </button>
                {item.canContinue ? (
                  <button type="button" className="btn xs p" onClick={() => onContinue(item)} disabled={busy}>
                    Continue
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>

        <DialogFooter>
          <button type="button" className="btn sm p" onClick={onStartNew} disabled={busy}>
            Start a new application
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
