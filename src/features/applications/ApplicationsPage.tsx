"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader, PageShell } from "@/components/PageShell";
import { ApplicationsTable } from "@/features/applications/ApplicationsTable";
import { leadRows } from "@/features/applications/lead-rows";
import { parseApiError } from "@/lib/api-error";
import { applicationService, programNameCatalog } from "@/services/application.service";
import { leadService, takePendingInvite } from "@/services/lead.service";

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
  const { data: applications, isLoading, isFetching, isError, error, refetch } = applicationsQuery;
  const apiError = isError ? parseApiError(error) : null;

  // A lead can share its id with an application it became, so keep the first row per id (applications come first).
  const rows = useMemo(() => {
    const merged = [
      ...(applications ?? []),
      ...leadRows(leadsQuery.data ?? [], programNamesQuery.data ?? new Map<string, string>()),
    ];
    const seen = new Set<string>();
    return merged.filter((row) => {
      if (seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    });
  }, [applications, leadsQuery.data, programNamesQuery.data]);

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
