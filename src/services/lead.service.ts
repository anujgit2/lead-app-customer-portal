import { apiClient } from "@/lib/axios";
import { parseApiError } from "@/lib/api-error";
import { customerStartConflict } from "@/services/customer-start";
import { validateUploadFile } from "@/features/documents/utils/upload";
import { formDataToApplicationProperties } from "@/services/application.service";
import { triggerDownload } from "@/services/file-storage.service";
import type { WizardBackend } from "@/features/loan-application/FormWizard";
import type { ApplicationProperty, DocumentItem, DraftApplication, FormTemplate, StoredFileReference } from "@/types";
import type { PortalDocument } from "@/features/documents/types";

/** Lead as shown to a customer. Partner-only fields are never returned by this API. */
export interface LeadSummary {
  id: string;
  /** Public 8-character lead account ID. */
  accountId?: string | null;
  status: string;
  programId: string;
  currentRound: number;
  updatedAt: string;
  /** The application this lead converted into, once it has. */
  applicationId?: string | null;
}

/** A partner's request for more information, shown to the customer with its reason. */
export interface LeadInfoRequest {
  round: number;
  reason: string;
  forms: string[];
  documents: unknown[];
  createdAt: string;
}

/** A document the partner asked for after submission. REQUESTED means the customer still needs to upload it. */
export interface RequestedDocument {
  id: string;
  documentCode: string;
  label: string;
  status: "REQUESTED" | "UPLOADED" | "ACCEPTED";
  /** Why the partner refused the last upload, when it was refused. */
  rejectReason: string | null;
  roundNo: number;
}

/** The agent contact the partner entered when creating the lead. */
export interface LeadAgent {
  name: string | null;
  email: string | null;
  phone: string | null;
}

export interface LeadDetail {
  id: string;
  /** Public 8-character lead account ID. */
  accountId?: string | null;
  status: string;
  programId: string;
  programVersionId: string;
  currentRound: number;
  submitted: boolean;
  /** Frozen ProgramConfiguration the lead was created from. */
  configuration: Record<string, unknown>;
  properties: ApplicationProperty[];
  requests: LeadInfoRequest[];
  requestedDocuments: RequestedDocument[];
  /** When the customer submitted the current round. Null while it is still a draft. */
  submittedAt?: string | null;
  /** When the current round was last changed. */
  updatedAt?: string | null;
  /** The agent contact on the lead, shown to the customer when the partner changed the application. */
  agent?: LeadAgent | null;
}

export interface InvitePreview {
  invitedEmail: string | null;
  invitedPhone: string | null;
  /** The contact name the agent entered on the lead. Used to pre-fill the registration form. */
  contactFirstName?: string | null;
  contactLastName?: string | null;
  status: string;
  expiresAt: string;
  programId: string;
  type: string;
}

/**
 * The lead's documents as the document list shows them: the files the customer sent, and the requests still open.
 * A submitted lead has no application, so its documents are read from the lead itself.
 */
export function leadDocumentItems(lead: LeadDetail): DocumentItem[] {
  const files: DocumentItem[] = storedDocumentEntries(lead).map((entry) => ({
    id: entry.id,
    type: entry.type,
    label: entry.type,
    status: entry.status === "AVAILABLE" ? "AVAILABLE" : "UPLOADED",
    fileName: entry.fileName,
    uploadedAt: entry.uploadedAt,
    rejectReason: entry.rejectReason ?? undefined,
    open: false,
    hasFile: true,
  }));
  const requests: DocumentItem[] = lead.requestedDocuments
    .filter((request) => request.status === "REQUESTED")
    .map((request) => ({
      id: request.id,
      type: request.documentCode,
      label: request.label,
      status: "REQUESTED",
      open: false,
      hasFile: false,
    }));
  return [...files, ...requests];
}

/** Downloads a file on a lead, or opens it in a new tab with mode "view". Lead files use the shared file store. */
export async function openLeadDocument(item: DocumentItem, mode: "download" | "view" = "download"): Promise<void> {
  // Open the tab first, inside the click, so the browser does not block it as a popup.
  const tab = mode === "view" ? window.open("", "_blank") : null;
  try {
    const { data } = await apiClient.get<Blob>(`/api/files/${encodeURIComponent(item.id)}/content`, {
      responseType: "blob",
    });
    if (tab) {
      tab.location.href = URL.createObjectURL(data);
    } else {
      triggerDownload(data, item.fileName ?? "document");
    }
  } catch (error) {
    tab?.close();
    throw parseApiError(error);
  }
}

