import type { RegistrationPolicy } from "@/types";

export type RegisterEntry =
  /** Old application invitation link (`?token=&tenant=`). Handled by the existing invitation flow. */
  | { kind: "application-invitation" }
  | { kind: "broken-application-invitation" }
  /** User-to-user invitation link (`?userInvitation=`). */
  | { kind: "user-invitation"; token: string }
  /** Partner lead invitation kept from the invite link. Opens the form with the invited email fixed. */
  | { kind: "lead-invitation"; token: string; email: string }
  /** A share link. The email is typed by the customer. */
  | { kind: "program-link"; token: string }
  | { kind: "self-serve" }
  | { kind: "invitation-required" }
  | { kind: "closed" };

interface RegisterEntryInput {
  token: string | null;
  tenant: string | null;
  userInvitation: string | null;
  /** Null while the registration config is loading or unavailable. */
  policy: RegistrationPolicy | null;
  /** A pending lead invite from the invite link, with the email it was sent to. */
  leadInvitation?: { token: string; email: string } | null;
  /** A pending program share link. Any customer may register through it. */
  programLink?: string | null;
}

/**
 * The 10-digit Indian mobile the signup form expects, from a stored number such as "+91 98765 43210" or
 * "919876543210". Returns the input trimmed when it cannot be reduced to 10 digits, so the form's own
 * validation still reports it. Returns "" when there is no number.
 */
export function toIndianMobileDigits(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return raw.trim();
}

/**
 * Decides what the register page shows. The server enforces the policy either way;
 * this only keeps the UI in step with it.
 */
export function resolveRegisterEntry(input: RegisterEntryInput): RegisterEntry {
  const { token, tenant, userInvitation, policy, leadInvitation, programLink } = input;

  if (token || tenant) {
    return token && tenant ? { kind: "application-invitation" } : { kind: "broken-application-invitation" };
  }

  if (userInvitation) {
    return { kind: "user-invitation", token: userInvitation };
  }

  if (policy === "CLOSED") return { kind: "closed" };
  if (leadInvitation) {
    return { kind: "lead-invitation", token: leadInvitation.token, email: leadInvitation.email };
  }
  if (programLink) {
    return { kind: "program-link", token: programLink };
  }
  if (policy === "INVITE_ONLY") return { kind: "invitation-required" };
  return { kind: "self-serve" };
}
