/**
 * Conflicts the server returns when a customer starts a new application.
 *
 * - ONGOING_APPLICATION_EXISTS: the customer already has an application for this loan that is still open.
 *   The portal asks whether to continue it or start a new one.
 * - APPLICATION_LIMIT_REACHED: the customer has as many open applications as the limit allows.
 */

export type OngoingKind = "LEAD" | "APPLICATION";

/** The customer has an ongoing application for this loan. Continue it, or retry with createNew. */
export class OngoingApplicationError extends Error {
  readonly kind: OngoingKind;
  readonly id: string;

  constructor(kind: OngoingKind, id: string, message?: string) {
    super(message || "You have an ongoing application for this loan.");
    this.name = "OngoingApplicationError";
    this.kind = kind;
    this.id = id;
  }
}

/** The customer cannot start another application because of the ongoing-application limit. */
export class ApplicationLimitError extends Error {
  readonly limit: number;
  readonly ongoing: number;

  constructor(limit: number, ongoing: number, message?: string) {
    super(message || `You can have ${limit} ongoing applications. Finish one before starting another.`);
    this.name = "ApplicationLimitError";
    this.limit = limit;
    this.ongoing = ongoing;
  }
}

type ConflictResponse = {
  response?: { status?: number; data?: Record<string, unknown> };
};

/** Returns the typed conflict when the error is one of the start conflicts, otherwise null. */
export function customerStartConflict(error: unknown): OngoingApplicationError | ApplicationLimitError | null {
  if (error instanceof OngoingApplicationError || error instanceof ApplicationLimitError) return error;
  const response = (error as ConflictResponse | null)?.response;
  if (response?.status !== 409 || !response.data) return null;
  const data = response.data;
  const message = typeof data.message === "string" ? data.message : undefined;

  if (data.code === "ONGOING_APPLICATION_EXISTS" && typeof data.id === "string") {
    const kind: OngoingKind = data.kind === "LEAD" ? "LEAD" : "APPLICATION";
    return new OngoingApplicationError(kind, data.id, message);
  }
  if (data.code === "APPLICATION_LIMIT_REACHED") {
    return new ApplicationLimitError(Number(data.limit ?? 0), Number(data.ongoing ?? 0), message);
  }
  return null;
}
