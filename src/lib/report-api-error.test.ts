import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { apiErrorMessage } from "@/lib/report-api-error";
import { ApplicationLimitError, OngoingApplicationError } from "@/services/customer-start";

describe("apiErrorMessage", () => {
  it("shows the status message when the server sent no body", () => {
    const error = { isAxiosError: true, message: "Request failed with status code 401", response: { status: 401, data: {} } };
    assert.equal(apiErrorMessage(error), "Request failed with status code 401");
  });

  it("prefers the server's message", () => {
    const error = { isAxiosError: true, message: "Request failed", response: { status: 500, data: { message: "Loan is closed" } } };
    assert.equal(apiErrorMessage(error), "Loan is closed");
  });

  it("shows the application limit", () => {
    assert.equal(apiErrorMessage(new ApplicationLimitError(5, 5, "Limit reached.")), "Limit reached.");
  });

  it("stays silent for an ongoing application, because the dialog asks the customer", () => {
    assert.equal(apiErrorMessage(new OngoingApplicationError("LEAD", "lead-1")), null);
  });
});
