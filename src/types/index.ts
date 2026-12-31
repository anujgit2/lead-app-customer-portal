// ─── Auth Types ────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  /** Customer-facing account number (accounts.users.account_id), null until assigned. */
  accountId?: string | null;
  tenantId?: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  email: string;
  phone: string;
  profilePictureUrl?: string | null;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  consented?: boolean;
  status?: string;
  /** When the account was created (accounts.users.created_at). */
  memberSince?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterRequest {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}

export interface AuthResponse {
  user: User;
  tokens: AuthTokens;
}

// ─── Invitation Types ──────────────────────────────────────────────────────────
export type InvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

export interface InvitationPreFilledData {
  gstin?: string;
  loanAmount?: number;
  businessPan?: string;
  companyName?: string;
  companyType?: string;
  loanPurpose?: string;
  annualRevenue?: number;
  primaryOwnerName?: string;
}

export interface InvitationDetails {
  invitedEmail: string;
  invitedPhone: string;
  status: InvitationStatus;
  expiresAt: string;
  programId?: string;
  preFilledData?: InvitationPreFilledData;
}

export interface RegisterApiRequest {
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  password: string;
  /** Present only for invitation-based signups. */
  invitationToken?: string;
  /** reCAPTCHA v2 token for self-serve signups; must be verified server side. */
  recaptchaToken?: string;
}

export interface RegisterApiResponse {
  /** Null while verification is pending. The account is created only after verification. */
  userId: string | null;
  /** Set while verification is pending. Use it for verify and resend. */
  registrationId?: string | null;
  activated: boolean;
  emailVerificationPending: boolean;
  phoneVerificationPending: boolean;
  message: string;
  accessToken: string | null;
  invitationToken?: string;
}

export interface VerifyEmailOtpRequest {
  userId: string;
  otp: string;
}

export interface ResendOtpRequest {
  userId: string;
  channel: "EMAIL" | "PHONE";
  destination: string;
}

export interface VerifyEmailOtpResponse {
  activated: boolean;
  message: string;
  verified: boolean;
  accessToken?: string | null;
}

// ─── Application Types ─────────────────────────────────────────────────────────
export type ApplicationStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "disbursed"
  | "info_requested";

/** One saved block on an application, keyed by the form template's backend type and name. */
export interface ApplicationProperty {
  type: string;
  name: string;
  access?: Record<string, unknown>;
  value: unknown;
  /** Set by the server, never sent by the portal. Who last changed this form, and everyone who has changed it. */
  meta?: {
    filledBy?: string[];
    lastEditedBy?: { actorType: string; name?: string | null; at?: string | null };
  };
}

/** A document the partner asked the customer to upload, and where it stands. */
/** One document on an application the customer may see: their upload, a lead file, or an open request. */
export interface DocumentItem {
  id: string;
  type: string;
  label: string;
  /** AVAILABLE is a file the customer sent on the lead. */
  status: "REQUESTED" | "UPLOADED" | "ACCEPTED" | "REJECTED" | "AVAILABLE";
  fileName?: string;
  uploadedAt?: string;
  rejectReason?: string;
  /** True when the customer can upload a file for this item (asked for, or sent back). */
  open: boolean;
  /** True when a file is attached, so it can be viewed. */
  hasFile: boolean;
  /** Plain-language reason the document is needed. Shown when the backend sends it. */
  description?: string;
  /** True when the document is not required to submit. Counted out of the progress bar. */
  optional?: boolean;
  /** ISO date the document stops being valid. Drives the expiry warning when sent. */
  expiresAt?: string;
}

