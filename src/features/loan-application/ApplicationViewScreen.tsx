"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ChevronRight, FileText } from "lucide-react";
import { ApplicationFormSummary } from "@/features/loan-application/ReviewScreen";
import { ApplicationStatusBadge } from "@/features/applications/ApplicationStatusBadge";
import { documentSpecsFromConfiguration, documentSpecsFromTemplates } from "@/features/documents/utils/document-spec";
import { DocumentsList } from "@/features/applications/RequestedDocumentsSection";
import {
  APPLICATION_STEPS,
  ApplicationProgress,
  applicationStepIndex,
} from "@/features/applications/ApplicationSummaryCard";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/utils";
import { findCompanyName, findField } from "@/utils/form-data-lookup";
import { applicationService, propertiesToFormData } from "@/services/application.service";
import { leadService } from "@/services/lead.service";
import type { DocumentItem, FormData, LoanApplication, LoanProduct } from "@/types";

interface ApplicationViewScreenProps {
  application: LoanApplication;
  product: LoanProduct;
  formData: FormData;
  /** Set for a submitted lead: its documents are passed in, and files open through the lead's own endpoints. */
  leadDocuments?: {
    items: DocumentItem[];
    open: (item: DocumentItem, mode: "download" | "view") => Promise<void>;
  };
}

function formatOptionalDate(value?: string): string | null {
  if (!value) return null;
  try {
    return formatDate(value);
  } catch {
    return value;
  }
}

