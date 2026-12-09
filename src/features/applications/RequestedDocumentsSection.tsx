"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { applicationService } from "@/services/application.service";
import { parseApiError } from "@/lib/api-error";
import { Notice } from "@/components/portal/Notice";
import type { DocumentItem } from "@/types";

type Tone = "ok" | "warn" | "bad" | "info" | "neu";

/** Status text and pill tone for each document state. Kept in one place so the tone is never inline in JSX. */
const STATUS: Record<DocumentItem["status"], { text: string; tone: Tone }> = {
  AVAILABLE: { text: "Sent with your lead", tone: "info" },
  REQUESTED: { text: "Requested", tone: "warn" },
  UPLOADED: { text: "Submitted", tone: "info" },
  ACCEPTED: { text: "Accepted", tone: "ok" },
  REJECTED: { text: "Rejected, please upload again", tone: "bad" },
};

/**
 * Every document on the application in one list: requested, submitted, accepted and rejected. The customer uploads
 * the open ones from here and can view any file they are allowed to see. Shown in the single Documents tab.
 */
export function DocumentsList({
  applicationId,
  documents,
  version,
}: {
  applicationId: string;
  documents: DocumentItem[];
  version?: number;
}) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  if (documents.length === 0) return null;

  async function upload(row: DocumentItem, file: File) {
    setBusyId(row.id);
    try {
      await applicationService.uploadRequestedDocument(applicationId, row.id, file, version);
      toast.success("Uploaded. Thank you.");
      queryClient.invalidateQueries({ queryKey: ["application-documents", applicationId] });
      queryClient.invalidateQueries({ queryKey: ["application", applicationId] });
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  async function view(row: DocumentItem) {
    setBusyId(row.id);
    try {
      await applicationService.openDocument(applicationId, row);
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Documents" className="card p-4">
      <ul className="grid gap-3">
        {documents.map((row) => {
          const status = STATUS[row.status] ?? { text: row.status, tone: "neu" as Tone };
          const busy = busyId === row.id;
          return (
            <li key={row.id} className="grid gap-2 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid gap-0.5">
                  <span className="font-medium text-foreground">{row.label}</span>
                  {row.fileName && <span className="text-muted-foreground">{row.fileName}</span>}
                </div>
                <span className={`pill ${status.tone}`}>{status.text}</span>
              </div>
              {row.status === "REJECTED" && row.rejectReason && (
                <Notice tone="bad" title="Your partner rejected this file">
                  {row.rejectReason}
                </Notice>
              )}
              {(row.open || row.hasFile) && (
                <div className="flex flex-wrap gap-2">
                  {row.hasFile && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busyId !== null}
                      onClick={() => void view(row)}
                    >
                      <Download aria-hidden="true" className="h-3.5 w-3.5" />
                      View file
                    </button>
                  )}
                  {row.open && (
                    <>
                      <input
                        ref={(node) => {
                          inputs.current[row.id] = node;
                        }}
                        type="file"
                        accept=".pdf,application/pdf"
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
                        className="btn"
                        disabled={busyId !== null}
                        onClick={() => inputs.current[row.id]?.click()}
                      >
                        <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                        {busy ? "Uploading…" : row.status === "REJECTED" ? "Upload again" : "Upload file"}
                      </button>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
