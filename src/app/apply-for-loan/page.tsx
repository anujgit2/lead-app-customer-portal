import { PageShell, PageHeader } from "@/components/PageShell";
import { ApplicationProgramList } from "@/features/loan-application/ApplicationProgramList";

export const metadata = { title: "Apply for loan – LoanPortal" };

export default function ApplyForLoanPage() {
  return (
    <PageShell width="list">
      <PageHeader
        title="Apply for loan"
        description="Choose the type of loan you want to apply for."
      />
      <ApplicationProgramList />
    </PageShell>
  );
}
