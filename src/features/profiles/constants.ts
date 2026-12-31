import type { CustomerProfileType } from "@/types";
import type { Program } from "@/services/program.service";

export const PROFILE_PAGE_SIZE = 25;

/** Versions feature is kept in code but hidden from the UI for the first release. */
export const SHOW_PROFILE_VERSIONS = false;

export function profileTypeFromQuery(value: string | null): CustomerProfileType | null {
  if (value === "individual") return "INDIVIDUAL";
  if (value === "business") return "BUSINESS";
  return null;
}

/** A profile's type comes from its product line's subject, set by the backend. Not from the type's name. */
export function profileTypeForProgram(program: Program): CustomerProfileType {
  return program.profileSubject === "BUSINESS" ? "BUSINESS" : "INDIVIDUAL";
}

export function newProfileHref(program: Program, returnTo?: string | null): string {
  const params = new URLSearchParams({
    lineCode: program.lineCode ?? "",
    programId: program.id,
    type: profileTypeForProgram(program).toLowerCase(),
  });
  if (returnTo) params.set("returnTo", returnTo);
  return `/profiles/new?${params.toString()}`;
}
