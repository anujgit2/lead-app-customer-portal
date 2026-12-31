import { test } from "node:test";
import assert from "node:assert/strict";
import { customerApplicationPrograms } from "./program-purpose";
import type { Program } from "./program-purpose";

const base: Program = { id: "x", programCode: "x", name: "x", status: "PUBLISHED" };

test("keeps applications with customer audience and drops the rest", () => {
  const programs: Program[] = [
    { ...base, id: "loan", purpose: "APPLICATION", audiences: ["CUSTOMER", "PARTNER"] },
    { ...base, id: "partner-loan", purpose: "APPLICATION", audiences: ["PARTNER"] },
    { ...base, id: "profile", purpose: "PROFILE", audiences: ["CUSTOMER"] },
    { ...base, id: "no-audience", purpose: "APPLICATION" },
  ];
  assert.deepEqual(customerApplicationPrograms(programs).map((p) => p.id), ["loan"]);
});
