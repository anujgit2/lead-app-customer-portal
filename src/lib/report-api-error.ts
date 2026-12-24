import { toast } from "sonner";
import { parseApiError } from "@/lib/api-error";
import { OngoingApplicationError } from "@/services/customer-start";

/**
 * The message to show for an API error, or null when the error is handled by the page itself.
 * An ongoing application is not an error to report: the customer is asked to continue it or start new.
 */
export function apiErrorMessage(error: unknown): string | null {
  if (error instanceof OngoingApplicationError) return null;
  return parseApiError(error).message;
}

/** Shows an API error in the notification bar. The same message is shown once, not stacked. */
export function reportApiError(error: unknown): void {
  const message = apiErrorMessage(error);
  if (!message) return;
  toast.error(message, { id: message });
}
