"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Notice } from "@/components/portal/Notice";
import { leadService, type RequestedDocument } from "@/services/lead.service";
import { parseApiError } from "@/lib/api-error";
import { DashboardDocumentPicker } from "@/features/documents/components/DashboardDocumentPicker";
import {
  findDocumentSpec,
  specAccept,
  specFileProblem,
  type DocumentSpecs,
} from "@/features/documents/utils/document-spec";
import { documentTypeTone } from "@/features/documents/utils/document-type-tone";
import { DocumentRules } from "@/features/documents/components/DocumentRules";
import type { PortalDocument } from "@/features/documents/types";

/** The same types the portal accepts for uploads elsewhere. */
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx";
const DEFAULT_EXTENSIONS = ["pdf", "jpg", "png", "docx"];
const DEFAULT_LIMITS = "Max 25 MB per file";

const STATUS: Record<RequestedDocument["status"], { text: string; tone: "ok" | "warn" | "bad" | "info" | "neu" }> = {
  REQUESTED: { text: "Not provided", tone: "neu" },
  UPLOADED: { text: "Under review", tone: "warn" },
  ACCEPTED: { text: "Accepted", tone: "ok" },
};

/**
 * Documents the partner asked for after you submitted. Upload each one here. If the partner refuses a file, the
 * reason is shown and you can upload again.
 */
export function RequestedDocumentsChecklist({
  leadId,
  rows,
  onChanged,
  specs,
}: {
  specs?: DocumentSpecs;
  leadId: string;
  rows: RequestedDocument[];
  onChanged: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pickingFor, setPickingFor] = useState<RequestedDocument | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const open = rows.filter((row) => row.status !== "ACCEPTED");
  if (open.length === 0) return null;

  async function upload(row: RequestedDocument, file: File) {
    const problem = specFileProblem(findDocumentSpec(specs, row.documentCode), file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusyId(row.id);
    try {
      await leadService.uploadRequestedDocument(leadId, row.documentCode, file);
      toast.success("Uploaded. Thank you.");
      onChanged();
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  async function attachFromDashboard(row: RequestedDocument, document: PortalDocument) {
    setBusyId(row.id);
    try {
      await leadService.linkRequestedDocument(leadId, row.documentCode, document.id, document.latestVersion);
      toast.success("Attached. Thank you.");
      onChanged();
    } finally {
      setBusyId(null);
    }
  }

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
          {findDocumentSpec(specs, row.documentCode)?.label ?? row.label} was rejected. Fix it and upload again.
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
              {row.status === "REQUESTED" && (
                <DocumentRules documentType={row.documentCode} spec={spec} fallbackExtensions={DEFAULT_EXTENSIONS} fallbackLimits={DEFAULT_LIMITS} />
              )}
              {isRejected && (
                <Notice tone="bad">
                  <b>Rejected:</b> {row.rejectReason}
                </Notice>
              )}
              {row.status === "REQUESTED" && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={(node) => {
                      inputs.current[row.id] = node;
                    }}
                    type="file"
                    accept={specAccept(spec, ACCEPT)}
                    className="sr-only"
                    tabIndex={-1}
                    aria-label={`Upload ${row.label}`}
                    disabled={busyId === row.id}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void upload(row, file);
                    }}
                  />
                  <button
                    type="button"
                    className="btn xs p"
                    disabled={busyId !== null}
                    onClick={() => inputs.current[row.id]?.click()}
                  >
                    {busyId === row.id ? "Uploading…" : isRejected ? "Upload again" : "Upload"}
                  </button>
                  <button
                    type="button"
                    className="btn xs"
                    disabled={busyId !== null}
                    onClick={() => setPickingFor(row)}
                  >
                    Choose from my documents
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {pickingFor && (
        <DashboardDocumentPicker
          open
          onOpenChange={(next) => {
            if (!next) setPickingFor(null);
          }}
          documentCode={pickingFor.documentCode}
          documentLabel={pickingFor.label.toLowerCase()}
          onPick={async ([document]) => {
            await attachFromDashboard(pickingFor, document);
          }}
        />
      )}
    </section>
  );
}
