import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isPublicPagePath } from "@/lib/session";

describe("isPublicPagePath", () => {
  it("treats sign-in, public apply and invite pages as public", () => {
    for (const path of ["/", "/auth/login/", "/auth/register", "/apply", "/apply/", "/apply/abc", "/lead-invite/x", "/s/token", "/shared/link", "/t/tenant"]) {
      assert.equal(isPublicPagePath(path), true, path);
    }
  });

  it("treats signed-in pages as private, including /apply-for-loan", () => {
    for (const path of [
      "/apply-for-loan/business/form/",
      "/apply-for-loan/business/",
      "/apply-for-loan/",
      "/applications/",
      "/documents/",
      "/profile/",
    ]) {
      assert.equal(isPublicPagePath(path), false, path);
    }
  });
});
