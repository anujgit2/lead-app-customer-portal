import { isAxiosError } from "axios";
import { apiClient } from "@/lib/axios";
import { parseApiError } from "@/lib/api-error";
import { customerStartConflict } from "@/services/customer-start";
import { sleep } from "@/lib/utils";
import { isDemoEnabled } from "@/lib/demo";
import type {
  DocumentItem,
  LoanApplication,
  ApplicationMemoStatus,
  ApplicationSummary,
  ApplicationProperty,
  LoanProduct,
  DraftApplication,
  ApplicationStatus,
  FormData,
  FormField,
  FormSection,
  FormTemplate,
  StoredFileReference,
} from "@/types";
import { MOCK_APPLICATIONS, MOCK_SUMMARY, LOAN_FORM_TEMPLATES } from "./mock-data";
import { fetchTenantPrograms, programService } from "./program.service";
import { isStoredFileReference, triggerDownload } from "./file-storage.service";
import { getTypes } from "@/features/documents/api/documentsApi";
import { newIdempotencyKey, validateUploadFile } from "@/features/documents/utils/upload";
import { normalizeAddressValue } from "@/utils/address-field";
import { normalizeGroupValue } from "@/utils/group-field";
import { findCompanyName } from "@/utils/form-data-lookup";
import {
  assignDeep,
  fieldPayloadSegments,
  getByPath,
  setByPath,
} from "@/utils/field-path";
import {
  applyWireTransformInbound,
  applyWireTransformOutbound,
} from "@/utils/field-transform";
import { normalizeApplicationFormData } from "@/utils/prefill-mapper";
import { consentValueForForm, shouldPersistConsent, toClientConsentValue } from "@/utils/consent";
import type { PortalDocument } from "@/features/documents/types";

