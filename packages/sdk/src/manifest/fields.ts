// A field in a manifest: its schema, formats and options. Part of the extension manifest (`../manifest.ts`).

import { z } from "zod";
import { FIELD_TYPES, type FieldTypeName } from "../field-types.ts";

export const optionSchema = z.object({
  value: z.string().min(1).max(100),
  label: z.string().min(1).max(100),
  color: z.string().max(20).optional(),
  requires: z.array(z.string().max(80)).max(20).optional(),
  fixed: z.boolean().optional(),
});

/** Display formats a field may declare (`format`), and the field types each one fits. */
export const FIELD_FORMATS = [
  "timeOfDay",
  "timeOfDayEnd",
  "weekday",
  "order",
  "record",
  "reason",
  // Where something is (ADR 0023, amended 2026-12-01): a text field holding a state or region,
  // or a postcode, of the country in the `country` field `countryField` names. Unlike the other
  // formats these are checked: a region against the country's list where it is known, a
  // postcode against the country's format where it is known.
  "region",
  "postcode",
  // The first line of a street address (ADR 1690): a text field drawn as the one address field,
  // with the fields `addressFields` names as its other parts. Nothing more is checked: each part
  // keeps its own type and format.
  "address",
  // A web address people are sent to (ADR 2141): checked, only http or https.
  "web",
] as const;

/** The other parts of an address, by the field of the same object that holds each (ADR 1690). */
export const ADDRESS_PARTS = ["line2", "city", "region", "postalCode", "country"] as const;
export type AddressPart = (typeof ADDRESS_PARTS)[number];
export type FieldFormat = (typeof FIELD_FORMATS)[number];
export const FORMAT_TYPES: Record<FieldFormat, readonly FieldTypeName[]> = {
  // A text field holds it as `HH:MM` (a recurring rule's start time, COS-61), checked by the host.
  timeOfDay: ["number", "text"],
  timeOfDayEnd: ["number"],
  weekday: ["number"],
  order: ["text"],
  record: ["text"],
  reason: ["text"],
  region: ["text"],
  postcode: ["text"],
  address: ["text"],
  web: ["url"],
};