export const leadService = {
  async list(): Promise<LeadSummary[]> {
    const { data } = await apiClient.get<LeadSummary[]>("/api/applications", { params: { phase: "LEAD" } });
    return data;
  },

  async get(leadId: string): Promise<LeadDetail> {
    const { data } = await apiClient.get<LeadDetail>(`/api/applications/${encodeURIComponent(leadId)}`);
    return data;
  },

  /**
   * Starts the customer's application for a business loan. If one is already ongoing this throws an
   * OngoingApplicationError, and the caller asks whether to continue it. Pass createNew to start a new one.
   */
  async startForProgram(programId: string, options: { createNew?: boolean } = {}): Promise<string> {
    const createNew = options.createNew ? "&createNew=true" : "";
    try {
      const { data } = await apiClient.post<{ leadId: string }>(
        `/api/applications/start?programId=${encodeURIComponent(programId)}${createNew}`
      );
      return data.leadId;
    } catch (error) {
      const conflict = customerStartConflict(error);
      if (conflict) throw conflict;
      throw error;
    }
  },

  async saveProperties(leadId: string, properties: ApplicationProperty[]): Promise<void> {
    await apiClient.put(`/api/applications/${encodeURIComponent(leadId)}/properties`, properties);
  },

  /**
   * Uploads a file for one of the program's document slots on the lead draft. The server stores the file, sets its
   * upload time, and returns the lead; the stored entry is read back from that response.
   */
  async uploadDocument(
    leadId: string,
    documentType: string,
    file: File,
    signal?: AbortSignal,
  ): Promise<Omit<StoredFileReference, "type">> {
    const problem = validateUploadFile(file);
    if (problem) throw new Error(problem);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("documentType", documentType);
    let lead: LeadDetail;
    try {
      const { data } = await apiClient.post<LeadDetail>(
        `/api/applications/${encodeURIComponent(leadId)}/documents`,
        formData,
        {
          timeout: 120_000,
          signal,
          transformRequest: [
            (body: FormData, headers) => {
              if (headers && typeof headers.delete === "function") headers.delete("Content-Type");
              return body;
            },
          ],
        },
      );
      lead = data;
    } catch (error) {
      throw parseApiError(error);
    }
    const stored = storedDocumentEntries(lead).filter(
      (entry) => entry.type === documentType && entry.fileName === file.name,
    );
    const entry = stored[stored.length - 1];
    if (!entry) throw new Error("The file was not saved. Please try again.");
    return {
      id: entry.id,
      fileName: entry.fileName,
      contentType: entry.contentType,
      status: "AVAILABLE",
      uploadedAt: entry.uploadedAt,
      meta: {
        folderId: entry.meta.folderId,
        sizeBytes: entry.meta.sizeBytes,
        checksum: entry.meta.checksum,
        ownerId: entry.meta.ownerId,
      },
    };
  },

  /**
   * Attaches a document already on the customer's dashboard to one of the draft's document slots. Nothing is
   * uploaded again: the draft keeps a link to the dashboard file.
   */
  async attachDocument(
    leadId: string,
    documentType: string,
    document: PortalDocument,
  ): Promise<Omit<StoredFileReference, "type">> {
    let lead: LeadDetail;
    try {
      const { data } = await apiClient.post<LeadDetail>(
        `/api/applications/${encodeURIComponent(leadId)}/documents/attach`,
        { documentType, documentId: document.id, versionNo: document.latestVersion },
      );
      lead = data;
    } catch (error) {
      throw parseApiError(error);
    }
    const stored = storedDocumentEntries(lead).filter(
      (entry) => entry.type === documentType && entry.fileName === document.fileName,
    );
    const entry = stored[stored.length - 1];
    if (!entry) throw new Error("The document was not attached. Please try again.");
    return {
      id: entry.id,
      fileName: entry.fileName,
      contentType: entry.contentType,
      status: "AVAILABLE",
      uploadedAt: entry.uploadedAt,
      meta: {
        folderId: entry.meta.folderId,
        sizeBytes: entry.meta.sizeBytes,
        checksum: entry.meta.checksum,
        ownerId: entry.meta.ownerId,
      },
    };
  },

  /** Removes a file the customer uploaded to the lead draft. */
  async removeDocument(leadId: string, fileId: string): Promise<void> {
    try {
      await apiClient.delete(
        `/api/applications/${encodeURIComponent(leadId)}/documents/${encodeURIComponent(fileId)}`,
      );
    } catch (error) {
      throw parseApiError(error);
    }
  },

  /**
   * Uploads a file the partner asked for and attaches it to the lead's documents. The current documents are
   * kept, and the new file is added with the requested document's code as its type.
   */
  async uploadRequestedDocument(leadId: string, documentCode: string, file: File): Promise<void> {
    const problem = validateUploadFile(file);
    if (problem) throw new Error(problem);
    const formData = new FormData();
    formData.append("file", file);
    try {
      await apiClient.post(
        `/api/applications/${encodeURIComponent(leadId)}/requested-documents/${encodeURIComponent(documentCode)}/upload`,
        formData,
        {
          timeout: 120_000,
          transformRequest: [
            (body: FormData, headers) => {
              if (headers && typeof headers.delete === "function") headers.delete("Content-Type");
              return body;
            },
          ],
        },
      );
    } catch (error) {
      throw parseApiError(error);
    }
  },

  /** Attaches a version already on the customer's dashboard to a requested document. No file is uploaded again. */
  async linkRequestedDocument(
    leadId: string,
    documentCode: string,
    documentId: string,
    versionNo: number,
  ): Promise<void> {
    try {
      await apiClient.post(
        `/api/applications/${encodeURIComponent(leadId)}/requested-documents/${encodeURIComponent(documentCode)}/attach`,
        { documentId, versionNo },
      );
    } catch (error) {
      throw parseApiError(error);
    }
  },

  async submit(leadId: string): Promise<void> {
    await apiClient.post(`/api/applications/${encodeURIComponent(leadId)}/submit`);
  },

  /** Public. The program name behind a share link. Throws the same error for any unusable link. */
  async validateProgramLink(token: string): Promise<{ programName: string; loanType: string }> {
    const { data } = await apiClient.get<{ programName: string; loanType: string }>(
      `/api/program-links/${encodeURIComponent(token)}/validate`
    );
    return data;
  },

  /**
   * Signed in with a verified email. Returns the customer's lead, created on the first claim. A 401 means
   * "not signed in yet", which the link page handles.
   */
  async claimProgramLink(token: string): Promise<{ leadId: string }> {
    const { data } = await apiClient.post<{ leadId: string }>(
      `/api/customer/program-links/${encodeURIComponent(token)}/claim`,
      undefined,
      { skipAuthRedirect: true }
    );
    return data;
  },

  /** Public. Returns masked contact details only. */
  async validateInvite(token: string): Promise<InvitePreview> {
    // Public: send no stored token. An expired token would make the backend reject the call with 401.
    const { data } = await apiClient.get<InvitePreview>(
      `/api/invitations/${encodeURIComponent(token)}/validate`,
      { skipAuthHeader: true }
    );
    return data;
  },

  /** Public, token-gated. Whether the invited contact already has an account. */
  async accountStatus(token: string): Promise<{ exists: boolean }> {
    const { data } = await apiClient.get<{ exists: boolean }>(
      `/api/invitations/${encodeURIComponent(token)}/account`,
      { skipAuthHeader: true }
    );
    return data;
  },

  /** Requires a signed-in customer. Returns the lead id once the lead is claimed. */
  async acceptInvite(token: string): Promise<{ leadId: string }> {
    // A 401 here means "not signed in yet", which the invite page handles. Do not treat it as an
    // expired session.
    const { data } = await apiClient.post<{ leadId: string }>(
      `/api/invitations/${encodeURIComponent(token)}/accept`,
      undefined,
      { skipAuthRedirect: true }
    );
    return data;
  },
};

