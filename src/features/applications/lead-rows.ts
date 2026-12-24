import type { LeadDetail, LeadSummary } from "@/services/lead.service";
import type { ApplicationStatus, LoanApplication } from "@/types";

/** The first value saved under `key` in any of the lead's form sections, or undefined. */
function leadValue(detail: LeadDetail | undefined, key: string): unknown {
  for (const property of detail?.properties ?? []) {
    const value = property.value;
    if (value && typeof value === "object" && !Array.isArray(value) && key in value) {
      const found = (value as Record<string, unknown>)[key];
      if (found !== undefined && found !== null && found !== "") return found;
    }
  }
  return undefined;
}

/** How a lead's status reads in the Applications table and on the dashboard. Closed leads are left out. */
const LEAD_ROW_STATUS: Partial<Record<string, ApplicationStatus>> = {
  CREATED: "draft",
  INVITED: "draft",
  IN_PROGRESS: "draft",
  INFO_REQUESTED: "draft",
  SUBMITTED: "submitted",
  UNDER_REVIEW: "under_review",
  FORWARDED: "under_review",
  REJECTED: "rejected",
};

/**
 * The leads the customer has accepted, as rows. A converted lead already appears as an application,
 * so it is not repeated here.
 */
export function leadRows(
  leads: LeadSummary[],
  programNames: Map<string, string>,
  details: Map<string, LeadDetail> = new Map()
): LoanApplication[] {
  return leads.flatMap((lead) => {
    const status = LEAD_ROW_STATUS[lead.status];
    if (!status) return [];
    const detail = details.get(lead.id);
    // Partner-only programs are not in the customer's program list, so the name comes from the lead's own configuration.
    const configName = detail?.configuration?.name;
    const programName = programNames.get(lead.programId) ?? (typeof configName === "string" ? configName : undefined);
    const requested = Number(leadValue(detail, "requestedLoanAmount") ?? leadValue(detail, "requestedAmount"));
    const company = leadValue(detail, "companyName");
    const agent = detail?.agent?.name?.trim();
    return [
      {
        id: lead.id,
        applicationNumber: lead.accountId ?? `LEAD-${lead.id.slice(0, 8).toUpperCase()}`,
        loanType: "",
        programName,
        loanAmount: Number.isFinite(requested) ? requested : 0,
        status,
        createdAt: lead.updatedAt,
        updatedAt: lead.updatedAt,
        submittedAt: detail?.submittedAt ?? undefined,
        companyName: typeof company === "string" ? company : undefined,
        agentName: agent || undefined,
        userId: "",
        programId: lead.programId,
        href: `/leads/view/?id=${lead.id}`,
      },
    ];
  });
}
