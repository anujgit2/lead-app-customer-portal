import type { FormField } from "@/types";
import { isPlainObject } from "@/utils/address-field";
import { buildGroupItemDefaults } from "@/utils/schema-builder";

type ChildNormalizer = (sub: FormField, value: unknown) => unknown;

/**
 * Converts a `group` field's value (a list of items keyed by sub-field name) between
 * the form and the API. Each sub-field goes through `normalizeChild`, the same per-type
 * conversion a top-level field gets.
 *
 * - `out` (form → API): blank items are dropped; an empty list becomes `undefined`.
 * - `in` (API → form): every item is filled with empty sub-field values, so inputs stay controlled.
 */
export function normalizeGroupValue(
  field: FormField,
  value: unknown,
  direction: "in" | "out",
  normalizeChild: ChildNormalizer
): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(value)) return direction === "in" ? [] : undefined;
  const subfields = field.fields ?? [];
  const items = value.filter(isPlainObject).map((item) => {
    const next: Record<string, unknown> = direction === "in" ? buildGroupItemDefaults(field) : {};
    for (const sub of subfields) {
      const normalized = normalizeChild(sub, item[sub.name]);
      if (normalized !== undefined) next[sub.name] = normalized;
    }
    return next;
  });
  if (direction === "in") return items;
  const kept = items.filter((item) => Object.keys(item).length > 0);
  return kept.length > 0 ? kept : undefined;
}

/** Card title for one item: the authored `itemLabel` with `{index}` as the 1-based number. */
export function groupItemTitle(field: FormField, index: number): string {
  const n = String(index + 1);
  return field.itemLabel ? field.itemLabel.replace(/\{index\}/g, n) : `${field.label} ${n}`;
}
