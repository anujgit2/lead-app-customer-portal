import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { programsInCategory, purposeOf, type Program } from "@/services/program-purpose";

const base = { programCode: "x", name: "x", status: "PUBLISHED" };

describe("purposeOf", () => {
  it("uses the purpose the backend sends", () => {
    assert.equal(purposeOf({ ...base, id: "1", purpose: "PROFILE" }), "PROFILE");
  });

  it("counts a program without a purpose as an application", () => {
    assert.equal(purposeOf({ ...base, id: "1" }), "APPLICATION");
  });
});

describe("programsInCategory", () => {
  const programs: Program[] = [
    { ...base, id: "loan", purpose: "APPLICATION" },
    { ...base, id: "profile", purpose: "PROFILE" },
    { ...base, id: "", purpose: "APPLICATION" },
  ];

  it("keeps the programs of the purpose that have an id", () => {
    assert.deepEqual(
      programsInCategory(programs, "APPLICATION").map((p) => p.id),
      ["loan"]
    );
    assert.deepEqual(
      programsInCategory(programs, "PROFILE").map((p) => p.id),
      ["profile"]
    );
  });
});
