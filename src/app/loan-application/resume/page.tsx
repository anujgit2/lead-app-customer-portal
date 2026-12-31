"use client";

import React, { Suspense, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { FormWizard } from "@/features/loan-application/FormWizard";
import { ApplicationViewScreen } from "@/features/loan-application/ApplicationViewScreen";
import type { DocumentStorage } from "@/components/forms/application-context";
import {
  applicationService,
  resolveApplicationFormData,
} from "@/services/application.service";
import { AppLayout } from "@/layouts/AppLayout";
import { PageShell } from "@/components/PageShell";
import { LoadingProgressDialog } from "@/features/loan-application/LoadingProgressDialog";
import { ErrorState } from "@/components/ErrorState";
import { parseApiError } from "@/lib/api-error";
import type { FormData } from "@/types";

function LoadingState() {
  return (
    <LoadingProgressDialog open title="Opening your application" message="Loading application…" />
  );
}

function ResumeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const applicationId = searchParams.get("id") ?? "";
  const programIdParam = searchParams.get("programId") ?? "";
  const programCode = searchParams.get("programCode") ?? "";

  const {
    data: application,
    isLoading: appLoading,
    isError: appError,
    error: appQueryError,
  } = useQuery({
    queryKey: ["application", applicationId],
    queryFn: () => applicationService.getApplication(applicationId),
    enabled: !!applicationId,
    retry: 1,
  });

  const productLookup =
    application?.programId || programIdParam || application?.programCode || programCode || "";
  const isLead = application?.phase === "LEAD";
  // A converted application shows the APPLICATION forms.
  const casePhase = application?.phase ?? "APPLICATION";

  // A lead is handled on the lead page, which continues in the business form while it is still being filled in.
  useEffect(() => {
    if (isLead && applicationId) router.replace(`/leads/view/?id=${encodeURIComponent(applicationId)}`);
  }, [isLead, applicationId, router]);

  const {
    data: product,
    isLoading: productLoading,
    isError: productError,
    error: productQueryError,
  } = useQuery({
    queryKey: ["loan-product", applicationId, productLookup, casePhase],
    queryFn: () => applicationService.getLoanProductByProgramId(productLookup, casePhase),
    // A lead has its own page and flow, so its application forms are not loaded here.
    enabled: !!application && !!productLookup && application.phase !== "LEAD",
  });

  const initialFormData = useMemo(
    () =>
      application && product
        ? resolveApplicationFormData(application, product)
        : ({} as FormData),
    [application, product]
  );

  // Files are stored on the customer's documents dashboard; the draft keeps only a reference to each one.
  // Removing a reference drops it from the draft when the draft is saved; the dashboard file stays.
  const documentStorage = useMemo<DocumentStorage>(
    () => ({
      upload: (file, documentType, signal) =>
        applicationService.uploadDraftDocument(applicationId, documentType, file, signal),
      remove: () => Promise.resolve(),
    }),
    [applicationId]
  );

  if (!applicationId) {
    return (
      <PageShell width="narrow">
        <ErrorState
          compact
          title="Invalid link"
          message="No application ID was provided. Please go back and try again."
        />
      </PageShell>
    );
  }

  if (appError || productError) {
    const apiError = parseApiError(appError ? appQueryError : productQueryError);
    return (
      <PageShell width="narrow">
        <ErrorState
          compact
          title={appError ? "Unable to load application" : "Unable to load application form"}
          message={apiError.message}
          onRetry={() => window.location.reload()}
        />
      </PageShell>
    );
  }

  if (isLead) {
    return <LoadingState />;
  }

  if (appLoading || productLoading || !product || !application) {
    return <LoadingState />;
  }

  if (application.status !== "draft") {
    return (
      <ApplicationViewScreen
        application={application}
        product={product}
        formData={initialFormData}
      />
    );
  }

  return (
    <FormWizard
      product={product}
      draftId={applicationId}
      initialFormData={initialFormData}
      programId={application.programId}
      applicationNumber={application.applicationNumber}
      documentStorage={documentStorage}
    />
  );
}

export default function ResumeLoanApplicationPage() {
  return (
    <AppLayout>
      <Suspense fallback={<LoadingState />}>
        <ResumeContent />
      </Suspense>
    </AppLayout>
  );
}
