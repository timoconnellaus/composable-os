// The fields a formula may read: core objects' fields and an object's own. Part of the extension manifest (`../manifest.ts`).
import { formulaTypeOf } from "../field-types.ts";
import { type FormulaFieldRef, PUBLISHED_FORMULA_FIELDS } from "../formula/compile.ts";
import { isRestrictedField } from "../restricted-fields.ts";
import type { FieldManifest } from "./fields.ts";
import type { CORE_OBJECT_NAMES } from "./names.ts";

/**
 * Core fields formulas on core objects can read, by formula type. The host checks this list
 * against its field registry (packages/core/test/sdk-core-fields.test.ts), so the SDK and the
 * testing harness agree with the host without depending on it.
 */
export const CORE_FORMULA_FIELDS: Record<
  (typeof CORE_OBJECT_NAMES)[number],
  Record<string, "text" | "number" | "boolean" | "date" | "datetime">
> = {
  person: {
    id: "text",
    displayName: "text",
    givenName: "text",
    familyName: "text",
    primaryEmail: "text",
    primaryPhone: "text",
    jobTitle: "text",
    organisationId: "text",
    organisationName: "text",
    location: "text",
    timezone: "text",
    ownerId: "text",
    createdAt: "datetime",
    updatedAt: "datetime",
  },
  organisation: {
    id: "text",
    name: "text",
    primaryDomain: "text",
    website: "text",
    industry: "text",
    parentId: "text",
    parentName: "text",
    ownerId: "text",
    currentPeopleCount: "number",
    createdAt: "datetime",
    updatedAt: "datetime",
  },
  activity: {
    id: "text",
    type: "text",
    subject: "text",
    body: "text",
    occurredAt: "datetime",
    authorUserId: "text",
    authorActor: "text",
    createdAt: "datetime",
  },
  task: {
    id: "text",
    title: "text",
    notes: "text",
    dueAt: "datetime",
    status: "text",
    completedAt: "datetime",
    assigneeId: "text",
    createdBy: "text",
    createdAt: "datetime",
    updatedAt: "datetime",
  },
};

/**
 * The environment a formula of an object's own field compiles in, as on the host
 * (formulaEnvironment): its fields, every record's timestamps and, on a publishable object, when
 * its current version went live and its number (ADR 0706).
 */
export function objectFormulaEnvironment(object: {
  fields: Record<string, FieldManifest>;
  publishable?: unknown;
}): Record<string, FormulaFieldRef> {
  return {
    createdAt: { type: "datetime", sql: '"created_at"' },
    updatedAt: { type: "datetime", sql: '"updated_at"' },
    ...(object.publishable ? PUBLISHED_FORMULA_FIELDS : {}),
    ...formulaFields(object.fields),
  };
}

/** Formula environment for a set of field manifests (formula fields compile on demand). */
export function formulaFields(
  fields: Record<string, FieldManifest>,
): Record<string, FormulaFieldRef> {
  const env: Record<string, FormulaFieldRef> = {};
  for (const [name, field] of Object.entries(fields)) {
    // A restricted value is in no view, so no formula reads it (ADR 0811).
    if (isRestrictedField(field)) continue;
    if (field.type === "formula") {
      env[name] = { expression: field.expression ?? "" };
      continue;
    }
    const type = formulaTypeOf(field.type, field.many);
    if (type) env[name] = { type, sql: `"${name}"` };
  }
  return env;
}