export interface LoanApplication {
  /** The application's version. Sent back on an upload so a stale change is refused. */
  version?: number;
  /** Documents the partner asked for, with their upload state. */
  id: string;
  applicationNumber: string;
  /** The 8-character public account id; the application grid shows it as the application number. */
  accountId?: string;
  loanType: string;
  programName?: string;
  loanAmount: number;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  userId: string;
  programId?: string;
  programCode?: string;
  formData?: Record<string, unknown>;
  /** Raw property values returned by the applications API. */
  properties?: ApplicationProperty[];
  /** The customer profiles this application is linked to, with the version each was filled from. */
  profileLinks?: ProfileLink[];
  memoFileId?: string;
  memoStatus?: ApplicationMemoStatus;
  memoGeneratedAt?: string;
  /** Set for rows that are leads rather than applications: where the row opens. */
  href?: string;
  /** The company the application is for, when known. */
  companyName?: string;
  /** The partner who created the lead, when known. */
  agentName?: string;
  /** Which phase the case is in: LEAD or APPLICATION. Decides which forms the wizard shows. */
  phase?: string;
}

export type ApplicationMemoStatus = "PENDING" | "GENERATED" | "FAILED";

export interface ApplicationSummary {
  draft: number;
  submitted: number;
  approved: number;
  rejected: number;
  total: number;
}

// ─── Form Engine Types ─────────────────────────────────────────────────────────
export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "currency"
  | "percentage"
  | "email"
  | "url"
  | "tel"
  | "phone"
  | "checkbox"
  | "select"
  | "multiselect"
  | "radio"
  | "datetime"
  | "date"
  | "json"
  | "file"
  | "document"
  | "hidden"
  | "address"
  | "consent"
  | "group";

/** A schema string, or a map of locale (for example `en`, `hi`) to string. */
export type LocalizedCopy = string | Record<string, string>;

export type ConsentCapture = "timestamp" | "ipAddress" | "userAgent";

/** Authored `consent` block plus the wording the renderer shows. */
export interface ConsentFieldConfig {
  version: string;
  capture?: ConsentCapture[];
  withdrawable?: boolean;
  /** Wording under the label. A string, or locale → string. */
  text?: LocalizedCopy;
  /** Label when the schema sends a locale map. `FormField.label` stays the English fallback. */
  label?: LocalizedCopy;
  fullTextUrl?: string;
}

/**
 * Value stored in the form when a consent is ticked.
 * `timestamp` is only present after the server returns it. The client never sends it.
 */
export interface ConsentFormValue extends ConsentClientValue {
  timestamp?: string;
}

/**
 * The only consent shape the client is allowed to submit.
 * `locale` and `textHash` (SHA-256 hex of the wording shown) are evidence the
 * server checks against the published schema; it must not trust them blindly.
 */
export interface ConsentClientValue {
  accepted: true;
  version: string;
  locale?: string;
  textHash?: string;
}

/** Authored JSON for `type: "consent"`. Wording and keys come from this object. */
export interface ConsentFieldSchema {
  key: string;
  type: "consent";
  required?: boolean;
  ui?: {
    label?: LocalizedCopy;
    text?: LocalizedCopy;
    fullTextUrl?: string;
    errors?: { required?: string };
  };
  consent?: {
    version: string;
    capture?: ConsentCapture[];
    withdrawable?: boolean;
  };
  sensitivity?: string;
  visibleIf?: unknown;
  requiredIf?: unknown;
}

export interface FieldOption {
  label: string;
  value: string;
}

export interface FieldValidation {
  required?: boolean;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  /** Shown when `pattern` fails. Kept separate from `message`, which is the required error. */
  patternMessage?: string;
  min?: number;
  max?: number;
  minExclusive?: number;
  maxExclusive?: number;
  integer?: boolean;
  email?: boolean;
  phone?: boolean;
  minSelected?: number;
  maxSelected?: number;
  message?: string;
  minMessage?: string;
  maxMessage?: string;
  minSelectedMessage?: string;
  maxSelectedMessage?: string;
}

/** Comparison operators supported by conditional field rules. */
export type ConditionOperator =
  | "equals"
  | "notEquals"
  | "in"
  | "notIn"
  | "exists"
  | "notExists"
  | "truthy"
  | "falsy"
  | "contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "and"
  | "or";