function toCamelCase(value: string): string {
  return value.toLowerCase().replace(/[_-]+([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeFieldValue(
  field: FormField,
  value: unknown,
  direction: "in" | "out" = "out"
): unknown {
  if (field.type === "consent") {
    const version = field.consent?.version;
    return direction === "in"
      ? consentValueForForm(value, version)
      : toClientConsentValue(value, version);
  }
  if (value === undefined || value === null || value === "") return undefined;

  switch (field.type) {
    case "number":
    case "currency":
    case "percentage": {
      const num = typeof value === "number" ? value : Number(value);
      return Number.isFinite(num) ? num : undefined;
    }
    case "checkbox":
      return Boolean(value);
    case "json":
      if (typeof value !== "string") return value;
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    case "file":
    case "document": {
      if (!Array.isArray(value)) return undefined;
      const documentType = field.documentType ?? field.name;
      const files = value
        .map((item) => (isPlainObject(item) ? { ...item, type: documentType } : item))
        .filter(isStoredFileReference);
      return files.length > 0 ? files : undefined;
    }
    case "multiselect": {
      if (!Array.isArray(value)) return undefined;
      const items = value.filter((item): item is string => typeof item === "string" && item.length > 0);
      return items.length > 0 ? items : undefined;
    }
    case "address":
      return normalizeAddressValue(value);
    case "group":
      return normalizeGroupValue(field, value, direction, (sub, item) =>
        direction === "out"
          ? applyWireTransformOutbound(sub, normalizeFieldValue(sub, item, "out"))
          : normalizeFieldValue(sub, applyWireTransformInbound(sub, item), "in")
      );
    default: {
      if (typeof value === "string") {
        const trimmed = field.inputFormat?.trim ? value.trim() : value;
        return trimmed === "" ? undefined : trimmed;
      }
      return value;
    }
  }
}

function sectionPathContext(
  template: FormTemplate,
  section: FormSection
) {
  return {
    propertyName: template.propertyName,
    payloadKey: sectionPayloadKey(section),
    insideRepeatableSection: !!section.repeatable,
  };
}

function buildSectionValue(
  template: FormTemplate,
  section: FormSection,
  data: unknown,
  templateData?: unknown,
  wizardData?: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!isPlainObject(data)) return result;
  const context = sectionPathContext(template, section);
  const formScope = isPlainObject(templateData) ? templateData : undefined;
  for (const field of section.fields) {
    if (field.type === "consent" && !shouldPersistConsent(field, data, formScope, wizardData)) continue;
    const value = applyWireTransformOutbound(
      field,
      normalizeFieldValue(field, data[field.name], "out")
    );
    if (value === undefined) continue;
    setByPath(result, fieldPayloadSegments(field, context), value);
  }
  return result;
}

function parseSectionValue(
  template: FormTemplate,
  section: FormSection,
  data: unknown
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!isPlainObject(data)) return result;
  const context = sectionPathContext(template, section);
  for (const field of section.fields) {
    const fromPath = getByPath(data, fieldPayloadSegments(field, context));
    const raw = fromPath !== undefined ? fromPath : data[field.name];
    const value = normalizeFieldValue(field, applyWireTransformInbound(field, raw), "in");
    if (value !== undefined) result[field.name] = value;
  }
  return result;
}

function isDocumentTemplate(template: FormTemplate): boolean {
  return template.propertyType === "DocumentProperty";
}

/**
 * Non-repeatable forms whose backend property still stores `value` as a list.
 * The wizard keeps a single object; save wraps it as one element.
 */
const LIST_VALUED_PROPERTY_TYPES = new Set(["ConsentProperty"]);

function sendsValueAsArray(template: FormTemplate): boolean {
  return !!template.propertyType && LIST_VALUED_PROPERTY_TYPES.has(template.propertyType);
}

function forEachDocumentField(
  template: FormTemplate,
  data: unknown,
  visit: (field: FormField, value: unknown) => void
) {
  const instances = template.repeatable
    ? Array.isArray(data)
      ? data
      : data == null
        ? []
        : [data]
    : [data];

  for (const instance of instances) {
    if (!isPlainObject(instance)) continue;
    for (const section of template.sections) {
      const sectionData = instance[section.code];
      const rows = section.repeatable
        ? Array.isArray(sectionData)
          ? sectionData
          : []
        : [sectionData];
      for (const row of rows) {
        if (!isPlainObject(row)) continue;
        for (const field of section.fields) {
          if (field.type !== "file" && field.type !== "document") continue;
          visit(field, row[field.name]);
        }
      }
    }
  }
}

/** Document entry sent on a property save. `uploadedAt` is set by the backend, never by the client. */
type DocumentEntryRequest = Omit<StoredFileReference, "uploadedAt">;

function toDocumentFile(file: StoredFileReference): DocumentEntryRequest {
  return {
    id: file.id,
    fileName: file.fileName,
    contentType: file.contentType,
    status: "AVAILABLE",
    meta: {
      folderId: file.meta.folderId,
      sizeBytes: file.meta.sizeBytes,
      checksum: file.meta.checksum,
      ownerId: file.meta.ownerId,
    },
    type: file.type,
  };
}

/** Flattens every uploaded slot into the DocumentProperty `value` array. */
function collectDocumentFiles(template: FormTemplate, data: unknown): DocumentEntryRequest[] {
  const files: DocumentEntryRequest[] = [];
  forEachDocumentField(template, data, (field, value) => {
    if (!Array.isArray(value)) return;
    const documentType = field.documentType ?? field.name;
    for (const item of value) {
      const stamped = isPlainObject(item) ? { ...item, type: documentType } : item;
      if (isStoredFileReference(stamped)) files.push(toDocumentFile(stamped));
    }
  });
  return files;
}

/**
 * Lead document entries carry `ownerId` and `sizeBytes` in `meta`, but not `folderId` or `checksum`. Those two
 * are filled with their empty values so the entry still shows on the page.
 */
function withStoredFileMetaDefaults(value: unknown): unknown {
  if (!isPlainObject(value) || !isPlainObject(value.meta)) return value;
  const meta = value.meta;
  return {
    ...value,
    meta: {
      ...meta,
      folderId: meta.folderId === undefined ? null : meta.folderId,
      checksum: typeof meta.checksum === "string" ? meta.checksum : "",
    },
  };
}

function documentFilesToFormData(template: FormTemplate, files: StoredFileReference[]): unknown {
  const byType = new Map<string, StoredFileReference[]>();
  for (const file of files) {
    const list = byType.get(file.type) ?? [];
    list.push(file);
    byType.set(file.type, list);
  }

  const instance: Record<string, unknown> = {};
  for (const section of template.sections) {
    const fields: Record<string, StoredFileReference[]> = {};
    for (const field of section.fields) {
      if (field.type !== "file" && field.type !== "document") continue;
      const matched = byType.get(field.documentType ?? field.name);
      if (matched && matched.length > 0) fields[field.name] = matched;
    }
    if (Object.keys(fields).length === 0) continue;
    instance[section.code] = section.repeatable ? [fields] : fields;
  }

  if (Object.keys(instance).length === 0) return undefined;
  return template.repeatable ? [instance] : instance;
}

function sectionPayloadKey(section: FormSection): string {
  return section.payloadKey ?? toCamelCase(section.code);
}

/**
 * Non-repeatable section fields are merged into the property value.
 * A field's template `path` nests or renames it (e.g. `businessFinancial.annualRevenue`).
 * Repeatable sections are nested under `payloadKey` (or the camelCased code):
 * as a single object when `maxInstances` is 1, otherwise as an array.
 */
function buildTemplateValue(
  template: FormTemplate,
  data: unknown,
  wizardData?: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!isPlainObject(data)) return result;

  for (const section of template.sections) {
    const sectionData = data[section.code];
    if (section.repeatable) {
      const items = (Array.isArray(sectionData) ? sectionData : [])
        .map((item) => buildSectionValue(template, section, item, data, wizardData))
        .filter((item) => Object.keys(item).length > 0);
      if (items.length === 0) continue;
      const key = sectionPayloadKey(section);
      result[key] = section.maxInstances === 1 ? items[0] : items;
    } else {
      assignDeep(result, buildSectionValue(template, section, sectionData, data, wizardData));
    }
  }
  return result;
}

function findTemplateProperty(
  properties: ApplicationProperty[],
  template: FormTemplate,
  used: Set<number>
): number {
  return properties.findIndex((property, index) => {
    if (used.has(index)) return false;
    if (template.propertyType && template.propertyName) {
      return property.type === template.propertyType && property.name === template.propertyName;
    }
    if (template.propertyType) return property.type === template.propertyType;
    if (template.propertyName) return property.name === template.propertyName;
    return false;
  });
}

/** Inverse of `buildTemplateValue`: splits a property value back into section-keyed form state. */
function propertyValueToTemplateData(
  template: FormTemplate,
  value: unknown
): Record<string, unknown> {
  if (!isPlainObject(value)) return {};
  const result: Record<string, unknown> = {};

  for (const section of template.sections) {
    if (section.repeatable) {
      const raw = value[sectionPayloadKey(section)];
      const items = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
      const mapped = items
        .map((item) => parseSectionValue(template, section, item))
        .filter((item) => Object.keys(item).length > 0);
      if (mapped.length > 0) result[section.code] = mapped;
    } else {
      const fields = parseSectionValue(template, section, value);
      if (Object.keys(fields).length > 0) result[section.code] = fields;
    }
  }

  return result;
}

/**
 * Rebuilds wizard form state from the `properties` array returned by GET /api/applications/:id.
 * This is the inverse of `formDataToApplicationProperties`.
 */
export function propertiesToFormData(
  properties: ApplicationProperty[] | undefined,
  templates: FormTemplate[]
): FormData {
  const formData: Record<string, unknown> = {};
  if (!properties?.length) return formData as FormData;

  const used = new Set<number>();
  for (const template of templates) {
    const index = findTemplateProperty(properties, template, used);
    if (index < 0) continue;
    used.add(index);

    const value = properties[index].value;
    if (value == null) continue;

    if (isDocumentTemplate(template)) {
      const files = (Array.isArray(value) ? value : [value])
        .map(withStoredFileMetaDefaults)
        .filter(isStoredFileReference);
      const mapped = documentFilesToFormData(template, files);
      if (mapped !== undefined) formData[template.code] = mapped;
      continue;
    }

    if (template.repeatable) {
      const instances = (Array.isArray(value) ? value : [value])
        .map((instance) => propertyValueToTemplateData(template, instance))
        .filter((instance) => Object.keys(instance).length > 0);
      if (instances.length > 0) formData[template.code] = instances;
    } else {
      const source = Array.isArray(value) ? value[0] : value;
      const mapped = propertyValueToTemplateData(template, source);
      if (Object.keys(mapped).length > 0) formData[template.code] = mapped;
    }
  }

  return formData as FormData;
}

/** Prefers API `properties` (the saved draft) and falls back to any nested `formData`. */
export function resolveApplicationFormData(
  application: Pick<LoanApplication, "formData" | "properties">,
  product?: Pick<LoanProduct, "templates">
): FormData {
  const fromProperties = propertiesToFormData(
    application.properties,
    product?.templates ?? []
  );
  const saved = application.formData;
  const hasSaved = !!saved && Object.keys(saved).length > 0;
  const savedIsTemplateShaped =
    hasSaved && !!product?.templates.some((template) => template.code in saved);

  if (savedIsTemplateShaped) {
    return { ...fromProperties, ...saved } as FormData;
  }
  if (Object.keys(fromProperties).length > 0) {
    return fromProperties;
  }
  return normalizeApplicationFormData(saved, product);
}

function readLoanAmount(
  formData: Record<string, unknown>,
  properties?: ApplicationProperty[]
): number {
  const loanRequest = formData.loan_request;
  const loanTerms =
    isPlainObject(loanRequest) && isPlainObject(loanRequest.loan_terms)
      ? loanRequest.loan_terms
      : undefined;
  if (loanTerms && "loanAmount" in loanTerms) {
    const amount = Number(loanTerms.loanAmount);
    if (Number.isFinite(amount) && amount > 0) return amount;
  }

  for (const property of properties ?? []) {
    const values = Array.isArray(property.value) ? property.value : [property.value];
    for (const value of values) {
      if (!isPlainObject(value) || !("loanAmount" in value)) continue;
      const amount = Number(value.loanAmount);
      if (Number.isFinite(amount) && amount > 0) return amount;
    }
  }
  return 0;
}

export function formDataToApplicationProperties(
  formData: Record<string, unknown>,
  templates: FormTemplate[]
): ApplicationProperty[] {
  const properties: ApplicationProperty[] = [];

  for (const template of templates) {
    const data = formData[template.code];
    if (data === undefined) continue;
    if (!template.propertyType || !template.propertyName) {
      console.warn(`[applicationService] Template "${template.code}" has no backend property type; skipped.`);
      continue;
    }

    if (isDocumentTemplate(template)) {
      properties.push({
        type: template.propertyType,
        name: template.propertyName,
        access: {},
        value: collectDocumentFiles(template, data),
      });
      continue;
    }

    let value: unknown;
    if (template.repeatable) {
      const instances = (Array.isArray(data) ? data : [data])
        .map((instance) => buildTemplateValue(template, instance, formData))
        .filter((instance) => Object.keys(instance).length > 0);
      if (instances.length === 0) continue;
      value = instances;
    } else {
      const single = buildTemplateValue(template, data, formData);
      if (Object.keys(single).length === 0) continue;
      value = sendsValueAsArray(template) ? [single] : single;
    }

    properties.push({
      type: template.propertyType,
      name: template.propertyName,
      access: {},
      value,
    });
  }

  return properties;
}

interface BackendApplication {
  id: string;
  version?: number;
  programId: string;
  programCode?: string;
  programName?: string;
  displayName?: string;
  name?: string;
  program?: {
    id?: string;
    programCode?: string;
    code?: string;
    name?: string;
    displayName?: string;
  };
  formDefinitionId: string;
  applicationNumber: string;
  formData?: Record<string, unknown>;
  properties?: ApplicationProperty[];
  status: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  tenantId?: string;
  customerProfileId?: string;
  customerProfileVersionNo?: number;
  memoFileId?: string | null;
  memoStatus?: string | null;
  memoGeneratedAt?: string | null;
}

function mapMemoStatus(status: string | null | undefined): ApplicationMemoStatus | undefined {
  const normalized = status?.toUpperCase();
  return normalized === "PENDING" || normalized === "GENERATED" || normalized === "FAILED"
    ? normalized
    : undefined;
}

/** Blob requests return error bodies as a Blob, which hides `{ message }` from `parseApiError`. */
async function decodeBlobError(error: unknown): Promise<never> {
  if (isAxiosError(error) && error.response?.data instanceof Blob) {
    try {
      error.response.data = JSON.parse(await error.response.data.text());
    } catch {
      // Error body was not JSON.
    }
  }
  throw error;
}

function memoFileName(header: unknown, fallback: string): string {
  if (typeof header !== "string") return fallback;
  const encoded = /filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;]+)/i.exec(header);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // Fall through to the plain filename.
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain?.[1]?.trim() || fallback;
}