interface StoredDocumentEntry {
  id: string;
  type: string;
  fileName: string;
  contentType: string;
  status: string;
  uploadedAt: string;
  rejectReason?: string | null;
  meta: { folderId: string | null; sizeBytes: number; checksum: string; ownerId: string };
}

/** Document entries the server holds for the lead's current round. */
function storedDocumentEntries(lead: LeadDetail): StoredDocumentEntry[] {
  const documents = lead.properties.find((property) => property.type === "DocumentProperty");
  if (!documents || !Array.isArray(documents.value)) return [];
  return documents.value.filter(
    (entry): entry is StoredDocumentEntry => typeof entry === "object" && entry !== null && "id" in entry,
  ).map((entry) => ({
    ...entry,
    meta: {
      folderId: entry.meta?.folderId ?? null,
      sizeBytes: entry.meta?.sizeBytes ?? 0,
      checksum: entry.meta?.checksum ?? "",
      ownerId: entry.meta?.ownerId ?? "",
    },
  }));
}

/**
 * Lets the shared FormWizard save and submit a lead. Drafts merge by (type, name) on the server,
 * so each step's save only replaces that step's values.
 */
export function leadWizardBackend(leadId: string, templates: FormTemplate[]): WizardBackend {
  // Documents are not saved with the other values. The server stores each file on its upload and refuses a save
  // that changes the document list, so the document property is left out here.
  const withoutDocuments = (properties: ApplicationProperty[]) =>
    properties.filter((property) => property.type !== "DocumentProperty");
  return {
    // Partners see draft values as they are entered, so the review page asks for consent.
    requiresDataSharingConsent: true,
    documentStorage: {
      upload: (file, documentType, signal) => leadService.uploadDocument(leadId, documentType, file, signal),
      remove: (fileId) => leadService.removeDocument(leadId, fileId),
      attach: (document, documentType) => leadService.attachDocument(leadId, documentType, document),
    },
    async saveDraft(draft: DraftApplication, stepTemplates: FormTemplate[]) {
      const properties = withoutDocuments(formDataToApplicationProperties(draft.formData, stepTemplates));
      if (properties.length > 0) {
        await leadService.saveProperties(leadId, properties);
      }
      return draft;
    },
    async submitApplication(draft: DraftApplication) {
      const properties = withoutDocuments(formDataToApplicationProperties(draft.formData, templates));
      if (properties.length > 0) {
        await leadService.saveProperties(leadId, properties);
      }
      await leadService.submit(leadId);
      return draft;
    },
  };
}

