"use client";

import React, { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronDown,
  FileText,
  FolderOpen,
  X,
  Upload,
  ArrowLeftRight,
  ArrowRight,
  Briefcase,
  Building2,
  ArrowUpRight,
  Check,
  Loader2,
  Megaphone,
  MoreHorizontal,
  Package,
  Rocket,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
  CheckCircle2,
} from "lucide-react";
import { Notice } from "@/components/portal/Notice";
import { RequestedDocumentsChecklist } from "@/features/leads/RequestedDocumentsChecklist";
import { documentSpecsFromConfiguration } from "@/features/documents/utils/document-spec";
import { PageShell } from "@/components/PageShell";
import {
  forgetBusinessLoanLead,
  leadDocumentItems,
  leadService,
  leadWizardBackend,
} from "@/services/lead.service";
import { getTypes, listDocuments } from "@/features/documents/api/documentsApi";
import type { DocumentType, PortalDocument } from "@/features/documents/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { propertiesToFormData } from "@/services/application.service";
import { normalizeTemplateAuto } from "@/utils/template-mapper";
import { BusinessLoanOverview, buildOverview } from "@/features/business-loan/BusinessLoanOverview";
import { isFieldRequired, isFieldVisible } from "@/utils/rule-engine";
import { parseApiError } from "@/lib/api-error";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { CurrencyInput } from "@/components/forms/CurrencyInput";
import { clampUploadMaxMb } from "@/utils/upload-config";
import { DocumentRules } from "@/features/documents/components/DocumentRules";
import { applyMask } from "@/utils/mask";
import { resolveCurrencyFormat } from "@/utils/currency-format";
import { useAuthStore } from "@/store/auth.store";
import type { DraftApplication, FieldOption, FormData, FormField, FormSection, FormTemplate, LoanProduct } from "@/types";

type SectionRef = { template: FormTemplate; section: FormSection };

/** File types the Documents step accepts when the program sets none for a document. */
const DOCUMENT_STEP_ACCEPT = ".pdf,.jpg,.jpeg,.png";

type Screen =
  | { kind: "section"; ref: SectionRef; index: number }
  | { kind: "documents" }
  | { kind: "review" };

type Values = Record<string, Record<string, Record<string, unknown>>>;

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

function readValue(data: FormData, ref: SectionRef, field: FormField): unknown {
  const template = data[ref.template.code] as Values[string] | undefined;
  return template?.[ref.section.code]?.[field.name];
}

/** The label of an option value (for example "Partnership" for PARTNERSHIP), or the value when it has no label. */
function optionLabel(field: FormField, value: unknown): string {
  const text = String(value);
  return field.options?.find((option) => option.value === text)?.label ?? text;
}

/** Shows a saved value the way its input does: option labels, currency with ₹ and separators, masked fields with their mask and prefix. */
function formatReviewValue(field: FormField, value: unknown): string {
  if (field.type === "select") return optionLabel(field, value);
  if (field.type === "currency") {
    const format = resolveCurrencyFormat(field);
    const amount = Number(value);
    if (!Number.isFinite(amount)) return String(value);
    const text = amount.toLocaleString("en-US", {
      minimumFractionDigits: format.decimalScale,
      maximumFractionDigits: format.decimalScale,
      useGrouping: format.useGrouping,
    });
    return `₹ ${text}`;
  }
  if (field.mask?.pattern) {
    const masked = applyMask(String(value), field.mask.pattern, field.mask.transform);
    return field.prefix ? `${field.prefix} ${masked}` : masked;
  }
  return String(value);
}

function isYesNo(field: FormField): boolean {
  const values = (field.options ?? []).map((option) => option.value).sort().join(",");
  return field.type === "select" && values === "NO,YES";
}

