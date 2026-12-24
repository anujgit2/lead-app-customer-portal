"use client";

import { useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Notice } from "@/components/portal/Notice";
import { useDocumentTypes, useDocuments } from "../api/queries";
import type { PortalDocument } from "../types";
import { formatDisplayDateTime } from "../utils/format";

interface DashboardDocumentPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sub-category code of the requested document, e.g. BANK_STATEMENT. Only dashboard documents of this type are listed. */
  documentCode: string;
  /** Shown in the title and empty state, e.g. "bank statement". */
  documentLabel: string;
  /** How many documents the customer may choose at once. Defaults to 1, which is a single choice. */
  maxSelect?: number;
  /** Attaches the chosen documents, in the order they were listed. The picker closes when this resolves. */
  onPick: (documents: PortalDocument[]) => Promise<void>;
}

/**
 * Lets the customer attach a document already on their dashboard to a requested item, instead of uploading it again.
 * The item is linked to the document's latest version at the moment it is chosen.
 */
export function DashboardDocumentPicker({
  open,
  onOpenChange,
  documentCode,
  documentLabel,
  maxSelect = 1,
  onPick,
}: DashboardDocumentPickerProps) {
  const documents = useDocuments({});
  const types = useDocumentTypes(open);
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const typeId = types.data?.find((type) => type.code === documentCode)?.id;
  const matching = useMemo(
    () => (documents.data ?? []).filter((document) => typeId !== undefined && document.typeId === typeId),
    [documents.data, typeId],
  );
  const chosen = matching.filter((document) => chosenIds.includes(document.id));

  function toggle(id: string) {
    setChosenIds((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (maxSelect <= 1) return [id];
      if (current.length >= maxSelect) return current;
      return [...current, id];
    });
  }

  function close(next: boolean) {
    if (submitting) return;
    if (!next) {
      setChosenIds([]);
      setFailure(null);
    }
    onOpenChange(next);
  }

  async function attach() {
    if (chosen.length === 0) return;
    setSubmitting(true);
    setFailure(null);
    try {
      await onPick(chosen);
      setChosenIds([]);
      onOpenChange(false);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "We could not attach that document. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const loading = documents.isLoading || types.isLoading;
  const failed = documents.isError || types.isError;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Choose from your documents</DialogTitle>
          <DialogDescription>
            {maxSelect > 1
              ? `Pick up to ${maxSelect} ${documentLabel} already on your dashboard. Your partner sees the version you choose.`
              : `Pick a ${documentLabel} already on your dashboard. Your partner sees the version you choose.`}
          </DialogDescription>
        </DialogHeader>

        {failure && (
          <Notice tone="bad" title="Not attached">
            {failure}
          </Notice>
        )}

        {loading ? (
          <p className="muted" role="status">
            Loading your documents…
          </p>
        ) : failed ? (
          <Notice tone="bad" title="Your documents did not load">
            Try again in a moment.
          </Notice>
        ) : matching.length === 0 ? (
          <p className="muted">
            No {documentLabel} on your dashboard yet. Upload one instead.
          </p>
        ) : (
          <ul className="grid max-h-72 gap-2 overflow-y-auto" aria-label="Your matching documents">
            {matching.map((document) => {
              const selected = chosenIds.includes(document.id);
              const full = !selected && maxSelect > 1 && chosenIds.length >= maxSelect;
              return (
                <li key={document.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    disabled={submitting || full}
                    onClick={() => toggle(document.id)}
                    className={`flex w-full items-start gap-3 rounded-md border p-3 text-left transition-colors duration-150 ${
                      selected ? "border-primary bg-primary-soft" : "border-border hover:bg-muted/60"
                    }`}
                  >
                    <FileText aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-foreground">
                        {document.fileName || document.label || document.typeName}
                      </span>
                      <span className="block text-[12px] text-muted-foreground">
                        v{document.latestVersion} · updated {formatDisplayDateTime(document.updatedAt)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void attach()} disabled={chosen.length === 0} loading={submitting}>
            {chosen.length > 1 ? `Attach ${chosen.length} documents` : "Attach document"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