function mapStatus(status: string): ApplicationStatus {
  const normalized = status.toLowerCase();
  // SANCTIONED is what the partner sets; the customer sees it as approved.
  if (normalized === "sanctioned") return "approved";
  const valid: ApplicationStatus[] = [
    "draft",
    "submitted",
    "under_review",
    "approved",
    "rejected",
    "disbursed",
    "info_requested",
  ];
  return valid.includes(normalized as ApplicationStatus)
    ? (normalized as ApplicationStatus)
    : "draft";
}


function asProgramName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function humanizeProgramCode(code?: string): string | undefined {
  if (!code) return undefined;
  const label = code
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  return label.length > 0 ? label : undefined;
}

function resolveLoanType(app: BackendApplication, fallback?: string): string {
  return (
    asProgramName(app.program?.displayName) ||
    asProgramName(app.program?.name) ||
    asProgramName(app.programName) ||
    asProgramName(app.displayName) ||
    asProgramName(fallback) ||
    humanizeProgramCode(app.programCode ?? app.program?.programCode ?? app.program?.code) ||
    "Loan"
  );
}

function mapApplication(app: BackendApplication, loanType?: string): LoanApplication {
  const formData = app.formData ?? {};
  const programCode =
    app.programCode ??
    app.program?.programCode ??
    app.program?.code;

  const programName = resolveLoanType(app, loanType);
  // The business name is the company on the application's forms. A converted application keeps it in its properties.
  const companyName = findCompanyName(formData) ?? findCompanyName(app.properties) ?? undefined;
  return {
    id: app.id,
    version: typeof app.version === "number" ? app.version : undefined,
    applicationNumber: app.applicationNumber,
    loanType: programName,
    programName,
    companyName,
    loanAmount: readLoanAmount(formData, app.properties),
    status: mapStatus(app.status),
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    submittedAt: app.submittedAt,
    userId: "",
    formData,
    properties: app.properties,
    programId: app.programId ?? app.program?.id,
    programCode,
    ...(typeof app.customerProfileId === "string" && app.customerProfileId
      ? { customerProfileId: app.customerProfileId }
      : {}),
    ...(typeof app.customerProfileVersionNo === "number" && Number.isFinite(app.customerProfileVersionNo)
      ? { customerProfileVersionNo: app.customerProfileVersionNo }
      : {}),
    ...(typeof app.memoFileId === "string" && app.memoFileId ? { memoFileId: app.memoFileId } : {}),
    ...(mapMemoStatus(app.memoStatus) ? { memoStatus: mapMemoStatus(app.memoStatus) } : {}),
    ...(typeof app.memoGeneratedAt === "string" && app.memoGeneratedAt
      ? { memoGeneratedAt: app.memoGeneratedAt }
      : {}),
  };
}

