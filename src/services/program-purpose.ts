/** What a program is for once started. Set by the backend (V19 purpose). */
export type ProgramPurpose = "APPLICATION" | "PROFILE";

export interface Program {
  id: string;
  programCode: string;
  name: string;
  description?: string;
  status: string;
  displayName?: string;
  formDefinitionId?: string;
  /** APPLICATION, PROFILE, DOCUMENT_COLLECTION, DATA_COLLECTION or TEMPLATE. */
  purpose?: string;
  /** The product line the program belongs to, such as BUSINESS_LOAN or BUSINESS. */
  lineCode?: string;
  /** Who may start the program: CUSTOMER, PARTNER, or both as ["CUSTOMER", "PARTNER"]. */
  audiences?: string[];
  /** For a profile, whose profile it is: BUSINESS or PERSON. */
  profileSubject?: string;
}

/** The program's purpose. A program the backend sends without one counts as an application. */
export function purposeOf(program: Program): string {
  return program.purpose ?? "APPLICATION";
}

export function programsInCategory(programs: Program[], purpose: ProgramPurpose): Program[] {
  return programs.filter((program) => program.id && purposeOf(program) === purpose);
}

/** The application programs a customer may start: purpose APPLICATION and CUSTOMER among the audiences. */
export function customerApplicationPrograms(programs: Program[]): Program[] {
  return programsInCategory(programs, "APPLICATION").filter((program) =>
    (program.audiences ?? []).includes("CUSTOMER")
  );
}
