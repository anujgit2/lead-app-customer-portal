import type { ComponentType } from "react";
import { ArrowUpRight, Check, FileText, Home, Sparkles } from "lucide-react";
import type { FormField, FormTemplate } from "@/types";

export interface BusinessLoanOverviewData {
  businessFields: string[];
  fundingFields: string[];
  documents: string[];
}

/** Field labels per lead section, and the documents, read from the program config. */
export function buildOverview(templates: FormTemplate[]): BusinessLoanOverviewData {
  const sections = templates
    .filter((item) => item.phases?.includes("LEAD"))
    .flatMap((item) => item.sections)
    .filter((section) => section.fields.length > 0);
  const labelsOf = (section?: { fields: FormField[] }) => (section ? section.fields.map((f) => f.label) : []);
  const documentsTemplate = templates.find((item) => item.code === "DOCUMENTS");
  return {
    businessFields: labelsOf(sections[0]),
    fundingFields: labelsOf(sections[1]),
    documents: documentsTemplate
      ? documentsTemplate.sections.flatMap((section) => section.fields.map((f) => f.label))
      : [],
  };
}

function joinLabels(labels: string[]): string {
  return labels.join(", ");
}

/** The overview text and cards, shared by the business loan overview page and the wizard's first step. */
export function BusinessLoanOverview({ overview }: { overview: BusinessLoanOverviewData }) {
  return (
    <div className="flex flex-col gap-6">
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
        A better way to get funded
      </p>
      <h1 className="mt-2 text-[22px] font-semibold leading-[1.2] tracking-tight sm:text-[24px]">
        Let&apos;s move your business forward.
      </h1>
      <p className="mt-3 max-w-[60ch] text-[13px] leading-[20px] text-muted-foreground">
        Share a few details about your company and what you are looking to achieve. We will guide you through
        the rest, one simple step at a time.
      </p>
    </div>

    <div className="grid gap-3 sm:grid-cols-2">
      <OverviewCard
        icon={Home}
        title="Your business"
        body={joinLabels(overview.businessFields)}
      />
      <OverviewCard
        icon={ArrowUpRight}
        title="Your funding needs"
        body={joinLabels(overview.fundingFields)}
      />
      <OverviewCard
        icon={FileText}
        title="Supporting documents"
        body={overview.documents.length > 0 ? joinLabels(overview.documents) : "No documents needed."}
      />
      <OverviewCard
        icon={Check}
        title="Review & submit"
        body="Check every detail before sending your request."
      />
    </div>

    {overview.documents.length > 0 ? (
      <div className="flex gap-3 rounded-[8px] bg-primary-soft/60 px-4 py-3 text-[13px] leading-[20px]">
        <Sparkles aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p>
          <strong className="font-semibold">A little preparation goes a long way.</strong> Keep your GST
          certificate, business PAN, recent ITR and bank statements nearby. You do not need to upload
          everything at this stage.
        </p>
      </div>
    ) : null}

    </div>
  );
}

export function OverviewCard({
  icon: Icon,
  title,
  body,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  title: string;
  body: string;
}) {
  return (
    <div className="flex gap-3 rounded-[10px] border border-border p-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-primary-soft text-primary">
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold">{title}</p>
        <p className="mt-1 text-[12.5px] leading-[18px] text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
