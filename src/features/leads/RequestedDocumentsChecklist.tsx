"use client";

import { Notice } from "@/components/portal/Notice";
import type { RequestedDocument } from "@/services/lead.service";
import { findDocumentSpec, type DocumentSpecs } from "@/features/documents/utils/document-spec";
import { documentTypeTone } from "@/features/documents/utils/document-type-tone";

const STATUS: Record<RequestedDocument["status"], { text: string; tone: "ok" | "warn" | "bad" | "info" | "neu" }> = {
  REQUESTED: { text: "Not provided", tone: "neu" },
  UPLOADED: { text: "Under review", tone: "warn" },
  ACCEPTED: { text: "Accepted", tone: "ok" },
};

/**
 * Documents the partner asked for after you submitted. Read-only: uploading or attaching requested documents
 * is not available in the portal yet. A rejected item shows the partner's reason.
 */
export function RequestedDocumentsChecklist({
  rows,
  specs,
}: {
  specs?: DocumentSpecs;
  leadId: string;
  rows: RequestedDocument[];
  onChanged: () => void;
}) {
  const open = rows.filter((row) => row.status !== "ACCEPTED");
  if (open.length === 0) return null;

  const provided = rows.filter((row) => row.status !== "REQUESTED").length;
  const rejected = rows.filter((row) => row.status === "REQUESTED" && row.rejectReason);

  return (
    <section aria-label="Documents your partner asked for" className="mx-auto mt-4 grid max-w-3xl gap-3">
      <div className="card p-3.5">
        <h2 className="text-[13px] font-semibold text-foreground">
          {provided} of {rows.length} requested {rows.length === 1 ? "item" : "items"} provided
        </h2>
        <div
          role="progressbar"
          aria-label="Requested documents provided"
          aria-valuemin={0}
          aria-valuemax={rows.length}
          aria-valuenow={provided}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-success-strong" style={{ width: `${Math.round((provided / rows.length) * 100)}%` }} />
        </div>
      </div>
      {rejected.map((row) => (
        <Notice key={`rej-${row.id}`} tone="warn">
          {findDocumentSpec(specs, row.documentCode)?.label ?? row.label} was rejected. See the reason below.
        </Notice>
      ))}
      <ul className="grid gap-3">
        {rows.map((row) => {
          const status = STATUS[row.status];
          const isRejected = row.status === "REQUESTED" && !!row.rejectReason;
          const spec = findDocumentSpec(specs, row.documentCode);
          const label = spec?.label ?? row.label;
          return (
            <li
              key={row.id}
              className={`card ap-doc ${isRejected ? "bad" : status.tone} grid gap-2 p-3.5 text-[13px]`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`ap-doc-title ${documentTypeTone(row.documentCode)} font-semibold`}>{label}</span>
                <span className={`pill ${isRejected ? "bad" : status.tone}`}>
                  {isRejected ? "Rejected" : status.text}
                </span>
              </div>
              {spec?.description && <p className="text-foreground">{spec.description}</p>}
              {isRejected && (
                <Notice tone="bad">
                  <b>Rejected:</b> {row.rejectReason}
                </Notice>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
