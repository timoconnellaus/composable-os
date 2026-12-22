// The extension field types (ADR 0023) and the facts about them both the SDK and the host need:
// the formula type a field reads as, and which type changes are lossless. Storage, validation,
// filter operators, CSV mapping and widgets live in the host's field-type registry
// (`@composable-os/core`, fields/field-types.ts), keyed by these names.
import type { FormulaType } from "./formula/ast.ts";

export const FIELD_TYPES = [
  "text",
  "longText",
  "number",
  "currency",
  "percent",
  "date",
  "datetime",
  "boolean",
  "select",
  "multiSelect",
  "relation",
  "user",
  "email",
  "phone",
  "url",
  "formula",
  // A JSON document checked against a schema the field declares (stage 41, ADR 0445).
  "document",
  // An IANA time zone name (`Asia/Bangkok`), checked against the runtime's list of zones. Left
  // empty on a new record, the host fills in the deployment's zone (ADR 0460).
  "timezone",
  // Structured prose: a document with the platform's one rich text schema (stage 28, ADR 0440).
  "richText",
  // A record's address in its object (`summer-launch`): lowercase words joined by hyphens,
  // unique among the object's live records, made from the title when left empty (ADR 0442).
  "slug",
  // A picture from the media library, with alt text and a focal point (stage 28, ADR 0444).
  "image",
  // A video from the media library, held in Cloudflare Stream, played only with a token the host
  // signs (stage 42, ADR 0475).
  "video",
  // One of the business's checklist templates, by id (stage 45 step 4b, ADR 0650): an active one
  // is checked on write. Named by an object's `checklists` declaration.
  "checklist",
  // A country by its ISO 3166-1 alpha-2 code (`AU`), checked against the assigned codes; picked
  // by its name in the admin. Left empty on a new record, the host fills in the business's
  // country when one is set (ADR 0023, amended 2026-12-01).
  "country",
  // A record file (ADR 0834, amended 2026-12-16): the id (`fil_…`) of a photo or PDF a person
  // uploaded (POST /api/files), which the host attaches to the record when the value is written.
  // Its readers are exactly the record's; it goes with the record.
  "file",
] as const;
export type FieldTypeName = (typeof FIELD_TYPES)[number];

/** What a formula sees when it reads a field of this type (null: not readable from formulas). */
export function formulaTypeOf(
  type: FieldTypeName,
  many = false,
): Exclude<FormulaType, "null"> | null {
  switch (type) {
    case "text":
    case "longText":
    case "select":
    case "user":
    case "email":
    case "phone":
    case "url":
    case "timezone":
    case "country":
    case "slug":
    case "checklist":
      return "text";
    case "relation":
      return many ? null : "text";
    case "number":
    case "currency":
    case "percent":
      return "number";
    case "boolean":
      return "boolean";
    case "date":
      return "date";
    case "datetime":
      return "datetime";
    case "multiSelect":
    case "formula":
    case "document":
    case "richText":
    case "image":
    case "video":
    case "file":
      return null;
  }
}

/**
 * Type changes the reconciler accepts: the stored values stay valid and keep their meaning.
 * Anything else is refused with a suggestion to add a new field and migrate.
 */
export const LOSSLESS_TYPE_CHANGES: Readonly<Record<FieldTypeName, readonly FieldTypeName[]>> = {
  // A text field may become a time zone or a country (ADR 0023, amended 2026-12-01): its values
  // stay as they were, are shown, and are checked once they are written again.
  text: ["longText", "timezone", "country"],
  longText: [],
  number: ["currency", "percent"],
  currency: ["number"],
  percent: ["number"],
  date: ["datetime"],
  datetime: [],
  boolean: [],
  select: ["text", "longText"],
  multiSelect: [],
  relation: [],
  user: [],
  email: ["text", "longText"],
  phone: ["text", "longText"],
  url: ["text", "longText"],
  formula: [],
  document: [],
  timezone: ["text", "longText"],
  richText: [],
  slug: ["text", "longText"],
  image: [],
  video: [],
  checklist: [],
  country: ["text", "longText"],
  file: [],
};

export function isLosslessChange(from: FieldTypeName, to: FieldTypeName): boolean {
  return from === to || LOSSLESS_TYPE_CHANGES[from].includes(to);
}