export async function programNameCatalog(): Promise<Map<string, string>> {
  try {
    const programs = await fetchTenantPrograms();
    const catalog = new Map<string, string>();
    for (const program of programs) {
      const name = program.displayName || program.name;
      if (!name) continue;
      if (program.id) catalog.set(program.id, name);
      if (program.programCode) catalog.set(program.programCode.toLowerCase(), name);
    }
    return catalog;
  } catch {
    return new Map();
  }
}

function catalogLoanType(app: BackendApplication, catalog: Map<string, string>): string | undefined {
  const code = app.programCode ?? app.program?.programCode ?? app.program?.code;
  return (
    (app.programId ? catalog.get(app.programId) : undefined) ||
    (app.program?.id ? catalog.get(app.program.id) : undefined) ||
    (code ? catalog.get(code.toLowerCase()) : undefined)
  );
}

function shouldUseMockFallback(error: unknown): boolean {
  if (!isDemoEnabled()) return false;
  const apiError = parseApiError(error);
  return !apiError.status || apiError.status >= 500 || apiError.status === 0;
}


/** Links a dashboard document version to a requested item on the application. */
async function attachRequestedDocument(
  applicationId: string,
  item: DocumentItem,
  documentId: string,
  versionNo: number,
  expectedVersion?: number,
): Promise<void> {
  try {
    await apiClient.post(
      `/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(item.id)}/upload`,
      { documentId, versionNo, expectedVersion },
    );
  } catch (error) {
    throw parseApiError(error);
  }
}

