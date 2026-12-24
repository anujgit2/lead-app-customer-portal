"use client";

import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { OngoingApplicationsDialog } from "@/features/loan-application/OngoingApplicationsDialog";
import { ongoingRoute } from "@/features/loan-application/ongoing-routes";
import { reportApiError } from "@/lib/report-api-error";
import { BUSINESS_LOAN_LEAD_STORAGE_KEY, leadService } from "@/services/lead.service";
import { programService } from "@/services/program.service";
import { ongoingApplicationsService, type OngoingApplicationItem } from "@/services/ongoing-applications.service";

export const BUSINESS_LOAN_HREF = "/apply-for-loan/business/";
const BUSINESS_PROGRAM_CODE = "business_loan_customer";

/**
 * Entry point for "Business Loan". If the customer has ongoing business applications, lists them with View,
 * Continue and Start new application. Otherwise goes straight to the business loan overview.
 */
export function useBusinessLoanEntry() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [list, setList] = useState<{ programId: string; items: OngoingApplicationItem[] } | null>(null);
  const [opening, setOpening] = useState(false);

  const startNew = useMutation({
    mutationFn: (programId: string) => leadService.startForProgram(programId, { createNew: true }),
    onSuccess: (leadId) => {
      sessionStorage.setItem(BUSINESS_LOAN_LEAD_STORAGE_KEY, leadId);
      setList(null);
      router.push(`/apply-for-loan/business/form/?id=${encodeURIComponent(leadId)}`);
    },
  });

  const open = useCallback(async () => {
    setOpening(true);
    try {
      const program = await programService.resolveProgram(BUSINESS_PROGRAM_CODE);
      const items = await queryClient.fetchQuery({
        queryKey: ["ongoing-applications", program.id],
        queryFn: () => ongoingApplicationsService.list(program.id),
        staleTime: 0,
      });
      if (items.length === 0) {
        router.push(BUSINESS_LOAN_HREF);
        return;
      }
      setList({ programId: program.id, items });
    } catch (error) {
      // The overview still works without the list, and the start call checks again.
      reportApiError(error);
      router.push(BUSINESS_LOAN_HREF);
    } finally {
      setOpening(false);
    }
  }, [queryClient, router]);

  const dialog = (
    <OngoingApplicationsDialog
      open={list !== null}
      loanName="business loan"
      items={list?.items ?? []}
      busy={startNew.isPending}
      onView={(item) => {
        setList(null);
        router.push(ongoingRoute(item, "view"));
      }}
      onContinue={(item) => {
        setList(null);
        router.push(ongoingRoute(item, "continue"));
      }}
      onStartNew={() => {
        if (list) startNew.mutate(list.programId);
      }}
      onClose={() => setList(null)}
    />
  );

  return { open, opening, dialog };
}
