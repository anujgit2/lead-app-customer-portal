import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ongoingRoute } from "@/features/loan-application/ongoing-routes";
import type { OngoingApplicationItem } from "@/services/ongoing-applications.service";

const lead = (canContinue: boolean): OngoingApplicationItem => ({
  kind: "LEAD",
  id: "lead-1",
  reference: "ACC00001",
  status: canContinue ? "IN_PROGRESS" : "SUBMITTED",
  updatedAt: null,
  canContinue,
});

const application: OngoingApplicationItem = {
  kind: "APPLICATION",
  id: "app-1",
  reference: "APP-7",
  status: "DRAFT",
  updatedAt: null,
  canContinue: true,
};

describe("ongoingRoute", () => {
  it("views a business lead on its lead page", () => {
    assert.equal(ongoingRoute(lead(true), "view"), "/leads/view/?id=lead-1");
  });

  it("continues an editable business lead in the business form", () => {
    assert.equal(ongoingRoute(lead(true), "continue"), "/apply-for-loan/business/form/?id=lead-1");
  });

  it("falls back to the lead page when a submitted lead is continued", () => {
    assert.equal(ongoingRoute(lead(false), "continue"), "/leads/view/?id=lead-1");
  });

  it("opens a personal application in the resume page for both actions", () => {
    assert.equal(ongoingRoute(application, "view"), "/loan-application/resume?id=app-1");
    assert.equal(ongoingRoute(application, "continue"), "/loan-application/resume?id=app-1");
  });
});
