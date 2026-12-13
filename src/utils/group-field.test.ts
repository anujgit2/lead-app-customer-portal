import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { NewLoanProduct } from "@/types";
import { mapNewTemplateToOld } from "./template-mapper";
import { normalizeTemplateJson } from "./program-mapper";
import { buildTemplateSchema, mergeTemplateDefaults } from "./schema-builder";
import { groupItemTitle } from "./group-field";
import { formValuesToProfileData, profileDataToFormValues } from "@/features/profiles/utils/profile-data";
import { collectReviewItems } from "@/features/loan-application/review-helpers";

/** Same shape as the starter Individual Profile's "Existing Loans" question. */
const program = {
  programCode: "individual_profile",
  name: "Individual Profile",
  optionSets: {
    YES_NO: [
      { value: "YES", ui: { label: "Yes" } },
      { value: "NO", ui: { label: "No" } },
    ],
  },
  forms: [
    {
      formCode: "profile",
      formName: "Profile",
      templateVersion: 1,
      displayOrder: 1,
      required: true,
      visible: true,
      repeatable: false,
      sections: [
        {
          code: "existing_obligations",
          displayOrder: 1,
          ui: { title: "Existing Loans" },
          fields: [
            {
              key: "hasExistingLoans",
              type: "select",
              required: true,
              optionsRef: "YES_NO",
              ui: { label: "Do you have any existing loans?" },
            },
            {
              key: "existingLoans",
              type: "group",
              required: false,
              minItems: 1,
              maxItems: 2,
              visibleIf: { field: "hasExistingLoans", op: "eq", value: "YES" },
              requiredIf: { field: "hasExistingLoans", op: "eq", value: "YES" },
              ui: { label: "Existing Loans", itemLabel: "Existing Loan {index}", addButtonLabel: "Add another" },
              fields: [
                { key: "lender", type: "text", required: true, ui: { label: "Lender Name" } },
                { key: "monthlyEmi", type: "currency", required: true, ui: { label: "Monthly EMI" } },
              ],
            },
          ],
        },
      ],
    },
  ],
} as unknown as NewLoanProduct;

const template = mapNewTemplateToOld(program).templates[0];
const group = template.sections[0].fields[1];
const schema = buildTemplateSchema(template);

function parse(section: Record<string, unknown>) {
  return schema.safeParse({ existing_obligations: section });
}

function issuePaths(section: Record<string, unknown>): string[] {
  const result = parse(section);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

describe("group fields", () => {
  it("maps sub-fields, item limits and labels from the config", () => {
    assert.equal(group.type, "group");
    assert.deepEqual(group.fields?.map((sub) => sub.name), ["lender", "monthlyEmi"]);
    assert.equal(group.minItems, 1);
    assert.equal(group.maxItems, 2);
    assert.equal(group.addButtonLabel, "Add another");
    assert.equal(groupItemTitle(group, 1), "Existing Loan 2");
  });

  it("is not flagged as unsupported by the playground mapper", () => {
    const result = normalizeTemplateJson({ formCode: "f", sections: [{ code: "s", fields: [
      { name: "loans", label: "Loans", type: "group", fields: [{ name: "lender", label: "Lender", type: "text" }] },
    ] }] });
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.templates[0].sections[0].fields[0].fields?.map((sub) => sub.name), ["lender"]);
  });

  it("starts empty and skips validation while the group is hidden", () => {
    const defaults = mergeTemplateDefaults(template, undefined);
    assert.deepEqual((defaults.existing_obligations as Record<string, unknown>).existingLoans, []);
    assert.deepEqual(issuePaths({ hasExistingLoans: "NO", existingLoans: [{ lender: "" }] }), []);
  });

  it("requires an item and its required sub-fields once the rule matches", () => {
    assert.deepEqual(issuePaths({ hasExistingLoans: "YES", existingLoans: [] }), [
      "existing_obligations.existingLoans",
    ]);
    assert.deepEqual(issuePaths({ hasExistingLoans: "YES", existingLoans: [{ lender: "", monthlyEmi: "" }] }), [
      "existing_obligations.existingLoans.0.lender",
      "existing_obligations.existingLoans.0.monthlyEmi",
    ]);
    assert.deepEqual(issuePaths({ hasExistingLoans: "YES", existingLoans: [{ lender: "HDFC", monthlyEmi: 12000 }] }), []);
  });

  it("enforces maxItems", () => {
    const loan = { lender: "HDFC", monthlyEmi: 1 };
    assert.deepEqual(issuePaths({ hasExistingLoans: "YES", existingLoans: [loan, loan, loan] }), [
      "existing_obligations.existingLoans",
    ]);
  });

  it("saves items keyed by sub-field and drops blank items", () => {
    const values = {
      existing_obligations: {
        hasExistingLoans: "YES",
        existingLoans: [{ lender: "HDFC", monthlyEmi: "12000" }, { lender: "", monthlyEmi: "" }],
      },
    };
    const data = formValuesToProfileData(template, values);
    const saved = JSON.stringify(data);
    assert.match(saved, /"existingLoans":\[\{"lender":"HDFC","monthlyEmi":12000\}\]/);

    const loaded = profileDataToFormValues(template, data) as Record<string, Record<string, unknown>>;
    assert.deepEqual(loaded.existing_obligations.existingLoans, [{ lender: "HDFC", monthlyEmi: 12000 }]);
  });

  it("lists each item's answers on the review screen", () => {
    const { items } = collectReviewItems(template.sections[0].fields, {
      hasExistingLoans: "YES",
      existingLoans: [{ lender: "HDFC", monthlyEmi: 12000 }],
    });
    assert.deepEqual(
      items.map((item) => item.label),
      ["Do you have any existing loans?", "Existing Loan 1 · Lender Name", "Existing Loan 1 · Monthly EMI"]
    );
  });
});
