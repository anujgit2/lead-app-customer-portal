import test from "node:test";
import assert from "node:assert/strict";
import { parseTenantUi, sortFieldsByOrder } from "@/features/tenant-ui/parse-ui-config";

test("fields are sorted by their order, lowest first", () => {
  const fields = [
    { key: "a", order: 3 },
    { key: "b", order: 1 },
    { key: "c", order: 2 },
  ];
  assert.deepEqual(sortFieldsByOrder(fields).map((field) => field.key), ["b", "c", "a"]);
});

test("fields without an order follow the ordered ones, in their given order", () => {
  const fields = [
    { key: "x" },
    { key: "b", order: 2 },
    { key: "y" },
    { key: "a", order: 1 },
  ];
  assert.deepEqual(sortFieldsByOrder(fields).map((field) => field.key), ["a", "b", "x", "y"]);
});

test("sorting does not change the array it was given", () => {
  const fields = [{ key: "a", order: 2 }, { key: "b", order: 1 }];
  sortFieldsByOrder(fields);
  assert.deepEqual(fields.map((field) => field.key), ["a", "b"]);
});

test("the config parser reads order and returns signup fields in that order", () => {
  const config = parseTenantUi({
    forms: {
      signup: {
        fields: [
          { key: "email", order: 2 },
          { key: "fullName", order: 1 },
          { key: "phone", order: 3 },
          { key: "password" },
        ],
      },
    },
  });
  const keys = config.forms.signup.fields.map((field) => field.key);
  assert.deepEqual(keys.slice(0, 3), ["fullName", "email", "phone"]);
  assert.equal(config.forms.signup.fields[0].order, 1);
});

test("signup uses first and last name fields when the config lists both", () => {
  const config = parseTenantUi({
    forms: {
      signup: {
        fields: [
          { key: "firstName", label: "First name", order: 1, width: "half" },
          { key: "lastName", label: "Last name", order: 2, width: "half" },
          { key: "email", label: "Email", order: 3 },
          { key: "phone", label: "Mobile number", order: 4 },
          { key: "password", label: "Password", order: 6 },
          { key: "acceptTerms", label: "I agree", order: 7, type: "checkbox" },
        ],
      },
    },
  });
  const keys = config.forms.signup.fields.map((field) => field.key);
  assert.deepEqual(keys, ["firstName", "lastName", "email", "phone", "password", "acceptTerms"]);
  assert.equal(config.forms.signup.fields[0].width, "half");
});

test("signup falls back to a full name field when only one of first or last name is configured", () => {
  const config = parseTenantUi({
    forms: {
      signup: {
        fields: [
          { key: "firstName", order: 1 },
          { key: "email", order: 2 },
          { key: "phone", order: 3 },
          { key: "password", order: 4 },
        ],
      },
    },
  });
  const keys = config.forms.signup.fields.map((field) => field.key);
  assert.equal(keys.includes("firstName"), false);
  assert.equal(keys.includes("lastName"), false);
  assert.equal(keys.includes("fullName"), true);
});