/** Business loan lead open in this tab. Cleared on submit so the next "Get started" creates a new application. */
export const BUSINESS_LOAN_LEAD_STORAGE_KEY = "apply-for-loan:business_loan_customer:lead-id";

/** Forgets the business loan lead in this tab after it is submitted. */
export function forgetBusinessLoanLead(): void {
  try {
    sessionStorage.removeItem(BUSINESS_LOAN_LEAD_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode). Nothing to clear.
  }
}

const PENDING_INVITE_KEY = "pendingLeadInvite";

/**
 * Keeps an invite token across sign-in or registration. sessionStorage is per tab and cleared
 * when the tab closes. The token is single-use and expires, so keeping it briefly is acceptable.
 */
export function rememberPendingInvite(token: string): void {
  try {
    sessionStorage.setItem(PENDING_INVITE_KEY, token);
  } catch {
    // Storage can be unavailable (private mode). The user can open the link again.
  }
}

/** Reads the stored invite token without clearing it. */
export function peekPendingInvite(): string | null {
  try {
    return sessionStorage.getItem(PENDING_INVITE_KEY);
  } catch {
    return null;
  }
}

const PENDING_PROGRAM_KEY = "pendingProgramLink";

/** Keeps a program share link across sign-in or registration, for this browser tab. */
export function rememberPendingProgramLink(token: string): void {
  try {
    sessionStorage.setItem(PENDING_PROGRAM_KEY, token);
  } catch {
    // Storage unavailable. The visitor can open the link again.
  }
}

export function peekPendingProgramLink(): string | null {
  try {
    return sessionStorage.getItem(PENDING_PROGRAM_KEY);
  } catch {
    return null;
  }
}

export function forgetPendingProgramLink(): void {
  try {
    sessionStorage.removeItem(PENDING_PROGRAM_KEY);
  } catch {
    // Nothing to clear.
  }
}

export function forgetPendingInvite(): void {
  try {
    sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    // Storage unavailable. Nothing to clear.
  }
}

export function takePendingInvite(): string | null {
  try {
    const token = sessionStorage.getItem(PENDING_INVITE_KEY);
    sessionStorage.removeItem(PENDING_INVITE_KEY);
    return token;
  } catch {
    return null;
  }
}