/** A single condition, or an `and` / `or` group of conditions. */
export interface ConditionRule {
  /** Empty for an `and` / `or` group. Otherwise the field the comparison reads. */
  field: string;
  operator: ConditionOperator;
  value?: unknown;
  /** Child conditions when `operator` is `and` or `or`. */
  conditions?: ConditionRule[];
}

/** Conditional visibility/required rules for a field. Evaluated by `src/utils/rule-engine.ts`. */
export interface FieldRules {
  visibleWhen?: ConditionRule;
  requiredWhen?: ConditionRule;
}

/** Input mask config. `pattern` uses `A` for a letter slot, `0` for a digit slot,
 *  and `*` for an alphanumeric slot; any other character is a literal that is
 *  auto-inserted (e.g. `AAAAA-0000-A`, `AAAA0******`, `000-0000-000`).
 *  `separator` is informational only — the literal characters actually inserted always come
 *  from `pattern` itself; it's kept here so authored JSON that documents its separator
 *  (e.g. `{ pattern: "0000-0000-0000-0000", separator: "-" }`) round-trips without being stripped. */
export interface MaskConfig {
  pattern: string;
  separator?: string;
  transform?: "uppercase" | "lowercase" | "numeric";
}

/** Live input sanitizing, authored as a nested `input: { … }` object on the field JSON. */
export interface InputFormatConfig {
  trim?: boolean;
  uppercase?: boolean;
  lowercase?: boolean;
  /** Keep digits only. Set from `input.transform: "numeric"`. */
  numeric?: boolean;
  allowSpaces?: boolean;
  allowSpecialCharacters?: boolean;
}

/** Formatting for `type: "currency"` fields. Authored as flat JSON keys on the field. */
export interface CurrencyFormatConfig {
  precision?: number;
  scale?: number;
  decimalScale?: number;
  fixedDecimalScale?: boolean;
  thousandSeparator?: string | boolean;
  decimalSeparator?: string;
  allowNegative?: boolean;
  allowLeadingZeros?: boolean;
  useGrouping?: boolean;
}

export interface FormField {
  name: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  helpText?: string;
  /** Short line shown under the label, from `ui.description` (or `ui.subtitle`). */
  description?: string;
  info?: string;
  /**
   * Backend location inside the template's property value (e.g. `businessFinancial.annualRevenue`).
   * The form still stores the value under `name`; save/load use `path` to nest or rename in the payload.
   * Dots are object path segments; `addresses[]` marks an array already owned by a repeatable section.
   */
  path?: string;
  /** Static text shown immediately before the input (e.g. "+91"). */
  prefix?: string;
  /** Static text shown immediately after the input (e.g. "%", "Kg"). */
  suffix?: string;
  mask?: MaskConfig;
  /** Live input sanitizing from authored `input: { trim, uppercase, allowSpaces, … }`. */
  inputFormat?: InputFormatConfig;
  /** Payload-only transform from `input.transform`. `boolean` maps YES/NO to `true`/`false` on save. */
  wireTransform?: "boolean";
  /** Conditional visibility/required rules. Absent = always visible, required only if `validation.required`. */
  rules?: FieldRules;
  defaultValue?: unknown;
  options?: FieldOption[];
  validation?: FieldValidation;
  dependsOn?: FieldDependency;
  span?: 1 | 2 | 3 | 4 | 6 | 12;
  disabled?: boolean;
  readonly?: boolean;
  accept?: string;
  maxFiles?: number;
  minFiles?: number;
  maxSize?: number;
  /** Backend document slot key (e.g. "OTHER"). Used as `name` when `name` is omitted. */
  documentType?: string;
  /** Display/input formatting. Only consumed when `type === "currency"`. */
  currencyFormat?: CurrencyFormatConfig;
  /** Present when `type` is `consent`. Version and wording come from the schema. */
  consent?: ConsentFieldConfig;
  /** Data classification from the schema, for example `INTERNAL`. */
  sensitivity?: string;
  /** `group` only: the fields each list item holds. The value is an array of objects keyed by sub-field name. */
  fields?: FormField[];
  /** `group` only: fewest items once the group is required (authored `minItems`). */
  minItems?: number;
  /** `group` only: most items allowed (authored `maxItems`). */
  maxItems?: number;
  /** `group` only: card title per item; `{index}` becomes the 1-based item number. */
  itemLabel?: string;
  /** `group` only: label of the button that adds an item. */
  addButtonLabel?: string;
}

