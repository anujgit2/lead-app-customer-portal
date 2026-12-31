"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  Loader2,
  LayoutGrid,
  Wallet,
  ClipboardCheck,
  Building2,
} from "lucide-react";
import { Notice } from "@/components/portal/Notice";
import { PageShell } from "@/components/PageShell";
import { programService } from "@/services/program.service";
import { BUSINESS_LOAN_LEAD_STORAGE_KEY, leadService } from "@/services/lead.service";
import { OngoingApplicationError } from "@/services/customer-start";
import { BusinessLoanOverview, buildOverview } from "@/features/business-loan/BusinessLoanOverview";



function openFormFor(leadId: string) {
  return `/apply-for-loan/business/form/?id=${encodeURIComponent(leadId)}`;
}

const STEPS = ["Overview", "Business profile", "Loan details", "Documents", "Review"];
const STEP_ICONS = [LayoutGrid, Building2, Wallet, FileText, ClipboardCheck] as const;

export default function BusinessLoanPage() {

  const router = useRouter();

  const product = useQuery({
    queryKey: ["apply-for-loan", "business"],
    queryFn: async () => {
      // The page reads its fields and documents from the business loan program the customer can start.
      const program = await programService.resolveBusinessLoanProgram();
      return programService.getProgramConfig(program.programCode);
    },
    retry: 1,
  });

  // Starting creates the lead, then opens the business loan form for it. The server decides whether an
  // application is already ongoing, so the browser does not reuse a stored id.
  const start = useMutation({
    mutationFn: async (createNew: boolean) => {
      const program = await programService.resolveBusinessLoanProgram();
      return leadService.startForProgram(program.id, { createNew });
    },
    onSuccess: (leadId) => {
      sessionStorage.setItem(BUSINESS_LOAN_LEAD_STORAGE_KEY, leadId);
      router.push(openFormFor(leadId));
    },
    // An ongoing application opens directly. Starting a new one is offered from Apply for loan. Other errors,
    // including the application limit, reach the notification bar from the query client.
    onError: (error) => {
      if (error instanceof OngoingApplicationError) router.push(openFormFor(error.id));
    },
  });

  const overview = useMemo(
    () => (product.data ? buildOverview(product.data.templates) : null),
    [product.data]
  );

  return (
    <PageShell width="form">
      {product.isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
          <span className="text-sm">Loading loan details…</span>
        </div>
      ) : product.isError ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          This loan is unavailable right now. Please try again shortly.
        </p>
      ) : !overview || (overview.businessFields.length === 0 && overview.fundingFields.length === 0) ? (
        <Notice tone="warn" title="Not open yet">
          This loan has no form fields configured yet.
        </Notice>
      ) : (
        <>
          {/* Step progress */}
          <ol className="flex h-14 flex-wrap items-center gap-1 rounded-[14px] bg-card p-3 shadow-md">
            {STEPS.map((step, index) => {
              const active = index === 0;
              const StepIcon = STEP_ICONS[index];
              return (
                <li
                  key={step}
                  aria-current={active ? "step" : undefined}
                  className={
                    active
                      ? "inline-flex h-8 items-center gap-2 rounded-full bg-primary-soft px-3.5 text-[13px] font-medium text-primary-soft-foreground"
                      : "inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  }
                >
                  <StepIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {step}
                </li>
              );
            })}
          </ol>

          {/* Overview */}
          <section className="flex flex-col overflow-hidden rounded-[14px] border border-border bg-card">
            <div className="flex flex-1 flex-col gap-6 p-6 sm:p-8">
              <BusinessLoanOverview overview={overview} />
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
              <Link href="/apply-for-loan/" className="btn">
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Back
              </Link>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn p"
                  onClick={() => start.mutate(false)}
                  disabled={start.isPending}
                >
                  {start.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                  Get started
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </footer>
          </section>
        </>
      )}
    </PageShell>
  );
}
