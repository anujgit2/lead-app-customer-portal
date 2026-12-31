"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Briefcase, ChevronRight, FileText, type LucideIcon } from "lucide-react";
import { BusinessLoanEntryLink } from "@/features/loan-application/BusinessLoanEntryLink";
import { programService, tenantProgramsQueryKey, type Program } from "@/services/program.service";
import { customerApplicationPrograms } from "@/services/program-purpose";

const BUSINESS_LOAN_LINE = "BUSINESS_LOAN";

function iconFor(program: Program): LucideIcon {
  return program.lineCode === BUSINESS_LOAN_LINE ? Briefcase : FileText;
}

/**
 * The loan programs a customer can apply for, from the tenant's programs: purpose APPLICATION and customer audience.
 * A business loan keeps its check for ongoing applications.
 */
export function ApplicationProgramList() {
  const { data: programs = [], isLoading, isError } = useQuery({
    queryKey: tenantProgramsQueryKey,
    queryFn: () => programService.getTenantPrograms(),
    retry: 1,
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading loan types…</p>;
  }
  const available = customerApplicationPrograms(programs);
  if (isError || available.length === 0) {
    return <p className="text-sm text-muted-foreground">No loan types are available right now.</p>;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {available.map((program) => {
        const Icon = iconFor(program);
        const body = (
          <>
            <span className="tone-brand grid h-[34px] w-[34px] shrink-0 place-items-center rounded-md">
              <Icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold leading-[20px]">
                {program.displayName || program.name}
              </span>
              {program.description && (
                <span className="block text-[12.5px] leading-[18px] text-muted-foreground">{program.description}</span>
              )}
            </span>
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
          </>
        );
        const cardClass = "ap-card-edge flex items-center gap-3 transition-colors duration-150 hover:bg-muted/60";
        if (program.lineCode === BUSINESS_LOAN_LINE) {
          return (
            <BusinessLoanEntryLink key={program.id} className={cardClass}>
              {body}
            </BusinessLoanEntryLink>
          );
        }
        const params = new URLSearchParams({ programId: program.id });
        if (program.programCode) params.set("programCode", program.programCode);
        return (
          <Link key={program.id} href={`/loan-application/new?${params.toString()}`} className={cardClass}>
            {body}
          </Link>
        );
      })}
    </div>
  );
}