/** The catalogue category and sub-category for a requested document code. Unknown codes go to Other. */
async function requestedDocumentType(code: string): Promise<{ category: string; code: string }> {
  const match = (await getTypes()).find((type) => type.code === code);
  return match ? { category: match.category, code: match.code } : { category: "OTHER", code: "SUPPORTING_DOCUMENT" };
}

/**
 * Links a dashboard document version to one of the application's draft document slots. The server keeps the
 * reference only; no file is copied.
 */
async function attachDraftVersion(
  applicationId: string,
  documentType: string,
  documentId: string,
  versionNo: number,
): Promise<Omit<StoredFileReference, "type">> {
  let data: {
    id: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    uploadedAt: string;
    meta?: { ownerId?: string };
  };
  try {
    ({ data } = await apiClient.post(`/api/applications/${encodeURIComponent(applicationId)}/documents/attach`, {
      documentType,
      documentId,
      versionNo,
    }));
  } catch (error) {
    throw parseApiError(error);
  }
  return {
    id: data.id,
    fileName: data.fileName,
    contentType: data.contentType,
    status: "AVAILABLE",
    uploadedAt: data.uploadedAt,
    meta: { folderId: null, sizeBytes: data.sizeBytes, checksum: "", ownerId: data.meta?.ownerId ?? "" },
  };
}

