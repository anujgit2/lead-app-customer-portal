"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Eye, FolderOpen, RefreshCw, Upload } from "lucide-react";
import { documentTypeTone } from "@/features/documents/utils/document-type-tone";
import { FileNameChip } from "@/features/documents/components/FileNameChip";
import { DocumentRules } from "@/features/documents/components/DocumentRules";
import { formatDate } from "@/lib/utils";
import {
  findDocumentSpec,
  specAccept,
  specFileProblem,
  type DocumentSpecs,
} from "@/features/documents/utils/document-spec";
import { applicationService } from "@/services/application.service";
import { parseApiError } from "@/lib/api-error";
import { Notice } from "@/components/portal/Notice";
import type { DocumentItem } from "@/types";
import { DashboardDocumentPicker } from "@/features/documents/components/DashboardDocumentPicker";
import type { PortalDocument } from "@/features/documents/types";

/** Shown when the lead's configuration has no entry for a document. The input accepts PDF only. */
const DEFAULT_EXTENSIONS = ["pdf"];
const DEFAULT_LIMITS = "Max 25 MB per file";
const DEFAULT_ACCEPT = ".pdf,application/pdf";

type Tone = "ok" | "warn" | "bad" | "info" | "neu";

/** Status text and pill tone for each document state. Kept in one place so the tone is never inline in JSX. */
const STATUS: Record<DocumentItem["status"], { text: string; tone: Tone }> = {
  AVAILABLE: { text: "Sent with your lead", tone: "info" },
  REQUESTED: { text: "Not provided", tone: "neu" },
  UPLOADED: { text: "Under review", tone: "warn" },
  ACCEPTED: { text: "Accepted", tone: "ok" },
  REJECTED: { text: "Rejected", tone: "bad" },
};

/** Days left before a document expires, or null when it has no date. Warn when 30 or fewer. */
const EXPIRY_WARN_DAYS = 30;
function daysUntil(iso?: string): number | null {
  if (!iso) return null;
  const end = new Date(iso).getTime();
  if (Number.isNaN(end)) return null;
  return Math.ceil((end - Date.now()) / 86_400_000);
}

function expiryText(row: DocumentItem): string | null {
  const days = daysUntil(row.expiresAt);
  if (days === null || days > EXPIRY_WARN_DAYS || !row.hasFile) return null;
  const when = formatDate(row.expiresAt as string);
  if (days < 0) return `Expired on ${when}. Upload a new copy.`;
  return `Expires in ${days} ${days === 1 ? "day" : "days"} (${when}). Upload a new copy before then.`;
}

/**
 * Every document on the application in one list: requested, submitted, accepted and rejected. The customer uploads
 * the open ones from here and can view any file they are allowed to see. Shown in the single Documents tab.
 */