export interface FieldDependency {
  field: string;
  value: unknown;
}

export interface FormSection {
  code: string;
  title: string;
  description?: string;
  repeatable?: boolean;
  minInstances?: number;
  maxInstances?: number;
  fields: FormField[];
  columns?: 1 | 2 | 3 | 4;
  /** Key used for this section in the backend property value; defaults to the camelCased code. */
  payloadKey?: string;
}

export interface FormTemplate {
  code: string;
  title: string;
  /** Backend application property this template's data is saved under (e.g. "CompanyProperty"). */
  propertyType?: string;
  /** Backend property name (e.g. "company"). */
  propertyName?: string;
  description?: string;
  icon?: string;
  /** Phases the form is shown in by the wizard (LEAD, APPLICATION). Absent means every phase. */
  phases?: string[];
  repeatable?: boolean;
  minInstances?: number;
  maxInstances?: number;
  sections: FormSection[];
}

/**
 * Wizard progress style from program form config `ui.stepper`.
 * `minimal` is the default when the field is missing or unrecognized.
 */
export type StepperVariant = "minimal" | "pills" | "icons" | "cards";

export interface LoanProduct {
  id: string;
  code: string;
  name: string;
  /** The product line the program belongs to, e.g. BUSINESS_LOAN. */
  lineCode?: string;
  description: string;
  /** Resolved from `ui.stepper`. Defaults to `minimal` (Minimal line). */
  stepper?: StepperVariant;
  /** Forms the wizard shows in the current phase. */
  templates: FormTemplate[];
  /** Every form, including those outside the current phase. Used for the read-only view. */
  viewTemplates?: FormTemplate[];
}

// ─── Form State Types ──────────────────────────────────────────────────────────
export type SectionData = Record<string, unknown>;
export type TemplateData = Record<string, SectionData | SectionData[]>;
export type FormData = Record<string, TemplateData | TemplateData[]>;

export interface WizardStepStatus {
  templateCode: string;
  completed: boolean;
  valid: boolean;
  touched: boolean;
}

export interface DraftApplication {
  applicationId?: string;
  productCode: string;
  programId?: string;
  currentStep: number;
  formData: FormData;
  stepStatuses: WizardStepStatus[];
  lastSavedAt?: string;
}

// ─── API Types ─────────────────────────────────────────────────────────────────
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code?: string;
    message?: string;
    details?: string[];
  };
  errors?: Record<string, string[]>;
  timestamp?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** One problem from a validation trigger. The code is stable; use it, not the message, to tell problems apart. */
export interface ValidationIssue {
  code: string;
  message: string;
  severity: "error" | "warning";
  formId?: string | null;
  fieldPath?: string | null;
}

export interface ApiError {
  message: string;
  code?: string;
  status?: number;
  errors?: Record<string, string[]>;
  /** Set when a submit was blocked by validation. */
  issues?: ValidationIssue[];
}

// ─── KYC / Integration Types ───────────────────────────────────────────────────
export interface PanVerifyRequest {
  pan: string;
  nameAsPerPan: string;
  dateOfBirth: string;
  consent?: string;
  reason?: string;
}

export interface PanVerifyResponse {
  valid: boolean;
  pan: string | null;
  status: string | null;
  nameMatch: boolean | null;
  dobMatch: boolean | null;
  category: string | null;
  aadhaarSeedingStatus: string | null;
  code: number | null;
  message: string | null;
}