function FieldInput({
  id,
  field,
  value,
  onChange,
  error,
}: {
  id: string;
  field: FormField;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
}) {
  const options: FieldOption[] = field.options ?? [];
  const common = "h-11 w-full rounded-[10px] border border-input bg-background px-3.5 text-[14px] outline-none transition-colors duration-150 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30";

  if (isYesNo(field)) {
    return (
      <div role="radiogroup" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "h-11 min-w-[180px] rounded-[10px] border px-5 text-[14px] font-semibold transition-colors duration-150",
                selected ? "border-primary bg-primary-soft text-primary" : "border-border bg-background hover:bg-muted/60"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    );
  }

  if (field.type === "select") {
    return (
      <select
        id={id}
        className={common}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={!!error}
      >
        <option value="">{field.placeholder ?? "Select"}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  if (field.type === "multiselect") {
    const selected = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="grid gap-2.5 sm:grid-cols-2">
        {options.map((option) => {
          const on = selected.includes(option.value);
          const Icon = optionIcon(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((v) => v !== option.value) : [...selected, option.value])}
              className={cn(
                "flex h-14 items-center gap-3 rounded-[10px] border px-3 text-left transition-colors duration-150",
                on ? "border-primary bg-primary/10" : "border-border bg-background hover:bg-muted/50"
              )}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-primary/10 text-primary">
                <Icon aria-hidden="true" className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{option.label}</span>
              {on ? <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" /> : null}
            </button>
          );
        })}
      </div>
    );
  }

  if (field.type === "textarea") {
    return (
      <textarea
        id={id}
        className={cn(common, "h-20 py-2")}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={!!error}
      />
    );
  }

  if (field.type === "currency") {
    // Same formatting as the rest of the portal: ₹ prefix, thousands separators, fixed decimals, rules from the program.
    return (
      <CurrencyInput
        field={field}
        id={id}
        value={value}
        onChange={(next) => onChange(next === "" ? undefined : next)}
        onBlur={() => {}}
        inputRef={null}
        error={!!error}
        className="font-bold tracking-[0.12em] text-primary"
        symbolClassName="font-bold text-primary"
      />
    );
  }

  if (["number", "percentage"].includes(field.type)) {
    return (
      <input
        id={id}
        inputMode="decimal"
        className={common}
        value={value === undefined || value === null ? "" : String(value)}
        onChange={(event) => {
          const raw = event.target.value.replace(/[^0-9.]/g, "");
          onChange(raw === "" ? undefined : Number(raw));
        }}
        aria-invalid={!!error}
      />
    );
  }

  const inputType = field.type === "email" ? "email" : field.type === "tel" ? "tel" : field.type === "date" ? "date" : "text";
  const raw = typeof value === "string" ? value : value == null ? "" : String(value);
  // Masked fields (e.g. mobile "000-0000-000") show the mask while typing and on load, as DynamicField does.
  const mask = field.mask?.pattern ? field.mask : undefined;
  const input = (
    <input
      id={id}
      type={inputType}
      // With a prefix, the number sits inside the shared box below, so it has no border of its own.
      className={field.prefix ? "h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none" : common}
      value={mask ? applyMask(raw, mask.pattern, mask.transform) : raw}
      maxLength={mask ? mask.pattern.length : undefined}
      onChange={(event) => {
        const next = event.target.value;
        onChange(mask ? applyMask(next, mask.pattern, mask.transform) : next);
      }}
      aria-invalid={!!error}
    />
  );
  if (!field.prefix) return input;
  // One box for the code and the number, so it reads as a single field.
  return (
    <div className="flex h-11 w-full items-center rounded-[10px] border border-input bg-background px-3.5 text-[14px] transition-colors duration-150 focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30">
      <span className="shrink-0 pr-2 text-muted-foreground">{field.prefix}</span>
      {input}
    </div>
  );
}

/** Icon for each loan purpose option, by its value. Unknown values get a neutral dots icon. */
const PURPOSE_ICONS: Record<string, LucideIcon> = {
  WORKING_CAPITAL: Wallet,
  EQUIPMENT: Wrench,
  INVENTORY: Package,
  EXPANSION: TrendingUp,
  REAL_ESTATE: Building2,
  DEBT_REFINANCE: ArrowLeftRight,
  BUSINESS_ACQUISITION: Briefcase,
  STARTUP: Rocket,
  MARKETING: Megaphone,
  PAYROLL: Users,
  OTHER: MoreHorizontal,
};

function optionIcon(value: string): LucideIcon {
  return PURPOSE_ICONS[value] ?? MoreHorizontal;
}

const SUPPORTED = new Set(["text", "email", "tel", "date", "select", "multiselect", "textarea", "currency", "number", "percentage"]);

export default function BusinessLoanFormPage() {

  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
        </div>
      }
    >
      <LeadForm />
    </Suspense>
  );
}

/** The shared wizard width (PageShell "form"), the same column as the overview and the generic wizard. */
function Canvas({ children }: { children: React.ReactNode }) {
  return <PageShell width="form">{children}</PageShell>;
}

