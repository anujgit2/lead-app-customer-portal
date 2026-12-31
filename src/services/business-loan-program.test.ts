import { test } from "node:test";
import assert from "node:assert/strict";
import { findBusinessLoanProgram } from "./program.service";
import type { Program } from "./program-purpose";

const base: Program = { id: "x", programCode: "x", name: "x", status: "PUBLISHED" };

test("picks the customer business loan by line and audience, not by code", () => {
  const programs: Program[] = [
    { ...base, id: "p", programCode: "business_profile", purpose: "PROFILE", lineCode: "BUSINESS", audiences: ["CUSTOMER", "PARTNER"] },
    { ...base, id: "l", programCode: "business_loan", purpose: "APPLICATION", lineCode: "BUSINESS_LOAN", audiences: ["CUSTOMER", "PARTNER"] },
  ];
  assert.equal(findBusinessLoanProgram(programs).id, "l");
});

test("skips a business loan that only partners may start", () => {
  const programs: Program[] = [
    { ...base, id: "partner", programCode: "business_loan_partner", purpose: "APPLICATION", lineCode: "BUSINESS_LOAN", audiences: ["PARTNER"] },
    { ...base, id: "customer", programCode: "business_loan", purpose: "APPLICATION", lineCode: "BUSINESS_LOAN", audiences: ["CUSTOMER"] },
  ];
  assert.equal(findBusinessLoanProgram(programs).id, "customer");
});

test("refuses when no customer business loan is listed", () => {
  const programs: Program[] = [
    { ...base, purpose: "APPLICATION", lineCode: "HOME_LOAN", audiences: ["CUSTOMER"] },
  ];
  assert.throws(() => findBusinessLoanProgram(programs), (error: unknown) =>
    (error as { status?: number }).status === 404);
});
