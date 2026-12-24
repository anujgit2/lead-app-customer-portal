import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageShell, PageHeader } from "@/components/PageShell";
import { Notice } from "@/components/portal/Notice";

export const metadata = { title: "Personal loan – LoanPortal" };

export default function PersonalLoanPage() {
  return (
    <PageShell width="detail" className="gap-4">
      <PageHeader
        title="Personal loan"
        description="Personal loan applications are not open yet."
        actions={
          <Link href="/apply-for-loan/" className="btn">
            <ArrowLeft aria-hidden="true" />
            All loan types
          </Link>
        }
      />
      <Notice tone="info" title="Coming soon">
        Personal loans will be available here soon. Business loans are open now.
      </Notice>
    </PageShell>
  );
}
