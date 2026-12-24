import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ApplicationLimitError,
  OngoingApplicationError,
  customerStartConflict,
} from "@/services/customer-start";

const conflict = (data: unknown) => ({ response: { status: 409, data } });

describe("customerStartConflict", () => {
  it("reads an ongoing application so the customer can continue it or start new", () => {
    const found = customerStartConflict(
      conflict({ code: "ONGOING_APPLICATION_EXISTS", kind: "APPLICATION", id: "app-1" })
    );
    assert.ok(found instanceof OngoingApplicationError);
    assert.equal(found.kind, "APPLICATION");
    assert.equal(found.id, "app-1");
  });

  it("reads an ongoing business lead as a lead", () => {
    const found = customerStartConflict(conflict({ code: "ONGOING_APPLICATION_EXISTS", kind: "LEAD", id: "lead-9" }));
    assert.ok(found instanceof OngoingApplicationError);
    assert.equal(found.kind, "LEAD");
  });

  it("reads the limit with its numbers", () => {
    const found = customerStartConflict(
      conflict({ code: "APPLICATION_LIMIT_REACHED", limit: 5, ongoing: 5, message: "Limit reached." })
    );
    assert.ok(found instanceof ApplicationLimitError);
    assert.equal(found.limit, 5);
    assert.equal(found.ongoing, 5);
  });

  it("keeps an already-typed conflict, as thrown by the start call", () => {
    const ongoing = new OngoingApplicationError("LEAD", "lead-3");
    assert.equal(customerStartConflict(ongoing), ongoing);
    const limit = new ApplicationLimitError(5, 5);
    assert.equal(customerStartConflict(limit), limit);
  });

  it("ignores other conflicts and other statuses", () => {
    assert.equal(customerStartConflict(conflict({ code: "SOMETHING_ELSE" })), null);
    assert.equal(customerStartConflict({ response: { status: 500, data: { code: "ONGOING_APPLICATION_EXISTS" } } }), null);
    assert.equal(customerStartConflict(new Error("network down")), null);
  });
});
