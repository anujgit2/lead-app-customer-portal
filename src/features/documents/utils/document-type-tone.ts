import { documentSpecKey } from "./document-spec";

export type DocumentTypeTone = "ok" | "warn" | "bad" | "info" | "neu";

/**
 * The one place that decides which colour a document type gets, so GST_CERTIFICATE looks the same everywhere it
 * is shown. Types are grouped: identity is blue, business registration green, financial amber, the rest grey.
 * Tones match `.pill` and the status tokens in globals.css. Add a new documentType here.
 */
const GROUPS: Record<Exclude<DocumentTypeTone, "bad">, string[]> = {
  info: [
    "AADHAAR",
    "PASSPORT",
    "DRIVING_LICENSE",
    "BUSINESS_PAN",
    "OWNER_PAN",
    "INDIVIDUAL_PAN",
    "INDIVIDUAL_OVD",
    "INDIVIDUAL_PHOTO",
    "INDIVIDUAL_SIGNATURE",
  ],
  ok: [
    "GST_CERTIFICATE",
    "INCORPORATION_CERTIFICATE",
    "MOA_AOA",
    "PARTNERSHIP_DEED",
    "UDYAM_CERTIFICATE",
    "BUSINESS_LICENSE",
    "PROPRIETOR_BUSINESS_PROOF",
  ],
  warn: [
    "BANK_STATEMENT",
    "CANCELLED_CHEQUE",
    "ITR",
    "FINANCIAL_STATEMENT",
    "INDIVIDUAL_INCOME_PROOF",
    "INDIVIDUAL_LOAN_STATEMENT",
    "INDIVIDUAL_NETWORTH",
  ],
  neu: ["ADDRESS_PROOF", "INDIVIDUAL_ADDRESS_PROOF", "INDIVIDUAL_CONSENT", "OTHER"],
};

const TONE_BY_TYPE: Record<string, DocumentTypeTone> = {};
for (const [tone, codes] of Object.entries(GROUPS)) {
  for (const code of codes) TONE_BY_TYPE[documentSpecKey(code)] = tone as DocumentTypeTone;
}

export function documentTypeTone(documentType: string): DocumentTypeTone {
  return TONE_BY_TYPE[documentSpecKey(documentType)] ?? "neu";
}
