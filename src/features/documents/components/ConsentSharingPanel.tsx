"use client";

import { useState } from "react";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { parseApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { listShares, revokeShare } from "../api/documentsApi";
import { retryDocumentQuery, useShareActivity } from "../api/queries";
import type { PortalDocument, ShareStatus, ShareSummary } from "../types";
import { DOCUMENT_DIALOG_CLASS, sharePurposeLabel } from "../utils/constants";
import { formatDisplayDate, formatDisplayDateTime, formatShareCounts } from "../utils/format";
import { ActivityTimeline } from "./ActivityTimeline";
import { ConfirmRevokeDialog } from "./ConfirmRevokeDialog";

/** One share (one recipient, one purpose and expiry) with every document it covers. */
export interface ConsentRecord {
  share: ShareSummary;
  documents: PortalDocument[];
}

type ConsentFilter = "all" | "active" | "inactive";

const FILTERS: { id: ConsentFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "inactive", label: "Ended" },
];

const STATUS_PILL: Record<ShareStatus, { tone: "ok" | "warn" | "bad"; label: string }> = {
  ACTIVE: { tone: "ok", label: "Active" },
  EXPIRED: { tone: "warn", label: "Expired" },
  REVOKED: { tone: "bad", label: "Revoked" },
};

function documentName(document: PortalDocument): string {
  return document.fileName?.trim() || document.typeName;
}

function recipientContact(share: ShareSummary): string {
  return share.email || share.phone || (share.linkOnly ? "Link only" : "");
}

function expiryLabel(share: ShareSummary): string {
  if (share.status === "REVOKED") return "Access removed";
  if (share.status === "EXPIRED") return share.expiresAt ? `Expired ${formatDisplayDate(share.expiresAt)}` : "Expired";
  return share.expiresAt ? formatDisplayDate(share.expiresAt) : "—";
}