export interface PanSearchQuery {
  pan: string;
  nameAsPerPan: string;
  dateOfBirth: string;
}

export interface PanVerificationRecord {
  queried: PanSearchQuery;
  result: PanVerifyResponse;
}

// ─── Upload Types ──────────────────────────────────────────────────────────────
export interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  uploadedAt: string;
}

export interface StoredFileMeta {
  folderId: string | null;
  sizeBytes: number;
  checksum: string;
  ownerId: string;
}

export interface StoredFileReference {
  id: string;
  /** Document slot key, e.g. BUSINESS_PAN. */
  type: string;
  fileName: string;
  contentType: string;
  status: "AVAILABLE";
  uploadedAt: string;
  meta: StoredFileMeta;
}

export interface FileUploadProgress {
  fileId: string;
  progress: number;
  status: "pending" | "uploading" | "success" | "error";
  error?: string;
}

// ─── New Template Format Types (v1.0) ───────────────────────────────────────
export type SensitivityLevel = "PUBLIC" | "INTERNAL" | "CONFIDENTIAL" | "RESTRICTED";

export type DocumentScope = "APPLICATION" | "BANK_ACCOUNT" | "OWNER";

/** Option definition in optionSets. */
export interface OptionSetItem {
  value: string;
  ui: {
    label: string;
  };
}

/** UI configuration for new format fields. */
export interface FieldUIConfig {
  label: string;
  placeholder?: string;
  tooltip?: string;
  helperText?: string;
  /** Shown directly under the label. `subtitle` is accepted as an alias. */
  description?: string;
  subtitle?: string;
  errors?: Record<string, string>;
  sameAsOption?: {
    source: string;
    label: string;
  };
  /** `group` only: card title per item; `{index}` becomes the item number. */
  itemLabel?: string;
  /** `group` only: label of the button that adds an item. */
  addButtonLabel?: string;
}

/** Input transformation and constraint configuration. */
export interface InputConfig {
  trim?: boolean;
  uppercase?: boolean;
  lowercase?: boolean;
  transform?: "numeric" | "uppercase" | "lowercase" | "boolean";
  allowSpaces?: boolean;
  allowSpecialCharacters?: boolean;
  displayFormat?: string;
  wireFormat?: string;
  thousandSeparator?: string;
  decimalSeparator?: string;
  fixedDecimalScale?: boolean;
  useGrouping?: boolean;
  prefix?: string;
  pattern?: string;
  separator?: string;
  storeUnmasked?: boolean;
}

/** Constraints on field values. */
export interface ConstraintsConfig {
  minLength?: number;
  maxLength?: number;
  min?: number | { $ref: string };
  max?: number | { $ref: string };
  integer?: boolean;
  precision?: number;
  scale?: number;
  minSelected?: number;
  maxSelected?: number;
  allowNegative?: boolean;
}

/** Single validation rule with async support and complex operators. */
export interface ValidationRuleItem {
  code: string;
  regex?: string;
  severity?: "error" | "warning";
  op?: string;
  when?: {
    op: string;
    field: string;
  };
  left?: {
    fn?: string;
    field?: string;
    index?: number;
  };
  right?: unknown;
  async?: {
    provider: string;
    trigger: string;
    autofill?: Record<string, string>;
    mustMatch?: string[];
  };
  skipIfRightNull?: boolean;
}

/** Mask/display configuration. */
export interface MaskConfigNew {
  pattern: string;
  storeUnmasked?: boolean;
  separator?: string;
  transform?: "uppercase" | "lowercase" | "numeric";
}

/** Display masking after entry. */
export interface DisplayMaskConfig {
  maskAfterEntry?: {
    showLast: number;
    char: string;
  };
}

