"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueries } from "@tanstack/react-query";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader, PageShell } from "@/components/PageShell";
import { ApplicationsTable } from "@/features/applications/ApplicationsTable";
import { leadRows } from "@/features/applications/lead-rows";
import { parseApiError } from "@/lib/api-error";
import { applicationService, programNameCatalog } from "@/services/application.service";
import { leadService, takePendingInvite, type LeadDetail } from "@/services/lead.service";

export function ApplicationsPage() {
  const router = useRouter();
  const [inviteError, setInviteError] = useState<string | null>(null);
  const triedPending = useRef(false);

  // An invite accepted before sign-in is completed here, once the customer is signed in.
  useEffect(() => {
    if (triedPending.current) return;
    triedPending.current = true;
    const token = takePendingInvite();
    if (!token) return;
    leadService
      .acceptInvite(token)
      .then(({ leadId }) => router.replace(`/leads/view/?id=${leadId}`))
      .catch((err: unknown) => setInviteError(parseApiError(err).message));
  }, [router]);

  const applicationsQuery = useQuery({
    queryKey: ["applications"],
    queryFn: () => applicationService.getApplications(),
  });
  const leadsQuery = useQuery({
    queryKey: ["customer-leads"],
    queryFn: () => leadService.list(),
  });
  const programNamesQuery = useQuery({
    queryKey: ["program-name-catalog"],
    queryFn: programNameCatalog,
  });
  // Each lead's detail gives its company, requested amount, submitted date and agent. Same cache key as the lead page.
  const leadDetailQueries = useQueries({
    queries: (leadsQuery.data ?? []).map((lead) => ({
      queryKey: ["customer-lead", lead.id],
      queryFn: () => leadService.get(lead.id),
    })),
  });
  const leadDetails = useMemo(() => {
    const map = new Map<string, LeadDetail>();
    (leadsQuery.data ?? []).forEach((lead, index) => {
      const detail = leadDetailQueries[index]?.data;
      if (detail) map.set(lead.id, detail);
    });
    return map;
  }, [leadsQuery.data, leadDetailQueries]);

  const { data: applications, isLoading, isFetching, isError, error, refetch } = applicationsQuery;
  const apiError = isError ? parseApiError(error) : null;

  const rows = useMemo(
    () => [
      ...(applications ?? []),
      ...leadRows(leadsQuery.data ?? [], programNamesQuery.data ?? new Map<string, string>(), leadDetails),
    ],
    [applications, leadsQuery.data, programNamesQuery.data, leadDetails]
  );

  return (
    <PageShell>
      <PageHeader
        title="Applications"
        description="All your loan applications"
      />

      {inviteError && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {inviteError}
        </p>
      )}

      {isError ? (
        <ErrorState
          compact
          title="Unable to load applications"
          message={apiError?.message ?? "Something went wrong."}
          status={apiError?.status}
          code={
            apiError?.status === 401
              ? "SESSION_EXPIRED"
              : apiError?.status === 403
                ? "FORBIDDEN"
                : "UNKNOWN"
          }
          onRetry={() => {
            void refetch();
            void leadsQuery.refetch();
          }}
        />
      ) : (
        <ApplicationsTable
          separateFilters
          applications={applications ? rows : undefined}
          isLoading={isLoading || leadsQuery.isLoading}
          isRefreshing={(isFetching || leadsQuery.isFetching) && !isLoading}
          onRefresh={() => {
            void refetch();
            void leadsQuery.refetch();
          }}
        />
      )}
    </PageShell>
  );
}
