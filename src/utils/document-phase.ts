/**
 * The phases a document is shown in, from its `phases` list (LEAD, APPLICATION). `scope` only groups documents
 * (APPLICATION, BANK_ACCOUNT, OWNER). A document saved before `phase` existed derives it from its lead flag
 * (LEAD when included) and its scope (APPLICATION).
 */
export const DOCUMENT_PHASES = ["LEAD", "APPLICATION"] as const;
export type DocumentPhase = (typeof DOCUMENT_PHASES)[number];

/** The scope values a document declares, whether stored as one string or a list. */
export function documentScopeValues(doc: { scope?: unknown }): string[] {
  if (Array.isArray(doc.scope)) return doc.scope.filter((item): item is string => typeof item === "string");
  return typeof doc.scope === "string" ? [doc.scope] : [];
}

export function documentPhases(doc: { phases?: unknown; scope?: unknown; lead?: unknown }): DocumentPhase[] {
  if (Array.isArray(doc.phases)) {
    const values = doc.phases.filter((item): item is string => typeof item === "string");
    return DOCUMENT_PHASES.filter((phase) => values.includes(phase));
  }
  const lead = doc.lead as { include?: boolean } | undefined;
  const scope = documentScopeValues(doc);
  return DOCUMENT_PHASES.filter((phase) =>
    phase === "LEAD" ? lead?.include === true : scope.includes("APPLICATION")
  );
}

/** The section a document is grouped under in the wizard: its scope (BANK_ACCOUNT, OWNER), else APPLICATION. */
export function documentGroup(doc: { scope?: unknown }): string {
  return documentScopeValues(doc).find((value) => !(DOCUMENT_PHASES as readonly string[]).includes(value)) ?? "APPLICATION";
}