export const applicationService = {
  async getApplications(): Promise<LoanApplication[]> {
    try {
      const { data } = await apiClient.get<
        | BackendApplication[]
        | { applications?: BackendApplication[]; items?: BackendApplication[]; content?: BackendApplication[] }
      >("/api/applications");
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.applications)
          ? data.applications
          : Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data?.content)
              ? data.content
              : [];
      const catalog = await programNameCatalog();
      return list.map((app) => mapApplication(app, catalogLoanType(app, catalog)));
    } catch (error) {
      if (shouldUseMockFallback(error)) {
        await sleep(300);
        return MOCK_APPLICATIONS;
      }
      throw parseApiError(error);
    }
  },

  async getApplication(id: string): Promise<LoanApplication> {
    try {
      const { data } = await apiClient.get<BackendApplication>(`/api/applications/${id}`);
      const catalog = await programNameCatalog();
      return mapApplication(data, catalogLoanType(data, catalog));
    } catch (error) {
      if (shouldUseMockFallback(error)) {
        await sleep(300);
        const app = MOCK_APPLICATIONS.find((a) => a.id === id);
        if (!app) throw { message: "Application not found", status: 404 };
        return app;
      }
      throw parseApiError(error);
    }
  },

  /**
   * Uploads the file for a document the partner asked for, or uploads it again after a rejection. The file is stored on
   * the customer's document dashboard first, then that version is linked to the requested entry.
   */
  async uploadRequestedDocument(applicationId: string, item: DocumentItem, file: File, expectedVersion?: number): Promise<void> {
    const problem = validateUploadFile(file);
    if (problem) throw new Error(problem);
    const type = await requestedDocumentType(item.type);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", type.category);
    formData.append("subcategory", type.code);
    let stored: { documentId: string; versionNo: number };
    try {
      const { data } = await apiClient.post<{ documentId: string; versionNo: number }>("/api/documents", formData, {
        headers: { "Idempotency-Key": newIdempotencyKey() },
        timeout: 120_000,
        transformRequest: [
          (body: FormData, headers) => {
            if (headers && typeof headers.delete === "function") headers.delete("Content-Type");
            return body;
          },
        ],
      });
      stored = data;
    } catch (error) {
      throw parseApiError(error);
    }
    await attachRequestedDocument(applicationId, item, stored.documentId, stored.versionNo, expectedVersion);
  },

  /**
   * Attaches a document already on the customer's dashboard to one of the draft's document slots. Nothing is uploaded
   * again: the draft keeps a link to the dashboard file.
   */
  async attachDraftDocument(
    applicationId: string,
    documentType: string,
    document: PortalDocument,
  ): Promise<Omit<StoredFileReference, "type">> {
    return attachDraftVersion(applicationId, documentType, document.id, document.latestVersion);
  },

  /**
   * Stores a file on the customer's documents dashboard, then links that version to one of the draft's document slots.
   * The draft keeps only the reference; the file itself lives on the dashboard.
   */
  async uploadDraftDocument(
    applicationId: string,
    documentType: string,
    file: File,
    signal?: AbortSignal,
  ): Promise<Omit<StoredFileReference, "type">> {
    const problem = validateUploadFile(file);
    if (problem) throw new Error(problem);
    const type = await requestedDocumentType(documentType);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", type.category);
    formData.append("subcategory", type.code);
    let stored: { documentId: string; versionNo: number };
    try {
      const { data } = await apiClient.post<{ documentId: string; versionNo: number }>("/api/documents", formData, {
        headers: { "Idempotency-Key": newIdempotencyKey() },
        timeout: 120_000,
        signal,
        transformRequest: [
          (body: FormData, headers) => {
            if (headers && typeof headers.delete === "function") headers.delete("Content-Type");
            return body;
          },
        ],
      });
      stored = data;
    } catch (error) {
      throw parseApiError(error);
    }
    return attachDraftVersion(applicationId, documentType, stored.documentId, stored.versionNo);
  },

  /** Attaches a version already on the customer's dashboard to a requested item. No file is uploaded again. */
  async linkRequestedDocument(
    applicationId: string,
    item: DocumentItem,
    documentId: string,
    versionNo: number,
    expectedVersion?: number,
  ): Promise<void> {
    await attachRequestedDocument(applicationId, item, documentId, versionNo, expectedVersion);
  },

  /** Every document on the application that this customer may see: their uploads, lead files and open requests. */
  async listDocuments(applicationId: string): Promise<DocumentItem[]> {
    try {
      const { data } = await apiClient.get<DocumentItem[]>(
        `/api/applications/${encodeURIComponent(applicationId)}/documents`,
      );
      return data;
    } catch (error) {
      throw parseApiError(error);
    }
  },

  /** Downloads one document the customer may see, or opens it in a new tab with mode "view". */
  async openDocument(applicationId: string, item: DocumentItem, mode: "download" | "view" = "download"): Promise<void> {
    // Open the tab first, inside the click, so the browser does not block it as a popup.
    const tab = mode === "view" ? window.open("", "_blank") : null;
    try {
      const { data } = await apiClient.get<Blob>(
        `/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(item.id)}/content`,
        { responseType: "blob" },
      );
      if (tab) {
        tab.location.href = URL.createObjectURL(data);
      } else {
        triggerDownload(data, item.fileName ?? "document");
      }
    } catch (error) {
      tab?.close();
      throw parseApiError(error);
    }
  },

  async getSummary(): Promise<ApplicationSummary> {
    try {
      const apps = await this.getApplications();
      return {
        draft: apps.filter((a) => a.status === "draft").length,
        submitted: apps.filter((a) => a.status === "submitted").length,
        approved: apps.filter((a) => a.status === "approved").length,
        rejected: apps.filter((a) => a.status === "rejected").length,
        total: apps.length,
      };
    } catch (error) {
      if (shouldUseMockFallback(error)) {
        await sleep(300);
        return MOCK_SUMMARY;
      }
      throw parseApiError(error);
    }
  },

  async getLoanProducts(): Promise<LoanProduct[]> {
    try {
      const product = await programService.getDefaultProgramWithTemplates();
      return [product];
    } catch (error) {
      if (shouldUseMockFallback(error)) {
        await sleep(300);
        return [LOAN_FORM_TEMPLATES];
      }
      throw parseApiError(error);
    }
  },

  async getLoanProductByProgramId(programId: string): Promise<LoanProduct> {
    const product = await programService.getProgramConfig(programId);
    // The wizard shows the forms of the application phase. Every form stays in viewTemplates for the read-only view.
    const inPhase = (template: FormTemplate) => !template.phases || template.phases.includes("APPLICATION");
    return {
      ...product,
      templates: product.templates.filter(inPhase),
      viewTemplates: product.templates,
    };
  },

  async getLoanProduct(code: string): Promise<LoanProduct> {
    try {
      const products = await this.getLoanProducts();
      const product = products.find((p) => p.code === code);
      if (!product) throw { message: "Product not found", status: 404 };
      return product;
    } catch (error) {
      if (shouldUseMockFallback(error)) {
        if (code === LOAN_FORM_TEMPLATES.code) return LOAN_FORM_TEMPLATES;
        throw { message: "Product not found", status: 404 };
      }
      throw parseApiError(error);
    }
  },

  /**
   * Creates the customer's application for a loan. If one is already ongoing, this throws an
   * OngoingApplicationError, and the caller asks whether to continue it. Passing createNew starts a new one.
   * The ongoing-application limit can throw an ApplicationLimitError.
   */
  async createApplication(
    programCodeOrId?: string,
    profile?: { customerProfileId?: string; createNew?: boolean }
  ): Promise<LoanApplication> {
    try {
      const program = await programService.resolveProgram(programCodeOrId);
      const customerProfileId = profile?.customerProfileId?.trim();
      const params: Record<string, string> = {};
      if (customerProfileId) params.customerProfileId = customerProfileId;
      if (profile?.createNew) params.createNew = "true";
      const { data } = await apiClient.post<BackendApplication>(
        `/api/applications/${encodeURIComponent(program.id)}`,
        undefined,
        Object.keys(params).length > 0 ? { params } : undefined
      );
      const mapped = mapApplication(data, program.displayName || program.name);
      return {
        ...mapped,
        programId: mapped.programId || program.id,
        programCode: mapped.programCode || program.programCode,
      };
    } catch (error) {
      const conflict = customerStartConflict(error);
      if (conflict) throw conflict;
      throw parseApiError(error);
    }
  },

  async attachProfile(applicationId: string, slot: string, profileId: string): Promise<void> {
    try {
      await apiClient.post(`/api/applications/${encodeURIComponent(applicationId)}/profiles`, {
        slot,
        profileId,
      });
    } catch (error) {
      throw parseApiError(error);
    }
  },

  async saveDraft(
    draft: Omit<DraftApplication, "applicationId"> & { applicationId?: string },
    templates: FormTemplate[]
  ): Promise<DraftApplication> {
    const applicationId = draft.applicationId;
    if (!applicationId) {
      throw { message: "Application ID is required to save draft", status: 400 };
    }

    try {
      const properties = formDataToApplicationProperties(draft.formData, templates);
      if (properties.length > 0) {
        await apiClient.patch(`/api/applications/${applicationId}`, properties);
      }
      return {
        ...draft,
        applicationId,
        lastSavedAt: new Date().toISOString(),
      };
    } catch (error) {
      const apiError = parseApiError(error);
      if (apiError.errors) {
        throw apiError;
      }
      if (shouldUseMockFallback(error)) {
        await sleep(300);
        return {
          ...draft,
          applicationId,
          lastSavedAt: new Date().toISOString(),
        };
      }
      throw apiError;
    }
  },

  async getDraft(applicationId: string): Promise<DraftApplication | null> {
    try {
      const app = await this.getApplication(applicationId);
      if (app.status !== "draft") return null;

      const product = app.programCode || app.programId
        ? await this.getLoanProductByProgramId(app.programCode || app.programId!)
        : (await this.getLoanProducts())[0];

      return {
        applicationId: app.id,
        productCode: product.code,
        currentStep: 0,
        formData: resolveApplicationFormData(app, product),
        stepStatuses: product.templates.map((t) => ({
          templateCode: t.code,
          completed: false,
          valid: false,
          touched: false,
        })),
        lastSavedAt: app.updatedAt,
        programId: app.programId,
      };
    } catch {
      return null;
    }
  },

  /** Each step is PATCHed on Continue, so submit only transitions the application's status. */
  async submitApplication(draft: DraftApplication): Promise<LoanApplication> {
    const applicationId = draft.applicationId;
    if (!applicationId) {
      throw { message: "Application ID is required to submit", status: 400 };
    }

    try {
      const { data } = await apiClient.post<BackendApplication>(
        `/api/applications/${applicationId}/submit`
      );
      const product = draft.programId
        ? await this.getLoanProductByProgramId(draft.programId)
        : (await this.getLoanProducts())[0];
      return mapApplication(data, product.name);
    } catch (error) {
      throw parseApiError(error);
    }
  },

  /** Rejected for drafts: "Memo is generated only after the application is submitted". */
  async regenerateMemo(applicationId: string): Promise<LoanApplication> {
    try {
      const { data } = await apiClient.post<BackendApplication>(
        `/api/applications/${encodeURIComponent(applicationId)}/memo/regenerate`,
        undefined,
        { timeout: 120_000 }
      );
      const catalog = await programNameCatalog();
      return mapApplication(data, catalogLoanType(data, catalog));
    } catch (error) {
      throw parseApiError(error);
    }
  },

  /** 404 when the application doesn't exist or no memo has been generated yet. */
  async downloadMemo(applicationId: string): Promise<{ blob: Blob; fileName: string }> {
    try {
      const response = await apiClient
        .get<Blob>(`/api/applications/${encodeURIComponent(applicationId)}/memo`, {
          responseType: "blob",
          timeout: 120_000,
        })
        .catch(decodeBlobError);
      return {
        blob: response.data,
        fileName: memoFileName(response.headers["content-disposition"], "memo.pdf"),
      };
    } catch (error) {
      throw parseApiError(error);
    }
  },
};
