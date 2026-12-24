import type { SharePurposeCode } from "../types";

/** Reasons offered when sharing a document. The codes match the backend SharePurpose enum. */
export const SHARE_PURPOSES: { value: SharePurposeCode; label: string }[] = [
  { value: "LOAN_REVIEW", label: "Loan eligibility review" },
  { value: "TAX_SUPPORT", label: "Tax filing support" },
  { value: "ADDRESS_CHECK", label: "Address verification" },
  { value: "BANK_ANALYSIS", label: "Bank statement analysis" },
];

export function sharePurposeLabel(value?: SharePurposeCode | null): string {
  return SHARE_PURPOSES.find((purpose) => purpose.value === value)?.label ?? "Not recorded";
}

export const EXPIRY_PRESETS = [
  { value: "1", label: "1 day" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
] as const;

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const ALLOWED_EXTENSIONS = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "csv",
] as const;

export const ACCEPT_ATTRIBUTE = ALLOWED_EXTENSIONS.map((extension) => `.${extension}`).join(",");

/** Human-readable upload rule, e.g. "PDF, JPG, … · up to 25 MB per file". Built from the same list the uploader accepts. */
export const UPLOAD_RULE_TEXT = `${ALLOWED_EXTENSIONS.map((extension) => extension.toUpperCase()).join(", ")} · up to ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB per file`;

export const DOCUMENT_DIALOG_CLASS =
  "max-h-[min(90vh,840px)] w-[calc(100%-1.5rem)] max-w-lg gap-6 overflow-y-auto border-slate-100 p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] sm:w-full sm:p-8";
