"use client";

import type { ReactNode } from "react";
import { BUSINESS_LOAN_HREF, useBusinessLoanEntry } from "@/features/loan-application/useBusinessLoanEntry";

/** A link to the business loan that first lists the customer's ongoing applications, when there are any. */
export function BusinessLoanEntryLink({ className, children }: { className?: string; children: ReactNode }) {
  const entry = useBusinessLoanEntry();
  return (
    <>
      <a
        href={BUSINESS_LOAN_HREF}
        className={className}
        aria-busy={entry.opening || undefined}
        onClick={(event) => {
          event.preventDefault();
          void entry.open();
        }}
      >
        {children}
      </a>
      {entry.dialog}
    </>
  );
}