/** Quotes a CSV cell and neutralises values that spreadsheets would read as formulas. */
function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportRecord(records: ConsentRecord[]) {
  const header = ["Recipient", "Contact", "Purpose", "Documents", "Status", "Created", "Expires", "Views", "Downloads"];
  const rows = records.map(({ share, documents }) => [
    share.recipientName,
    recipientContact(share),
    sharePurposeLabel(share.purpose),
    documents.map(documentName).join("; "),
    STATUS_PILL[share.status].label,
    formatDisplayDateTime(share.createdAt),
    share.expiresAt ? formatDisplayDateTime(share.expiresAt) : "",
    String(share.viewCount),
    String(share.downloadCount),
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `consent-record-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function ShareDetailDialog({
  record,
  open,
  onOpenChange,
  onRevoke,
}: {
  record: ConsentRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRevoke: (record: ConsentRecord) => void;
}) {
  const share = record?.share;
  const firstDocumentId = record?.documents[0]?.id ?? "";
  const activity = useShareActivity(firstDocumentId, share?.id ?? "", open && !!share);
  const events = activity.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={DOCUMENT_DIALOG_CLASS}>
        {record && share ? (
          <>
            <DialogHeader>
              <DialogTitle className="tracking-tight text-foreground">{share.recipientName}</DialogTitle>
              <DialogDescription className="text-sm font-normal text-muted-foreground">
                {recipientContact(share) || "Shared link"} · {expiryLabel(share)}
              </DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
              <dt className="text-muted-foreground">Purpose</dt>
              <dd className="min-w-0 break-words text-foreground">{sharePurposeLabel(share.purpose)}</dd>
              <dt className="text-muted-foreground">Documents</dt>
              <dd className="min-w-0 break-words text-foreground">{record.documents.map(documentName).join(", ")}</dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd>
                <span className={cn("pill", STATUS_PILL[share.status].tone)}>{STATUS_PILL[share.status].label}</span>
              </dd>
              <dt className="text-muted-foreground">Created</dt>
              <dd className="text-foreground">{formatDisplayDateTime(share.createdAt)}</dd>
              <dt className="text-muted-foreground">Use</dt>
              <dd className="text-foreground">{formatShareCounts(share)}</dd>
            </dl>
            <div>
              <p className="mb-2 text-[12px] font-semibold text-muted-foreground">Who opened it</p>
              <ActivityTimeline
                events={events}
                isLoading={activity.isLoading}
                isError={activity.isError}
                hasMore={activity.hasNextPage}
                isLoadingMore={activity.isFetchingNextPage}
                onLoadMore={() => {
                  void activity.fetchNextPage();
                }}
                onRetry={() => {
                  void activity.refetch();
                }}
              />
            </div>
            {share.status === "ACTIVE" ? (
              <div className="flex justify-end border-t border-border pt-3">
                <button type="button" className="btn sm text-danger-strong" onClick={() => onRevoke(record)}>
                  Stop access
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function ConsentSharingPanel({ documents, documentsLoading }: { documents: PortalDocument[]; documentsLoading: boolean }) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ConsentFilter>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<ConsentRecord | null>(null);

  // The backend lists shares per document, so load each document's shares and merge them by share id.
  // The query keys match useShares, so the per-document sharing views stay in step with this panel.
  const shareQueries = useQueries({
    queries: documents.map((document) => ({
      queryKey: ["shares", document.id],
      queryFn: () => listShares(document.id),
      retry: retryDocumentQuery,
    })),
  });

  const revoke = useMutation({
    mutationFn: ({ documentId, shareId }: { documentId: string; shareId: string }) => revokeShare(documentId, shareId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["shares"] }),
        queryClient.invalidateQueries({ queryKey: ["activity"] }),
      ]);
    },
  });

  const byShareId = new Map<string, ConsentRecord>();
  documents.forEach((document, index) => {
    for (const share of shareQueries[index]?.data ?? []) {
      const existing = byShareId.get(share.id);
      if (existing) existing.documents.push(document);
      else byShareId.set(share.id, { share, documents: [document] });
    }
  });
  const records = [...byShareId.values()].sort(
    (left, right) => new Date(right.share.createdAt).getTime() - new Date(left.share.createdAt).getTime(),
  );

  const failedCount = shareQueries.filter((query) => query.isError).length;
  const sharesLoading = shareQueries.some((query) => query.isLoading);
  const allFailed = documents.length > 0 && failedCount === documents.length;
  const visible = records.filter((record) =>
    filter === "all" ? true : filter === "active" ? record.share.status === "ACTIVE" : record.share.status !== "ACTIVE",
  );
  const detail = records.find((record) => record.share.id === detailId) ?? null;

  const confirmRevoke = async () => {
    if (!pendingRevoke) return;
    const documentId = pendingRevoke.documents[0]?.id;
    if (!documentId) return;
    try {
      await revoke.mutateAsync({ documentId, shareId: pendingRevoke.share.id });
      toast.success("Access stopped");
      setPendingRevoke(null);
      setDetailId(null);
    } catch (error) {
      if (parseApiError(error).status !== 401) {
        toast.error("Couldn't stop access. Please try again.");
      }
    }
  };

  const retryAll = () => {
    void Promise.all(shareQueries.map((query) => query.refetch()));
  };

  if (documentsLoading || (sharesLoading && records.length === 0)) {
    return (
      <section className="card p-4" aria-busy="true" aria-label="Consent and sharing">
        <p className="text-[13px] text-muted-foreground">Loading consent and sharing…</p>
      </section>
    );
  }

  return (
    <section className="card min-w-0 p-0" aria-labelledby="consent-title">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <h2 id="consent-title" className="mr-auto text-[15px] font-semibold text-foreground">
          Consent and sharing <span className="text-muted-foreground">({records.length})</span>
        </h2>
        <div className="inline-flex gap-0.5 rounded-md bg-muted p-[3px]" role="group" aria-label="Filter by status">
          {FILTERS.map((item) => {
            const pressed = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "inline-flex h-7 items-center rounded-sm px-3 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground",
                  pressed && "bg-card text-foreground shadow-sm",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="btn sm"
          onClick={() => exportRecord(records)}
          disabled={records.length === 0}
        >
          <Download aria-hidden="true" />
          Export my consent record
        </button>
      </div>

      <p className="border-b border-border px-4 py-2.5 text-[12px] text-muted-foreground">
        Everyone who can see your documents, why, and until when. Stopping access is free and takes effect on their next attempt.
      </p>

      {failedCount > 0 && !allFailed ? (
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2 text-[13px] text-danger-strong" role="alert">
          <span>Some documents&rsquo; sharing could not be loaded, so this list may be incomplete.</span>
          <button type="button" className="btn sm" onClick={retryAll}>
            Try again
          </button>
        </div>
      ) : null}

      {allFailed ? (
        <div className="flex flex-col items-start gap-3 px-4 py-8" role="alert">
          <p className="text-[13px] text-danger-strong">We could not load your consent and sharing details.</p>
          <button type="button" className="btn sm" onClick={retryAll}>
            Try again
          </button>
        </div>
      ) : records.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">
          {documents.length === 0
            ? "Upload a document, then share it with a lender or advisor. Their access shows up here."
            : "Nothing is shared yet. Select a document and use Share to give a lender or advisor access."}
        </p>
      ) : visible.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">
          {filter === "active" ? "No active consents." : "No ended consents."}
        </p>
      ) : (
        <div className="scroll overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead className="bg-muted/50 text-[12px] font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-semibold">Recipient</th>
                <th className="px-3 py-2 font-semibold">Purpose</th>
                <th className="px-3 py-2 font-semibold">Documents</th>
                <th className="px-3 py-2 font-semibold">Expires</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ share, documents: covered }) => (
                <tr key={share.id} className="border-t border-border">
                  <td className="px-4 py-2.5">
                    <span className="block truncate text-[13px] font-semibold text-foreground">{share.recipientName}</span>
                    <span className="block truncate text-[12px] text-muted-foreground">{recipientContact(share) || "Link only"}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[13px] text-foreground">{sharePurposeLabel(share.purpose)}</td>
                  <td className="px-3 py-2.5 text-[13px] text-foreground">
                    <span className="line-clamp-2 min-w-[140px] max-w-[260px]">{covered.map(documentName).join(", ")}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[13px] tabular-nums text-muted-foreground">{expiryLabel(share)}</td>
                  <td className="px-3 py-2.5">
                    <span className={cn("pill", STATUS_PILL[share.status].tone)}>{STATUS_PILL[share.status].label}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setDetailId(share.id)}
                      aria-label={`View details for ${share.recipientName}`}
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ShareDetailDialog
        record={detail}
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
        onRevoke={(record) => setPendingRevoke(record)}
      />

      <ConfirmRevokeDialog
        open={!!pendingRevoke}
        recipientName={pendingRevoke?.share.recipientName ?? "This person"}
        pending={revoke.isPending}
        onOpenChange={(open) => {
          if (!open) setPendingRevoke(null);
        }}
        onConfirm={() => {
          void confirmRevoke();
        }}
      />
    </section>
  );
}