export const fieldManifestSchema = z.object({
  type: z.enum(FIELD_TYPES),
  label: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  track: z.literal("timeline").optional(),
  renamedFrom: z.string().max(40).optional(),
  required: z.boolean().optional(),
  readOnly: z.boolean().optional(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  options: z.array(optionSchema).max(200).optional(),
  editableOptions: z.boolean().optional(),
  default: z.union([z.string().max(1000), z.number(), z.boolean()]).optional(),
  defaultSetting: z.string().max(40).optional(),
  personApproves: z.boolean().optional(),
  // Stage 168 (ADR 2280): a location may have its own value of it.
  byLocation: z.boolean().optional(),
  // Stage 59 (ADR 0865): states in which the field does not change but by the pack's own tools.
  lockedIn: z.array(z.string().min(1).max(100)).min(1).max(20).optional(),
  // Its records move through its values: a board groups by it (ADR 1051).
  board: z.boolean().optional(),
  // Stage 54 step 2 (ADR 0811): only those granted this restricted permission of the pack read it.
  restricted: z.string().max(80).optional(),
  // A file field (ADR 0834, amended 2026-12-16): an agent may read its bytes on a test environment.
  agentReads: z.literal("testEnvironment").optional(),
  // A file field a member's own file goes in (stage 150, ADR 2100), and who among the staff opens a
  // private one.
  members: z.enum(["shared", "private"]).optional(),
  readers: z.string().max(80).optional(),
  to: z.string().max(80).optional(),
  many: z.boolean().optional(),
  expression: z.string().max(2000).optional(),
  // How a value reads to a person (ADR 0023, amended 2026-11-30): a number field holding minutes
  // after midnight shows as a clock time (`timeOfDay`, or `timeOfDayEnd` for an upper bound, where
  // 1440 is the end of the day), and so does a text field holding `HH:MM` (`timeOfDay`, COS-61:
  // picked with the time picker, and refused by the host when it is not a real time), one holding 1 Monday to 7 Sunday as the day's name (`weekday`); a
  // text field holding an order's id shows as a link to the order (`order`), one holding the id of
  // a record of one of `refersTo`'s objects as that record's name (`record`). Storage, validation
  // and filters are the type's, unchanged.
  format: z.enum(FIELD_FORMATS).optional(),
  refersTo: z.array(z.string().max(80)).min(1).max(10).optional(),
  // A `region` or `postcode` format: the `country` field of the same object it is of.
  countryField: z.string().max(40).optional(),
  // An `address` format: the fields of the same object that hold the address's other parts
  // (ADR 1690). A part it leaves out is not asked for.
  addressFields: z
    .object({
      line2: z.string().max(40).optional(),
      city: z.string().max(40).optional(),
      region: z.string().max(40).optional(),
      postalCode: z.string().max(40).optional(),
      country: z.string().max(40).optional(),
    })
    .strict()
    .optional(),
  // A datetime field: the `timezone` field of the same object its times are in (ADR 0460, amended
  // 2026-12-08), for an object with two or more. With one, its datetimes are in it.
  zoneField: z.string().max(40).optional(),
  // A text field that keeps a user's or a related record's name as it was then (ADR 0023,
  // amended 2026-11-30): the generic pages show it only in place of that field's value once the
  // user or record is gone, never beside it as a second row ("Marked by (name)").
  snapshotOf: z.string().max(40).optional(),
  // A text field the host numbers (ADR 1870): each new record gets the next number after `prefix`.
  numbered: z
    .object({
      prefix: z
        .string()
        .regex(/^[A-Z][A-Z0-9-]{0,9}$/)
        .optional(),
      from: z.number().int().min(1).max(1_000_000).optional(),
    })
    .strict()
    .optional(),
  // The host's own bookkeeping (a key, a hash, an id it chose): never shown on the admin's
  // generic record pages, lists or forms (ADR 0023, amended 2026-11-30). Operations, MCP and a
  // pack's blocks still read it.
  internal: z.boolean().optional(),
  // A field added to another extension's object: customers read it with that object's own
  // signedIn or customerVia declaration, of the records it opens (ADR 0402, amended 2026-12-22).
  readWith: z
    .array(z.enum(["signedIn", "customerVia"]))
    .min(1)
    .max(2)
    .optional(),
  // Number fields' bounds (stage 41).
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
  step: z.number().finite().positive().optional(),
  // Document fields (ADR 0445): the schema is checked by checkDocumentSchema, with its paths.
  schema: z.record(z.string(), z.unknown()).optional(),
  maxBytes: z.number().int().optional(),
  // Rules on its content the host checks on write or at publish (ADR 1340): checkDocumentRules.
  rules: z.array(z.unknown()).optional(),
  paths: z
    .record(
      z.string().max(40),
      z
        .object({
          label: z.string().min(1).max(100),
          path: z.string().min(1).max(200),
          count: z.boolean().optional(),
          description: z.string().max(1000).optional(),
        })
        .strict(),
    )
    .optional(),
});
export type FieldManifest = z.infer<typeof fieldManifestSchema>;

/** Whether `value` is a whole number of `step`s from `from` (with room for binary fractions). */
export function onStep(value: number, from: number, step: number): boolean {
  const steps = (value - from) / step;
  return Math.abs(steps - Math.round(steps)) < 1e-9;
}

/** Field names a publishable object's records get from the host (ADR 0446). */
export const PUBLISHED_FIELD_NAMES = [
  "publishedVersion",
  "publishedAt",
  // Stage 28 (ADR 0441): where the record is (draft, scheduled, published, unpublished) and
  // when a scheduled publish goes live.
  "publishState",
  "publishAt",
] as const;
