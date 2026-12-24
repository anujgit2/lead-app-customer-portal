import type { OngoingApplicationItem } from "@/services/ongoing-applications.service";

/**
 * Where View and Continue lead for an ongoing application. A personal application has one page for both. A
 * business lead opens in its form while it is editable, and on its lead page otherwise.
 */
export function ongoingRoute(item: OngoingApplicationItem, action: "view" | "continue"): string {
  const id = encodeURIComponent(item.id);
  if (item.kind === "APPLICATION") return `/loan-application/resume?id=${id}`;
  if (action === "continue" && item.canContinue) return `/apply-for-loan/business/form/?id=${id}`;
  return `/leads/view/?id=${id}`;
}