function LeadForm() {
  const router = useRouter();
  const leadId = useSearchParams().get("id") ?? "";

  const lead = useQuery({
    queryKey: ["customer-lead", leadId],
    queryFn: () => leadService.get(leadId),
    enabled: leadId !== "",
    retry: 1,
  });

  const product = useMemo<LoanProduct | null>(() => {
    if (!lead.data) return null;
    try {
      return normalizeTemplateAuto(lead.data.configuration);
    } catch {
      return null;
    }
  }, [lead.data]);

  const leadTemplates = useMemo(
    () => (product ? product.templates.filter((t) => t.phases?.includes("LEAD")) : []),
    [product]
  );

  const sections = useMemo<SectionRef[]>(
    () =>
      leadTemplates.flatMap((template) =>
        template.sections.filter((s) => s.fields.length > 0).map((section) => ({ template, section }))
      ),
    [leadTemplates]
  );

  const documentFields = useMemo<FormField[]>(() => {
    const documents = product?.templates.find((t) => t.code === "DOCUMENTS");
    return documents ? documents.sections.flatMap((s) => s.fields) : [];
  }, [product]);

  // Screens: each lead section, then documents, then review.
  const screens = useMemo<Screen[]>(() => {
    const list: Screen[] = sections.map((ref, index) => ({ kind: "section", ref, index }));
    list.push({ kind: "documents" }, { kind: "review" });
    return list;
  }, [sections]);

  const [formData, setFormData] = useState<FormData | null>(null);
  const [current, setCurrent] = useState(0);
  /** The wizard always opens on the Overview step; Back and Continue move between it and the form steps. */
  const [onOverview, setOnOverview] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  /** The customer must confirm the declaration on the review step before submitting. */
  const [consented, setConsented] = useState(false);
  /** Document slot whose "select from documents" list is open. */
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  // Saved values from the lead; edits made on this page replace them.
  const savedData = useMemo<FormData>(
    () => (lead.data && leadTemplates.length > 0 ? propertiesToFormData(lead.data.properties, leadTemplates) : {}),
    [lead.data, leadTemplates]
  );
  const data: FormData = formData ?? savedData;
  const screen = screens[Math.min(current, screens.length - 1)];
  const overview = useMemo(() => (product ? buildOverview(product.templates) : null), [product]);

  const backend = useMemo(
    () => (leadId && leadTemplates.length > 0 ? leadWizardBackend(leadId, leadTemplates) : null),
    [leadId, leadTemplates]
  );

  const draftFor = (step: number): DraftApplication =>
    ({
      applicationId: leadId,
      productCode: product?.code,
      programId: product?.id,
      currentStep: step,
      formData: data,
      stepStatuses: leadTemplates.map((t) => ({ templateCode: t.code, completed: false, valid: false, touched: false })),
    }) as unknown as DraftApplication;

  const save = useMutation({
    mutationFn: async (next: number) => {
      if (!backend) throw new Error("The application is not ready yet.");
      await backend.saveDraft(draftFor(next), leadTemplates);
      return next;
    },
    onSuccess: (next) => {
      setErrors({});
      setCurrent(next);
    },
  });

  // Saves what is filled in so far, then leaves the wizard. The draft can be resumed from Applications.
  const saveAndClose = useMutation({
    mutationFn: async () => {
      if (!backend) throw new Error("The application is not ready yet.");
      await backend.saveDraft(draftFor(current), leadTemplates);
    },
    onSuccess: () => router.push("/applications/"),
  });

  // Set when this session submits the lead, so the success message shows at once without waiting for a refetch.
  const [justSubmitted, setJustSubmitted] = useState(false);
  const { user } = useAuthStore();
  const submit = useMutation({
    mutationFn: async () => {
      if (!backend) throw new Error("The application is not ready yet.");
      await backend.submitApplication(draftFor(current));
    },
    onSuccess: () => {
      // The next "Get started" on the business loan page must open a new application, not this one.
      forgetBusinessLoanLead();
      setJustSubmitted(true);
      void lead.refetch();
    },
  });

  const attached = useMemo(() => (lead.data ? leadDocumentItems(lead.data) : []), [lead.data]);

  const typesQuery = useQuery<DocumentType[]>({
    queryKey: ["document-types"],
    queryFn: getTypes,
    enabled: pickerFor !== null,
  });
  // The category of the slot being filled, taken from its document type.
  const pickerType = pickerFor ? typesQuery.data?.find((type) => type.code === pickerFor) : undefined;
  const pickerCategory = pickerType?.category;

  const customerDocs = useQuery({
    queryKey: ["customer-documents", pickerCategory ?? null],
    queryFn: () => listDocuments(pickerCategory ? { category: pickerCategory } : {}),
    enabled: pickerFor !== null && (pickerCategory !== undefined || typesQuery.isError),
  });
  const customerList: PortalDocument[] = customerDocs.data ?? [];

  const uploadDoc = useMutation({
    mutationFn: ({ type, file }: { type: string; file: File }) => leadService.uploadDocument(leadId, type, file),
    onSuccess: () => lead.refetch(),
  });
  const attachDoc = useMutation({
    mutationFn: ({ type, doc }: { type: string; doc: PortalDocument }) => leadService.attachDocument(leadId, type, doc),
    onSuccess: () => {
      setPickerFor(null);
      lead.refetch();
    },
  });
  const removeDoc = useMutation({
    mutationFn: (fileId: string) => leadService.removeDocument(leadId, fileId),
    onSuccess: () => lead.refetch(),
  });
  const documentError = uploadDoc.error ?? attachDoc.error ?? removeDoc.error;

  /** Checks the visible required fields of a section. Returns the first error message, if any. */
  const validate = (ref: SectionRef): Record<string, string> => {
    const found: Record<string, string> = {};
    for (const field of ref.section.fields) {
      if (!isFieldVisible(field, data as Record<string, unknown>)) continue;
      const required = isFieldRequired(field, data as Record<string, unknown>);
      if (required && isEmpty(readValue(data, ref, field))) {
        found[field.name] = `${field.label} is required`;
      }
    }
    return found;
  };

  const setValue = (ref: SectionRef, field: FormField, value: unknown) => {
    setFormData((prev) => {
      const base: FormData = prev ?? savedData;
      const template = (base[ref.template.code] as Values[string] | undefined) ?? {};
      const section = template[ref.section.code] ?? {};
      return {
        ...base,
        [ref.template.code]: { ...template, [ref.section.code]: { ...section, [field.name]: value } },
      } as FormData;
    });
    setErrors((prev) => {
      if (!prev[field.name]) return prev;
      const next = { ...prev };
      delete next[field.name];
      return next;
    });
  };

  const goNext = () => {
    if (onOverview) {
      setOnOverview(false);
      return;
    }
    if (screen.kind === "section") {
      const found = validate(screen.ref);
      if (Object.keys(found).length > 0) {
        setErrors(found);
        return;
      }
    }
    save.mutate(Math.min(current + 1, screens.length - 1));
  };

  // First screen: back to the overview. Later screens: back one step.
  const goBack = () => {
    if (onOverview) {
      router.push("/applications/");
      return;
    }
    if (current === 0) {
      setOnOverview(true);
      return;
    }
    setCurrent((index) => index - 1);
  };

  const stepLabels = ["Overview", "Business profile", "Loan details", "Documents", "Review"];
  const totalSteps = stepLabels.length;
  const displayIndex = (screenIndex: number) => screenIndex + 2; // Overview is step 01 and is not in this flow.

  if (lead.isLoading || (lead.data && !product)) {
    return (
      <Canvas>
        <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
          <span className="text-sm">Loading your application…</span>
        </div>
      </Canvas>
    );
  }

  // A submitted lead can no longer be edited; send the customer to its status page.
  if (justSubmitted || lead.data?.status === "SUBMITTED" || lead.data?.submitted) {
    return (
      <PageShell width="narrow">
        <div className="head">
          <div>
            <h1>Application submitted</h1>
            <p>Your request is with your partner now.</p>
          </div>
          <span className="pill ok">Submitted</span>
        </div>
        <section className="card grid gap-5 p-5 sm:p-6" data-testid="submit-success" aria-live="polite">
          <div className="flex items-start gap-3.5">
            <span className="tone-success grid h-10 w-10 shrink-0 place-items-center rounded-md">
              <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-foreground" data-testid="submit-success-title">
                Thank you{user?.firstName ? `, ${user.firstName}` : ""}, we have received your request
              </p>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                Your partner will review your details and get back to you. You can follow its progress from your
                applications. This application can no longer be edited.
              </p>
              {lead.data?.accountId ? (
                <p className="mt-3 text-[13px] text-muted-foreground">
                  Lead number for follow-up:{" "}
                  <span className="font-semibold tabular-nums text-foreground" data-testid="submit-success-reference">
                    {lead.data.accountId}
                  </span>
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Link href="/dashboard/" className="btn" data-testid="submit-success-dashboard">
              Go to dashboard
            </Link>
            <Link href="/applications/" className="btn p" data-testid="submit-success-applications">
              View my applications
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </PageShell>
    );
  }

  if (lead.isError || !leadId) {
    return (
      <Canvas>
        <Notice tone="bad" title="Could not open your application">
          {leadId ? parseApiError(lead.error).message : "Start your application from the Apply for loan page."}
        </Notice>
        <Link href="/apply-for-loan/business/" className="btn w-fit">
          <ArrowLeft aria-hidden="true" />
          Back to business loan
        </Link>
      </Canvas>
    );
  }

  const activeStep = onOverview ? 1 : screen.kind === "section" ? displayIndex(screen.index) : displayIndex(sections.length + (screen.kind === "review" ? 1 : 0));

  // Notes for a lead a partner created or worked on.
  const latestRequest = lead.data?.requests?.at(-1);
  // Welcome on the first screen of a draft: who invited the customer and how to reach them. Without agent details
  // it still shows, with "Your partner" and no phone line.
  const invitedBy = lead.data?.agent?.name?.trim() || null;
  const invitedPhone = lead.data?.agent?.phone?.trim() || null;
  const showWelcome = !!lead.data && !lead.data.submitted && onOverview;

  return (
    <Canvas>
      {showWelcome && (
        <Notice tone="info" title="Let's get your loan application started!" testId="invite-welcome">
          <span className="block">
            {invitedBy ? <strong>{invitedBy}</strong> : <strong>Your partner</strong>} has invited you to take the first
            step towards securing business funding. Simply provide the initial details and submit your application.
          </span>
          {invitedPhone && (
            <span className="mt-2 block">
              If you need any assistance along the way, your partner{invitedBy ? <> <strong>{invitedBy}</strong></> : null}{" "}
              is just a call away at <strong>{invitedPhone}</strong>.
            </span>
          )}
        </Notice>
      )}
      {latestRequest && lead.data?.status === "INFO_REQUESTED" && (
        <Notice tone="warn" title="Your partner asked for more information">
          {latestRequest.reason}
        </Notice>
      )}
      {lead.data && (
        <RequestedDocumentsChecklist
          leadId={leadId}
          rows={lead.data.requestedDocuments ?? []}
          specs={documentSpecsFromConfiguration(lead.data.configuration)}
          onChanged={() => void lead.refetch()}
        />
      )}
      {/* Step progress, across the top of every page in the wizard */}
      {/* Small screens: the current step, opening a menu of the steps */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Application steps menu"
            className="flex h-14 w-full items-center justify-between rounded-[14px] bg-card px-4 text-[13px] font-medium shadow-md sm:hidden"
          >
            <span>
              Step {String(activeStep).padStart(2, "0")}: {stepLabels[activeStep - 1]}
            </span>
            <ChevronDown aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[calc(100vw-2rem)] max-w-[420px]">
          {stepLabels.map((label, index) => {
            const reached = index <= activeStep - 1 && index > 0;
            const target = index === 0 ? null : index <= sections.length ? index - 1 : screens.findIndex((sc) => sc.kind === (index === sections.length + 1 ? "documents" : "review"));
            const disabled = !reached || target === null || target < 0;
            return (
              <DropdownMenuItem
                key={`${label}-${index}`}
                disabled={disabled}
                aria-current={index === activeStep - 1 ? "step" : undefined}
                onSelect={() => {
                  if (target !== null && target >= 0) {
                    setOnOverview(false);
                    setCurrent(target);
                  }
                }}
                className="text-[13px]"
              >
                <span className="w-7 shrink-0 font-semibold tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                {label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <ol
        aria-label="Application steps"
        className="hidden h-14 flex-wrap items-center gap-1 rounded-[14px] bg-card p-3 shadow-md sm:flex"
      >
        {stepLabels.map((label, index) => {
          const active = index + 1 === activeStep;
          return (
            <li
              key={`${label}-${index}`}
              aria-current={active ? "step" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium",
                active ? "bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <span aria-hidden="true" className="shrink-0 text-[11px] font-semibold tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className={cn(active ? "inline" : "hidden", "sm:inline")}>{label}</span>
            </li>
          );
        })}
      </ol>

      <div className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-border bg-card">
        <div className="h-1">
          <div className="h-1 transition-[width] duration-300" style={{ width: `${(activeStep / totalSteps) * 100}%` }} />
        </div>

        <div className="flex flex-1 flex-col gap-6 p-6 sm:p-8">
          {onOverview && overview && (
            <div className="flex flex-1 flex-col gap-6 p-6 sm:p-8">
              <BusinessLoanOverview overview={overview} />
            </div>
          )}
          {!onOverview && screen.kind === "section" && (
            <>
              <div>
                <h2 className="mt-2 text-[26px] font-semibold leading-[1.15] tracking-tight sm:text-[30px]">
                  {screen.index === 0 ? "First, tell us about your business." : "What would you like to make possible?"}
                </h2>
                {screen.index === 0 && screen.ref.section.description ? (
                  <p className="mt-3 max-w-[60ch] text-[14px] leading-[22px] text-muted-foreground">
                    {screen.ref.section.description}
                  </p>
                ) : null}
                {screen.index === 1 ? (
                  <p className="mt-3 max-w-[60ch] text-[14px] leading-[22px] text-muted-foreground">
                    Choose the areas where funding can make a difference. You can select more than one.
                  </p>
                ) : null}
              </div>

              <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
                {screen.ref.section.fields
                  .filter((field) => isFieldVisible(field, data as Record<string, unknown>))
                  // On the funding screen the requested amount comes first, then the purposes.
                  .sort((a, b) => (screen.index === 1 ? Number(b.type === "currency") - Number(a.type === "currency") : 0))
                  .map((field, index) => {
                    const id = `f-${screen.ref.template.code}-${screen.ref.section.code}-${field.name}`;
                    const required = isFieldRequired(field, data as Record<string, unknown>);
                    // Full width: the first field, questions with a yes/no answer, and fields that only show on a condition.
                    const wide =
                      index === 0 ||
                      isYesNo(field) ||
                      field.type === "multiselect" ||
                      field.type === "textarea" ||
                      Boolean(field.rules?.visibleWhen);
                    const supported = SUPPORTED.has(field.type) || isYesNo(field);
                    if (screen.index === 1 && field.type === "currency") {
                      return (
                        <div key={field.name} className="flex flex-col gap-2 sm:col-span-2">
                          <label htmlFor={id} className={cn("font-semibold text-foreground", screen.index === 1 ? "text-[15px]" : "text-[13px]")}>
                            {field.label}
                          </label>
                          <div className="rounded-[12px] border border-border bg-muted/30 px-5 py-4">
                            {/* Same currency formatting as the rest of the form (₹, separators, decimals, program rules). */}
                            <CurrencyInput
                              field={field}
                              id={id}
                              value={readValue(data, screen.ref, field)}
                              onChange={(next) => setValue(screen.ref, field, next === "" ? undefined : next)}
                              onBlur={() => {}}
                              inputRef={null}
                              error={!!errors[field.name]}
                              className="h-12 border-0 bg-transparent px-0 text-[28px] font-bold tracking-[0.12em] text-primary shadow-none"
                              symbolClassName="text-[28px] font-bold text-primary"
                            />
                          </div>
                          {field.helpText || field.description ? (
                            <p className="text-xs text-muted-foreground">{field.helpText ?? field.description}</p>
                          ) : null}
                          {errors[field.name] ? <span className="text-xs text-destructive">{errors[field.name]}</span> : null}
                        </div>
                      );
                    }
                    return (
                      <div key={field.name} className={cn("flex flex-col gap-2", wide && "sm:col-span-2")}>
                        <label id={`${id}-label`} htmlFor={isYesNo(field) || field.type === "multiselect" ? undefined : id} className={cn("font-semibold text-foreground", screen.index === 1 ? "text-[15px]" : "text-[13px]")}>
                          {field.label}
                          {required ? <span className="ml-0.5 text-destructive"> *</span> : (
                            <span className="ml-2 text-xs font-normal text-muted-foreground">Optional</span>
                          )}
                        </label>
                        {supported ? (
                          <FieldInput
                            id={id}
                            field={field}
                            value={readValue(data, screen.ref, field)}
                            onChange={(value) => setValue(screen.ref, field, value)}
                            error={errors[field.name]}
                          />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Complete this field in the full form.
                          </p>
                        )}
                        {errors[field.name] ? <span className="text-xs text-destructive">{errors[field.name]}</span> : null}
                      </div>
                    );
                  })}
              </div>
            </>
          )}

          {!onOverview && screen.kind === "documents" && (
            <>
              <div>
                <h2 className="mt-2 text-[26px] font-semibold leading-[1.15] tracking-tight sm:text-[30px]">
                  A few documents, when you&apos;re ready.
                </h2>
                <p className="mt-3 max-w-[60ch] text-[14px] leading-[22px] text-muted-foreground">
                  Upload each document, or choose one you have already uploaded. Requirements may vary depending on your
                  business and lending partner.
                </p>
              </div>

              {documentError ? (
                <Notice tone="bad" title="Could not update documents">
                  {parseApiError(documentError).message}
                </Notice>
              ) : null}

              <ul className="flex flex-col gap-3">
                {documentFields.map((field) => {
                  const items = attached.filter((entry) => entry.hasFile && entry.type === field.name);
                  const hint = field.helpText ?? field.description;
                  const uploading = uploadDoc.isPending && uploadDoc.variables?.type === field.name;
                  // A document type can hold up to `maxFiles` files; the program sets the limit (no limit when unset).
                  const canAddMore = field.maxFiles === undefined || items.length < field.maxFiles;
                  const pickerOpen = pickerFor === field.name && canAddMore;
                  // Shown at the top right of the row; the hint under the title is always shown.
                  const uploadedSummary =
                    items.length > 0
                      ? `${items.length}${field.maxFiles !== undefined ? ` of ${field.maxFiles}` : ""} uploaded`
                      : null;
                  // What this document accepts: the same list the file picker uses, and the size limit.
                  const accept = field.accept ?? DOCUMENT_STEP_ACCEPT;
                  const acceptExtensions = accept
                    .split(",")
                    .map((token) => token.trim().replace(/^\./, "").toLowerCase())
                    .filter(Boolean);
                  const maxMb = clampUploadMaxMb(field.maxSize);
                  return (
                    <li key={field.name} className="flex flex-col rounded-[10px] border border-border bg-background">
                      <div className="flex flex-wrap items-center gap-4 px-4 py-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-muted text-muted-foreground">
                          <FileText aria-hidden="true" className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-semibold">{field.label}</span>
                          {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
                        </span>
                        {uploadedSummary ? (
                          <span className="ml-auto shrink-0 text-right text-xs text-muted-foreground" data-testid="document-upload-summary">
                            {uploadedSummary}
                          </span>
                        ) : null}
                      </div>
                      <div className="pb-3 pl-[68px] pr-4" data-testid="document-accepted-rule">
                        <DocumentRules
                          label="Supported types:"
                          documentType={field.name}
                          fallbackExtensions={acceptExtensions}
                          fallbackLimits={`Maximum size: ${maxMb} MB`}
                        />
                      </div>

                      {items.length > 0 ? (
                        <ul className="flex flex-wrap gap-2 px-4 pb-3 pl-[52px]">
                          {items.map((item) => (
                            <li
                              key={item.id}
                              className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/20 bg-primary-soft py-1 pl-2.5 pr-1 text-[12.5px] text-primary-soft-foreground"
                            >
                              <FileText aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-primary" />
                              <span className="min-w-0 truncate">{item.fileName ?? "Uploaded file"}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${item.fileName ?? "file"}`}
                                onClick={() => removeDoc.mutate(item.id)}
                                disabled={removeDoc.isPending}
                                className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-primary opacity-0 transition-opacity duration-150 hover:bg-card hover:text-primary-soft-foreground focus-visible:opacity-100 group-hover:opacity-100 disabled:opacity-0"
                              >
                                <X aria-hidden="true" className="h-3 w-3" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {canAddMore ? (
                        <div className="flex flex-wrap justify-end gap-2 px-4 pb-3">
                          <input
                            type="file"
                            accept={accept}
                            className="hidden"
                            ref={(element) => {
                              fileInputs.current[field.name] = element;
                            }}
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              event.target.value = "";
                              if (file) uploadDoc.mutate({ type: field.name, file });
                            }}
                          />
                          <button
                            type="button"
                            className="ap-link-btn"
                            onClick={() => fileInputs.current[field.name]?.click()}
                            disabled={uploading}
                          >
                            {uploading ? (
                              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload aria-hidden="true" className="h-4 w-4" />
                            )}
                            Upload document
                          </button>
                          <button
                            type="button"
                            className="ap-link-btn"
                            aria-expanded={pickerOpen}
                            onClick={() => setPickerFor(pickerOpen ? null : field.name)}
                          >
                            <FolderOpen aria-hidden="true" className="h-4 w-4" />
                            Select from documents
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <Dialog open={pickerFor !== null} onOpenChange={(open) => !open && setPickerFor(null)}>
                <DialogContent className="max-w-[460px] p-0">
                  <DialogHeader className="border-b border-border px-5 py-4">
                    <DialogTitle className="text-[15px] font-semibold">
                      {pickerType?.categoryLabel ?? pickerCategory ?? "Your documents"}
                    </DialogTitle>
                    <DialogDescription className="text-[12.5px]">
                      Choose a document you have already uploaded.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="max-h-[360px] overflow-y-auto px-2 py-2">
                    {typesQuery.isLoading || customerDocs.isLoading ? (
                      <p className="px-3 py-6 text-center text-xs text-muted-foreground">Loading your documents…</p>
                    ) : typesQuery.isError || customerDocs.isError ? (
                      <p className="px-3 py-6 text-center text-xs text-destructive">
                        {parseApiError(customerDocs.error ?? typesQuery.error).message}
                      </p>
                    ) : customerList.length === 0 ? (
                      <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                        No documents in this category yet. Upload one first.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {customerList.map((doc) => (
                          <li key={doc.id}>
                            <button
                              type="button"
                              onClick={() => pickerFor && attachDoc.mutate({ type: pickerFor, doc })}
                              disabled={attachDoc.isPending}
                              className="flex w-full items-center justify-between gap-3 rounded-[7px] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-muted/60"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-[13px] font-medium">{doc.label}</span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {doc.fileName ?? doc.typeName}
                                </span>
                              </span>
                              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}

          {!onOverview && screen.kind === "review" && (
            <>
              <div>
                <h2 className="mt-2 text-[26px] font-semibold leading-[1.15] tracking-tight sm:text-[30px]">
                  Everything look right?
                </h2>
                <p className="mt-3 max-w-[60ch] text-[14px] leading-[22px] text-muted-foreground">
                  Take a moment to review your details. You can go back and make changes before submitting your request.
                </p>
              </div>

              <div className="overflow-hidden rounded-[12px] border border-border bg-card">
                {sections.map((ref, index) => {
                  const fields = ref.section.fields.filter((field) =>
                    isFieldVisible(field, data as Record<string, unknown>)
                  );
                  return (
                    <div key={ref.section.code} className={cn("px-5 py-4", index > 0 && "border-t border-border")}>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[14px] font-semibold">{ref.section.title}</p>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary transition-colors duration-150 hover:underline"
                          onClick={() => setCurrent(index)}
                        >
                          Edit details
                          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                        {fields.map((field) => {
                          const value = readValue(data, ref, field);
                          return (
                            <div key={field.name} className="flex min-w-0 items-baseline justify-between gap-3 sm:block">
                              <dt className="shrink-0 text-[12px] text-muted-foreground">{field.label}</dt>
                              <dd className="min-w-0 break-words text-right text-[13px] font-semibold sm:mt-0.5 sm:text-left">
                                {isEmpty(value)
                                  ? "—"
                                  : Array.isArray(value)
                                    ? value.map((item) => optionLabel(field, item)).join(", ")
                                    : formatReviewValue(field, value)}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  );
                })}

                <div className="border-t border-border px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[14px] font-semibold">Document checklist</p>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary transition-colors duration-150 hover:underline"
                      onClick={() => setCurrent(sections.length)}
                    >
                      Edit checklist
                      <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                    {documentFields.map((field) => {
                      const items = attached.filter((entry) => entry.hasFile && entry.type === field.name);
                      return (
                        <div key={field.name} className="flex min-w-0 items-baseline justify-between gap-3 sm:block">
                          <dt className="shrink-0 text-[12px] text-muted-foreground">{field.label}</dt>
                          <dd className="min-w-0 break-words text-right text-[13px] font-semibold sm:mt-0.5 sm:text-left">
                            {items.length > 0
                              ? items.map((item) => item.fileName ?? "Uploaded").join(", ")
                              : "Not uploaded"}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              </div>

              <label className="ap-check items-start">
                  <input
                    type="checkbox"
                    checked={consented}
                    onChange={(event) => setConsented(event.target.checked)}
                  />
                  <span className="text-[13px] leading-[20px] text-foreground">
                    I confirm that the information provided is accurate and complete, and I consent to the lender using it
                    and contacting me about this request.
                  </span>
                </label>

              {submit.isError ? (
                <Notice tone="bad" title="Could not submit">
                  {parseApiError(submit.error).message}
                </Notice>
              ) : null}
            </>
          )}

          {save.isError ? (
            <Notice tone="bad" title="Could not save">
              {parseApiError(save.error).message}
            </Notice>
          ) : null}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
          <button type="button" className="btn" onClick={goBack} disabled={save.isPending || saveAndClose.isPending}>
            <ArrowLeft aria-hidden="true" />
            Back
          </button>
          <div className="flex items-center gap-2">
            {!onOverview && (
              <button
                type="button"
                className="btn"
                onClick={() => saveAndClose.mutate()}
                disabled={saveAndClose.isPending || save.isPending}
              >
                {saveAndClose.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                Save and close
              </button>
            )}
            {!onOverview && screen.kind === "review" ? (
              <button
                type="button"
                className="btn p"
                onClick={() => submit.mutate()}
                disabled={submit.isPending || !consented}
              >
                {submit.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                Submit request
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            ) : (
              <button type="button" className="btn p" onClick={goNext} disabled={save.isPending}>
                {save.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                {onOverview ? "Get started" : "Continue"}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </Canvas>
  );
}