/** "WORKING_CAPITAL" → "Working capital". Option codes from the form are shown as words. */
function humanCode(code: string): string {
  const words = code.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function ApplicationViewScreen({
  application,
  product,
  formData: savedFormData,
  leadDocuments,
}: ApplicationViewScreenProps) {
  // The lead form's values stay on the lead, so they are read from the lead this application came from.
  const leadsQuery = useQuery({
    queryKey: ["customer-leads"],
    queryFn: () => leadService.list(),
  });
  const linkedLeadId = leadsQuery.data?.find((lead) => lead.applicationId === application.id)?.id;
  const leadQuery = useQuery({
    queryKey: ["lead", linkedLeadId],
    queryFn: () => leadService.get(linkedLeadId as string),
    enabled: Boolean(linkedLeadId),
  });
  const leadTemplates = useMemo(
    () => (product.viewTemplates ?? product.templates).filter((template) => template.propertyType === "LeadProperty"),
    [product.viewTemplates, product.templates]
  );
  const formData = useMemo<FormData>(() => {
    if (!leadQuery.data || leadTemplates.length === 0) return savedFormData;
    return { ...savedFormData, ...(propertiesToFormData(leadQuery.data.properties, leadTemplates) as FormData) };
  }, [savedFormData, leadQuery.data, leadTemplates]);
  const hasFormData = Object.keys(formData).length > 0;
  const submittedDate = formatOptionalDate(application.submittedAt);
  const updatedDate = formatOptionalDate(application.updatedAt);
  const company = findCompanyName(formData);
  // Leads store the requested amount as requestedLoanAmount; applications use loanAmount.
  const rawAmount =
    findField(formData, "loanAmount") ?? findField(formData, "requestedLoanAmount") ?? findField(formData, "requestedAmount");
  const amountNumber = rawAmount === undefined ? NaN : Number(String(rawAmount).replace(/,/g, ""));
  const amountText = Number.isFinite(amountNumber) ? formatCurrency(amountNumber) : null;
  const termValue = findField(formData, "loanTerm");
  const purposeValue = findField(formData, "loanPurpose");
  // A purpose is a code, or an option object with a label, name, value or code.
  const purposeLabel = (item: unknown): string | null => {
    if (typeof item === "string") return item.includes(" ") ? item : humanCode(item);
    if (item && typeof item === "object") {
      const record = item as Record<string, unknown>;
      const raw = record.label ?? record.name ?? record.value ?? record.code;
      return typeof raw === "string" && raw ? (raw.includes(" ") ? raw : humanCode(raw)) : null;
    }
    return null;
  };
  const purposeItems = Array.isArray(purposeValue) ? purposeValue : purposeValue !== undefined ? [purposeValue] : [];
  const purposeText = purposeItems.map(purposeLabel).filter(Boolean).join(", ") || null;
  // The amount is shown large beside the company name in the hero, so it is not repeated in the line below.
  const requirementParts = [termValue !== undefined ? `${termValue} months` : null, purposeText].filter(
    (part): part is string => Boolean(part)
  );
  const stage =
    application.status === "rejected" ? "Rejected" : APPLICATION_STEPS[applicationStepIndex(application.status)];
  // Every form is shown read-only once the application has left the draft, including forms outside the application phase.
  // The program's document template is left out: documents have their own single Documents tab.
  const templates = useMemo(
    () => (product.viewTemplates ?? product.templates).filter((template) => template.propertyType !== "DocumentProperty"),
    [product.viewTemplates, product.templates]
  );
  const firstTab = templates[0]?.code ?? "";
  // The documents this customer may see, read from the server. Other people's uploads are not sent to the customer.
  const documentsQuery = useQuery({
    queryKey: ["application-documents", application.id],
    queryFn: () => applicationService.listDocuments(application.id),
    enabled: !leadDocuments,
  });
  const documents = leadDocuments ? leadDocuments.items : (documentsQuery.data ?? []);
  // Labels, descriptions and upload rules come from the document list in the lead's configuration.
  // Applications with no linked lead fall back to the document fields of the program's own template.
  const documentSpecs = useMemo(
    () => ({
      ...documentSpecsFromTemplates(product.viewTemplates ?? product.templates),
      ...documentSpecsFromConfiguration(leadQuery.data?.configuration),
    }),
    [leadQuery.data?.configuration, product.viewTemplates, product.templates]
  );

  return (
    <div className="bg-background">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 pb-16 sm:px-8 sm:pb-20">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link
            href="/applications"
            className="rounded-sm transition-colors duration-200 hover:text-foreground hover:underline"
          >
            Applications
          </Link>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden />
          <span className="font-medium text-foreground" aria-current="page">
            {application.applicationNumber}
          </span>
        </nav>

        <section
          aria-labelledby="application-title"
          className="relative grid items-center gap-5 overflow-hidden rounded-xl bg-primary px-4 py-4 text-primary-foreground sm:px-6 sm:py-5 min-[900px]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-[90px] -right-[60px] h-[200px] w-[200px] rounded-full border-[32px] border-primary-foreground/[0.07]"
          />
          <div className="relative z-10 min-w-0">
            <h1
              id="application-title"
              className="truncate text-xl font-semibold leading-7 tracking-tight"
              data-testid={company ? "application-company" : undefined}
            >
              {company ?? "Application details"}
            </h1>
            <p className="mt-1 text-[13px] font-semibold opacity-95">{product.name}</p>
            <p className="mt-2 max-w-[46ch] text-[13px] leading-5 opacity-90">
              {submittedDate ? (
                <>
                  Submitted <span className="num">{submittedDate}</span>
                </>
              ) : (
                "Not submitted yet"
              )}
              {updatedDate ? (
                <>
                  {" · "}Updated <span className="num">{updatedDate}</span>
                </>
              ) : null}
            </p>
            <p className="mt-1 text-[13px] leading-5 opacity-90">
              Stage <span className="font-semibold">{stage}</span>
            </p>
          </div>

          <div className="relative z-10 flex flex-col gap-3 rounded-[10px] bg-card px-4 py-3.5 text-foreground shadow-sm">
            {amountText ? (
              <p className="num text-[24px] font-bold leading-8 text-primary" data-testid="application-amount">
                {amountText}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
              <code className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs font-normal text-muted-foreground">
                {application.applicationNumber}
              </code>
              <ApplicationStatusBadge status={application.status} />
              <Badge variant="brand" dot={false}>
                View only
              </Badge>
            </div>
            {requirementParts.length > 0 ? (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold" data-testid="application-loan">
                {requirementParts.map((part, index) => (
                  <span key={`${part}-${index}`} className={index === 0 ? "num" : undefined}>
                    {index > 0 ? <span aria-hidden className="mr-2 text-muted-foreground">·</span> : null}
                    {part}
                  </span>
                ))}
              </p>
            ) : null}
            <ApplicationProgress status={application.status} />
          </div>
        </section>

        {(hasFormData && templates.length > 0) || documents.length > 0 ? (
          <Tabs defaultValue={hasFormData && templates.length > 0 ? firstTab : "documents"} className="w-full">
            {/* Underline tabs, as on the document page. The bar scrolls sideways on phones. */}
            <div className="scroll -mx-1 overflow-x-auto px-1">
              <TabsList aria-label="Application sections" className="min-w-max">
                {hasFormData && templates.map((template) => (
                  <TabsTrigger key={template.code} value={template.code} className="text-[13px] font-semibold">
                    {template.title}
                  </TabsTrigger>
                ))}
                {documents.length > 0 && (
                  <TabsTrigger value="documents" className="text-[13px] font-semibold">
                    Documents
                  </TabsTrigger>
                )}
              </TabsList>
            </div>
            {hasFormData && templates.map((template) => (
              <TabsContent key={template.code} value={template.code} className="pt-5">
                <ApplicationFormSummary templates={[template]} formData={formData} />
              </TabsContent>
            ))}
            {documents.length > 0 && (
              <TabsContent value="documents" className="pt-5">
                <DocumentsList
                  applicationId={application.id}
                  documents={documents}
                  version={application.version}
                  specs={documentSpecs}
                  open={leadDocuments?.open}
                />
              </TabsContent>
            )}
          </Tabs>
        ) : (
          <div className="rounded-xl border border-border bg-card p-8 text-center shadow-sm">
            <FileText className="mx-auto h-10 w-10 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-semibold text-foreground">No application data available</p>
            <p className="mt-1 text-sm font-normal text-muted-foreground">
              The submitted form details could not be found.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
