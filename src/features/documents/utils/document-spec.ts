import type { DocumentDefinition, FormTemplate } from "@/types";

/** What the lead's configuration says about one document type: its wording and upload rules. */
export interface DocumentSpec {
  documentType: string;
  label?: string;
  description?: string;
  uploadHint?: string;
  required: boolean;
  maxFileSizeMB?: number;
  maxFiles?: number;
  minFiles?: number;
  /** Lower-case extensions without a dot, e.g. ["pdf"]. Empty means the portal default. */
  allowedExtensions: string[];
  errors: Record<string, string>;
}

export type DocumentSpecs = Record<string, DocumentSpec>;

/** Document codes are compared without case or punctuation, so GST_CERTIFICATE matches gst_certificate. */
export function documentSpecKey(code: string): string {
  return code.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

function fill(text: string | undefined, vars: Record<string, number | undefined>): string | undefined {
  if (!text) return undefined;
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (vars[key] === undefined ? match : String(vars[key])));
}

/** Reads the document list out of a lead's frozen configuration. Returns {} when there is none. */
export function documentSpecsFromConfiguration(configuration: unknown): DocumentSpecs {
  if (!configuration || typeof configuration !== "object") return {};
  const record = configuration as Record<string, unknown>;
  const list = record.documents ?? record.document;
  if (!Array.isArray(list)) return {};
  const specs: DocumentSpecs = {};
  for (const item of list as DocumentDefinition[]) {
    if (!item || typeof item.documentType !== "string") continue;
    const vars = {
      maxFileSizeMB: item.upload?.maxFileSizeMB,
      maxFiles: item.upload?.maxFiles,
      minFiles: item.upload?.minFiles,
    };
    const errors: Record<string, string> = {};
    for (const [key, text] of Object.entries(item.ui?.errors ?? {})) {
      const filled = fill(text, vars);
      if (filled) errors[key] = filled;
    }
    specs[documentSpecKey(item.documentType)] = {
      documentType: item.documentType,
      label: item.ui?.label,
      description: fill(item.ui?.description, vars),
      uploadHint: fill(item.ui?.uploadHint, vars),
      required: item.required !== false,
      maxFileSizeMB: item.upload?.maxFileSizeMB,
      maxFiles: item.upload?.maxFiles,
      minFiles: item.upload?.minFiles,
      allowedExtensions: (item.upload?.allowedExtensions ?? []).map((ext) => ext.replace(/^\./, "").toLowerCase()),
      errors,
    };
  }
  return specs;
}

export function findDocumentSpec(specs: DocumentSpecs | undefined, code: string): DocumentSpec | undefined {
  return specs?.[documentSpecKey(code)];
}

/** The `accept` attribute for a spec, or the fallback when the spec lists no extensions. */
export function specAccept(spec: DocumentSpec | undefined, fallback: string): string {
  return spec && spec.allowedExtensions.length > 0 ? spec.allowedExtensions.map((ext) => `.${ext}`).join(",") : fallback;
}

/** The size and file-count rules as text: "Max 5 MB per file · Up to 1 file". Empty when the spec sets none. */
export function specLimits(spec: DocumentSpec | undefined): string {
  if (!spec) return "";
  const parts: string[] = [];
  if (spec.maxFileSizeMB) parts.push(`Max ${spec.maxFileSizeMB} MB per file`);
  const min = spec.minFiles ?? 0;
  const max = spec.maxFiles;
  const noun = (n: number) => (n === 1 ? "file" : "files");
  if (max !== undefined && min > 0 && min !== max) parts.push(`${min} to ${max} files`);
  else if (max !== undefined) parts.push(min > 0 ? `${max} ${noun(max)}` : `Up to ${max} ${noun(max)}`);
  else if (min > 0) parts.push(`At least ${min} ${noun(min)}`);
  return parts.join(" · ");
}

/** The message to show when a chosen file breaks the spec, or null when it is fine. */
export function specFileProblem(spec: DocumentSpec | undefined, file: { name: string; size: number }): string | null {
  if (!spec) return null;
  const ext = file.name.includes(".") ? (file.name.split(".").pop() ?? "").toLowerCase() : "";
  if (spec.allowedExtensions.length > 0 && !spec.allowedExtensions.includes(ext)) {
    return spec.errors.fileType ?? "This file type isn't supported";
  }
  if (spec.maxFileSizeMB && file.size > spec.maxFileSizeMB * 1024 * 1024) {
    return spec.errors.fileSize ?? `File is too large (max ${spec.maxFileSizeMB} MB)`;
  }
  return null;
}

/**
 * Document specs read from a product's mapped templates, for applications that have no lead configuration to
 * read. The document template's fields already carry the label, description, accept list and limits.
 */
export function documentSpecsFromTemplates(templates: FormTemplate[] | undefined): DocumentSpecs {
  const specs: DocumentSpecs = {};
  for (const template of templates ?? []) {
    if (template.propertyType !== "DocumentProperty") continue;
    for (const section of template.sections) {
      for (const field of section.fields) {
        if (!field.documentType) continue;
        specs[documentSpecKey(field.documentType)] = {
          documentType: field.documentType,
          label: field.label,
          description: field.helpText,
          required: field.validation?.required !== false,
          maxFileSizeMB: field.maxSize,
          maxFiles: field.maxFiles,
          minFiles: field.minFiles,
          allowedExtensions: (field.accept ?? "")
            .split(",")
            .map((ext) => ext.trim().replace(/^\./, "").toLowerCase())
            .filter((ext) => /^[a-z0-9]+$/.test(ext)),
          errors: {},
        };
      }
    }
  }
  return specs;
}