export function DocumentsList({
  applicationId,
  documents,
  version,
  specs,
  open,
}: {
  applicationId: string;
  documents: DocumentItem[];
  version?: number;
  /** Wording and upload rules per document type, from the lead's configuration. */
  specs?: DocumentSpecs;
  /** Opens a file. Submitted leads pass their own; applications use the application's files. */
  open?: (item: DocumentItem, mode: "download" | "view") => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pickingFor, setPickingFor] = useState<DocumentItem | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  if (documents.length === 0) return null;

  // Items the customer has to provide. Lead files they already sent and optional items are left out of the count.
  const isOptional = (row: DocumentItem) => row.optional ?? findDocumentSpec(specs, row.type)?.required === false;
  const required = documents.filter((row) => row.status !== "AVAILABLE" && !isOptional(row));
  const provided = required.filter((row) => row.status === "UPLOADED" || row.status === "ACCEPTED").length;
  const percent = required.length === 0 ? 0 : Math.round((provided / required.length) * 100);
  const rejected = documents.filter((row) => row.status === "REJECTED");
  const expiring = documents.filter((row) => expiryText(row) !== null);

  async function upload(row: DocumentItem, file: File) {
    const problem = specFileProblem(findDocumentSpec(specs, row.type), file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusyId(row.id);
    try {
      await applicationService.uploadRequestedDocument(applicationId, row, file, version);
      toast.success("Uploaded. Thank you.");
      queryClient.invalidateQueries({ queryKey: ["application-documents", applicationId] });
      queryClient.invalidateQueries({ queryKey: ["application", applicationId] });
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  async function attachFromDashboard(row: DocumentItem, document: PortalDocument) {
    setBusyId(row.id);
    try {
      await applicationService.linkRequestedDocument(applicationId, row, document.id, document.latestVersion, version);
      toast.success("Attached. Thank you.");
      queryClient.invalidateQueries({ queryKey: ["application-documents", applicationId] });
      queryClient.invalidateQueries({ queryKey: ["application", applicationId] });
    } finally {
      setBusyId(null);
    }
  }

  async function view(row: DocumentItem, mode: "download" | "view") {
    setBusyId(row.id);
    try {
      await (open ? open(row, mode) : applicationService.openDocument(applicationId, row, mode));
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Documents" className="grid gap-3">
      {required.length > 0 && (
        <div className="card p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
            <span className="font-semibold text-foreground">
              {provided} of {required.length} required {required.length === 1 ? "item" : "items"} provided
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Required documents provided"
            aria-valuemin={0}
            aria-valuemax={required.length}
            aria-valuenow={provided}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-success-strong" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}
      {rejected.map((row) => (
        <Notice key={`rej-${row.id}`} tone="warn">
          {findDocumentSpec(specs, row.type)?.label ?? row.label} was rejected. Fix it and upload again.
        </Notice>
      ))}
      {expiring.map((row) => (
        <Notice key={`exp-${row.id}`} tone="warn">
          {row.label}: {expiryText(row)}
        </Notice>
      ))}
      <ul className="grid gap-3">
        {documents.map((row) => {
          const status = STATUS[row.status] ?? { text: row.status, tone: "neu" as Tone };
          const busy = busyId === row.id;
          const isRejected = row.status === "REJECTED";
          const expiry = expiryText(row);
          const replace = row.hasFile && !isRejected;
          const spec = findDocumentSpec(specs, row.type);
          const label = spec?.label ?? row.label;
          const description = row.description ?? spec?.description;
          return (
            <li
              key={row.id}
              className={`card ap-doc ${status.tone} grid gap-2 p-3.5 text-[13px]`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`ap-doc-title ${documentTypeTone(row.type)} font-semibold`}>
                  {label}
                  {isOptional(row) && <span className="ml-2 font-normal text-muted-foreground">(optional)</span>}
                </span>
                <span className={`pill ${status.tone}`}>{status.text}</span>
              </div>
              {description && <p className="text-foreground">{description}</p>}
              {row.fileName ? (
                <div className="flex flex-wrap items-center gap-2">
                  <FileNameChip fileName={row.fileName} />
                  {row.expiresAt && row.hasFile && (
                    <span className="text-[12px] text-muted-foreground">expires {formatDate(row.expiresAt)}</span>
                  )}
                </div>
              ) : (
                <p className="text-[12px] text-muted-foreground">{row.open ? "Not uploaded yet" : "No file"}</p>
              )}
              {(spec || row.open || row.hasFile) && (
                <DocumentRules documentType={row.type} spec={spec} fallbackExtensions={DEFAULT_EXTENSIONS} fallbackLimits={DEFAULT_LIMITS} />
              )}
              {isRejected && row.rejectReason && (
                <Notice tone="bad">
                  <b>Rejected:</b> {row.rejectReason}
                </Notice>
              )}
              {expiry && !isRejected && <Notice tone="warn">{expiry}</Notice>}
              {(row.open || row.hasFile) && (
                <div className="flex flex-wrap gap-2">
                  {row.hasFile && (
                    <>
                      <button
                        type="button"
                        className="btn xs soft"
                        disabled={busyId !== null}
                        onClick={() => void view(row, "view")}
                      >
                        <Eye aria-hidden="true" />
                        View
                      </button>
                      <button
                        type="button"
                        className="btn xs soft"
                        disabled={busyId !== null}
                        onClick={() => void view(row, "download")}
                      >
                        <Download aria-hidden="true" />
                        Download
                      </button>
                    </>
                  )}
                  {row.open && (
                    <>
                      <input
                        ref={(node) => {
                          inputs.current[row.id] = node;
                        }}
                        type="file"
                        accept={specAccept(spec, DEFAULT_ACCEPT)}
                        className="sr-only"
                        tabIndex={-1}
                        aria-label={`Upload ${row.label}`}
                        disabled={busyId !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void upload(row, file);
                        }}
                      />
                      <button
                        type="button"
                        className={isRejected || !replace ? "btn xs p" : "btn xs"}
                        disabled={busyId !== null}
                        onClick={() => inputs.current[row.id]?.click()}
                      >
                        {replace ? (
                          <RefreshCw aria-hidden="true" />
                        ) : (
                          <Upload aria-hidden="true" />
                        )}
                        {busy ? "Uploading…" : isRejected ? "Upload again" : replace ? "Replace" : "Upload file"}
                      </button>
                      <button
                        type="button"
                        className="btn xs"
                        disabled={busyId !== null}
                        onClick={() => setPickingFor(row)}
                      >
                        <FolderOpen aria-hidden="true" />
                        Choose from my documents
                      </button>
                    </>
                  )}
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
          documentCode={pickingFor.type}
          documentLabel={pickingFor.label.toLowerCase()}
          onPick={([document]) => attachFromDashboard(pickingFor, document)}
        />
      )}
    </section>
  );
}
