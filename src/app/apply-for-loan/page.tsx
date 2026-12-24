import Link from "next/link";
import { Briefcase, User, ChevronRight, type LucideIcon } from "lucide-react";
import { PageShell, PageHeader } from "@/components/PageShell";
import { BusinessLoanEntryLink } from "@/features/loan-application/BusinessLoanEntryLink";

export const metadata = { title: "Apply for loan – LoanPortal" };

interface LoanType {
  key: string;
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  available: boolean;
  /** Checks for ongoing applications before the customer goes on. */
  checksOngoing?: boolean;
}

const LOAN_TYPES: LoanType[] = [
  {
    key: "business",
    title: "Business Loan",
    description: "Working capital, expansion or equipment for your company.",
    href: "/apply-for-loan/business/",
    icon: Briefcase,
    available: true,
    checksOngoing: true,
  },
  {
    key: "personal",
    title: "Personal Loan",
    description: "A loan for your personal needs.",
    href: "#",
    icon: User,
    available: false,
  },
];

export default function ApplyForLoanPage() {
  return (
    <PageShell width="list">
      <PageHeader
        title="Apply for loan"
        description="Choose the type of loan you want to apply for."
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {LOAN_TYPES.map((type) => {
          const Icon = type.icon;
          const body = (
            <>
              <span className="tone-brand grid h-[34px] w-[34px] shrink-0 place-items-center rounded-md">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold leading-[20px]">{type.title}</span>
                <span className="block text-[12.5px] leading-[18px] text-muted-foreground">{type.description}</span>
              </span>
              {type.available ? (
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <span className="pill neu shrink-0">Coming soon</span>
              )}
            </>
          );
          const cardClass = "ap-card-edge flex items-center gap-3 transition-colors duration-150 hover:bg-muted/60";
          return type.available ? (
            type.checksOngoing ? (
              <BusinessLoanEntryLink key={type.key} className={cardClass}>
                {body}
              </BusinessLoanEntryLink>
            ) : (
              <Link key={type.key} href={type.href} className={cardClass}>
                {body}
              </Link>
            )
          ) : (
            <div key={type.key} aria-disabled="true" className="ap-card-edge flex items-center gap-3 opacity-70">
              {body}
            </div>
          );
        })}
      </div>
    </PageShell>
  );
}
