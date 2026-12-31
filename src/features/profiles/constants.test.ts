import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newProfileHref, profileTypeForProgram } from "@/features/profiles/constants";
import type { Program } from "@/services/program-purpose";

const base: Program = { id: "p-1", programCode: "biz", name: "Biz", status: "PUBLISHED" };

describe("profileTypeForProgram", () => {
  it("is BUSINESS when the backend says the subject is a business", () => {
    assert.equal(profileTypeForProgram({ ...base, profileSubject: "BUSINESS" }), "BUSINESS");
  });

  it("is INDIVIDUAL otherwise", () => {
    assert.equal(profileTypeForProgram({ ...base, profileSubject: "PERSON" }), "INDIVIDUAL");
  });

  it("does not read the business name from the line", () => {
    assert.equal(profileTypeForProgram({ ...base, lineCode: "BUSINESS" }), "INDIVIDUAL");
  });
});

describe("newProfileHref", () => {
  it("passes the profile type in the link", () => {
    const href = newProfileHref({ ...base, profileSubject: "BUSINESS", lineCode: "BUSINESS", purpose: "PROFILE" });
    assert.equal(new URL(href, "http://x").searchParams.get("type"), "business");
  });
});