/** New format field structure. */
export interface NewFormatField {
  key: string;
  type: FieldType;
  required: boolean;
  /** Backend location inside the form property, e.g. `businessFinancial.annualRevenue`. */
  path?: string;
  ui: FieldUIConfig;
  optionsRef?: string;
  component?: string;
  componentRef?: string;
  input?: InputConfig;
  mask?: MaskConfigNew;
  display?: DisplayMaskConfig;
  constraints?: ConstraintsConfig;
  validation?: ValidationRuleItem[];
  rules?: FieldRules;
  sensitivity?: SensitivityLevel;
  defaultValue?: unknown;
  unit?: string;
  currency?: string;
  /** `group` only: the fields each list item holds. */
  fields?: NewFormatField[];
  minItems?: number;
  maxItems?: number;
}

/** New format section structure. */
export interface NewFormatSection {
  code: string;
  displayOrder: number;
  ui: {
    title: string;
    subtitle?: string;
    itemLabel?: string;
  };
  fields: NewFormatField[];
  repeatable?: boolean;
  minItems?: number;
  maxItems?: number;
  component?: string;
}

/** New format form structure. */
export interface NewFormatForm {
  /** Phases the wizard shows this form in (LEAD, APPLICATION). Absent means every phase. */
  phases?: string[];
  formCode: string;
  formName: string;
  templateVersion: number;
  displayOrder: number;
  required: boolean;
  visible: boolean;
  repeatable: boolean;
  minItems?: number;
  maxItems?: number;
  ui: {
    title: string;
    subtitle: string;
    itemLabel?: string;
    addButtonLabel?: string;
    emptyState?: string;
  };
  sections: NewFormatSection[];
}

/** Document upload configuration. */
export interface DocumentUploadConfig {
  minFiles?: number;
  maxFiles?: number;
  maxFileSizeMB?: number;
  allowedExtensions?: string[];
}

/** Document definition in new format. */
export interface DocumentDefinition {
  documentType: string;
  /** The group the document belongs to in the wizard. */
  scope: DocumentScope;
  /** The phases the document is shown in: LEAD and/or APPLICATION. Empty means it is shown in none. */
  phases?: ("LEAD" | "APPLICATION")[];
  required: boolean;
  upload: DocumentUploadConfig;
  ui?: {
    label: string;
    description?: string;
    uploadHint?: string;
    errors?: Record<string, string>;
    tooltip?: string;
  };
  sensitivity?: SensitivityLevel;
  rules?: FieldRules;
}

/** Document policy configuration. */
export interface DocumentPolicyConfig {
  coverageMonths?: Record<string, number>;
  contentSniffing?: boolean;
  malwareScan?: boolean;
  passwordProtectedPdf?: string;
  upload?: string;
  encryption?: string;
}

/** Component definition (e.g., ADDRESS). */
export interface ComponentDefinition {
  fields: NewFormatField[];
}

/** New format LoanProduct (v1.0). */
export interface NewLoanProduct {
  id?: string;
  schemaVersion?: string | null;
  programCode: string;
  name: string;
  lineCode?: string;
  status?: string;
  version?: number;
  currency?: string;
  ui?: {
    title: string;
    subtitle: string;
    /**
     * Wizard stepper. `minimal` (Minimal line, default) | `pills` (Filled pill)
     * | `icons` (Icon connector) | `cards` (Card).
     */
    stepper?: string;
  };
  limits?: {
    loanAmount?: { min: number; max: number };
    loanTermMonths?: { min: number; max: number };
    interestRate?: { max: number };
  };
  documentPolicy?: DocumentPolicyConfig;
  sensitivityLevels?: SensitivityLevel[];
  optionSets?: Record<string, OptionSetItem[]> | null;
  lookups?: Record<string, Record<string, unknown>>;
  components?: Record<string, ComponentDefinition> | null;
  forms?: NewFormatForm[] | null;
  documents?: DocumentDefinition[] | null;
}

// ─── Customer profiles ─────────────────────────────────────────────────────────
export type CustomerProfileType = "INDIVIDUAL" | "BUSINESS";

export type CustomerProfileStatus = "DRAFT" | "COMPLETE" | "ARCHIVED";

export type CustomerProfileLinkRole =
  | "PROMOTER"
  | "DIRECTOR"
  | "PARTNER"
  | "GUARANTOR"
  | "AUTHORISED_SIGNATORY";

export interface CustomerProfileIdentifiers {
  pan: string | null;
  gstin: string | null;
  mobile: string | null;
}

export interface CustomerProfileSummary {
  id: string;
  type: CustomerProfileType;
  displayName: string;
  status: CustomerProfileStatus;
  currentVersionNo: number;
  identifiers: CustomerProfileIdentifiers;
  updatedAt: string;
  updatedBy: string;
}

export interface CustomerProfileLink {
  id: string;
  role: CustomerProfileLinkRole;
  ownershipPct: number | null;
  profile: CustomerProfileSummary;
}

export interface CustomerProfileDetail extends CustomerProfileSummary {
  /** Profile program, and the program version this snapshot was saved against. */
  programId: string | null;
  programVersionId: string;
  programVersionNumber: number;
  data: Record<string, unknown>;
  links: CustomerProfileLink[];
}

export interface CustomerProfileVersionItem {
  versionNo: number;
  createdAt: string;
  createdBy: string;
  changeNote: string | null;
}

export interface CustomerProfileVersion extends CustomerProfileVersionItem {
  programVersionId: string;
  data: Record<string, unknown>;
}

export interface CustomerProfileDiffChange {
  path: string;
  before: unknown;
  after: unknown;
}

export interface CustomerProfileDiff {
  from: number;
  to: number;
  changes: CustomerProfileDiffChange[];
}

export interface CustomerProfilePage {
  content: CustomerProfileSummary[];
  page: number;
  size: number;
  totalElements: number;
}

export interface CustomerProfileListFilters {
  type?: CustomerProfileType;
  q?: string;
  status?: CustomerProfileStatus;
  page: number;
  size: number;
}

export interface CreateCustomerProfileRequest {
  programId: string;
  data: Record<string, unknown>;
  changeNote?: string;
}

export interface ProfileDraft {
  id: string;
  currentVersionNo: number;
}

export interface UpdateCustomerProfileRequest {
  data: Record<string, unknown>;
  changeNote?: string;
  expectedVersionNo: number;
}

export interface CreateProfileLinkRequest {
  childProfileId: string;
  role: CustomerProfileLinkRole;
  ownershipPct?: number;
}

export interface RestoreProfileVersionRequest {
  changeNote?: string;
}

export interface ProfileMemoSelection {
  versionNo?: number;
  sections?: string[];
}

export interface SavedProfileMemo {
  id: string;
}

export type DocumentProfileRelation = "RELATED_TO" | "FOR";

export interface LinkedDocumentProfile {
  profileId: string;
  displayName: string;
  type: CustomerProfileType;
  relation: DocumentProfileRelation;
}

/** Public registration policy for the current tenant (GET /auth/register/config). */
export type RegistrationPolicy = "OPEN" | "INVITE_ONLY" | "CLOSED";

export interface RegistrationConfig {
  policy: RegistrationPolicy;
  invitationRequired: boolean;
  mode: string;
  emailEnabled: boolean;
  phoneEnabled: boolean;
  emailVerificationRequired: boolean;
  phoneVerificationRequired: boolean;
  otpExpirySeconds: number;
}

/** A user-to-user invitation as shown to its sender. */
export type UserInvitationStatus = "PENDING" | "ACCEPTED" | "REVOKED";

export interface UserInvitation {
  id: string;
  invitedEmail: string;
  status: UserInvitationStatus;
  expiresAt: string;
  createdAt: string;
}

/** What the register page needs from a user invitation token. */
export interface UserInvitationPreview {
  invitedEmail: string;
  expiresAt: string;
}

/** A customer profile an application is linked to. `versionNo` is set once the application is submitted. */
export interface ProfileLink {
  profileId: string;
  slot?: string | null;
  profileType?: string | null;
  versionNo?: number | null;
}
