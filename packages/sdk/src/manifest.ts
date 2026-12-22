// The extension manifest: the JSON form of an extension (no handlers, tool schemas as JSON
// Schema). The host evaluates an extension in the sandbox to get its manifest, then validates,
// diffs and reconciles the manifest. `validateManifest` is the contract check `extension.check`
// runs; it returns structured issues a model can act on.
import { z } from "zod";
import {
  ACKNOWLEDGE_NOTICE_BODY_MAX,
  ACKNOWLEDGE_NOTICE_TITLE_MAX,
  ACKNOWLEDGE_REMINDER_MAX_DAYS,
  MUST_READ_SCHEMA,
} from "./acknowledge.ts";
import {
  agreementsManifestSchema,
  checkObjectAgreements,
  checkObjectHealthNotes,
  healthNotesManifestSchema,
} from "./agreements.ts";
import { allowanceManifestSchema, checkObjectAllowance } from "./allowance.ts";
import { checkArchetypeMark } from "./archetypes/mark.ts";
import { automationManifestSchema } from "./automation.ts";
import { checkAutomation, laterObject } from "./automation-check.ts";
import { checkObjectBehaviour } from "./behaviour.ts";
import { billableManifestSchema, checkObjectBillable } from "./billable.ts";
import { checkObjectByHand } from "./by-hand.ts";
import { calendarEntryManifestSchema, checkObjectCalendarEntry } from "./calendar-entry.ts";
import {
  capacityManifestSchema,
  checkObjectCapacity,
  checkObjectClaims,
  claimsManifestSchema,
} from "./capacity.ts";
import { checklistsManifestSchema, checkObjectChecklists } from "./checklists.ts";
import {
  type Extension,
  HOST_MODULES,
  type HostModuleName,
  PAGE_WIDTHS,
  STAGE_TYPES,
  SUPPORTED_CONTRACT_VERSIONS,
  TODAY_ITEM_COMPARES,
  TODAY_ITEM_FORMATS,
  TOOL_AUDIENCES,
  TOOL_RISKS,
} from "./contract.ts";
import { checkObjectDiscount, discountManifestSchema } from "./discount.ts";
import {
  checkDocumentSchema,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MAX_PATHS,
  type DocumentSchema,
  documentPathNode,
} from "./document.ts";
import { checkDocumentRules } from "./document-rules.ts";
import { FIELD_TYPES, type FieldTypeName, formulaTypeOf } from "./field-types.ts";
import { checkFileFields } from "./file-fields.ts";
import { checkFormula, type FormulaFieldRef, PUBLISHED_FORMULA_FIELDS } from "./formula/compile.ts";
import { checkObjectIntake, intakeManifestSchema } from "./intake.ts";
import { journeySignalIssues, journeySignalsManifestSchema } from "./journey-signals.ts";
import { checkLayouts } from "./layouts.ts";
import {
  agreeManifestSchema,
  checkObjectLocated,
  LOCATION_OBJECT,
  locatedManifestSchema,
} from "./located.ts";
import { measureIssues, measuresManifestSchema } from "./measures.ts";
import { messageBlankIssues, messageBlanksManifestSchema } from "./message-blanks.ts";
import { TERM_KEYS, unknownTermsIn } from "./messages.ts";
import { checkRoleMine, mineManifestSchema } from "./mine.ts";
import { checkObjectOccupies, occupiesManifestSchema } from "./occupies.ts";
import { checkObjectParties, partiesManifestSchema } from "./parties.ts";
import { declaredPath, mergeParts, partIssues } from "./parts.ts";
import { checkObjectRecurring, recurringManifestSchema } from "./recurring.ts";
import { renamedMessage } from "./renamed.ts";
import { checkRestrictedFields, isRestrictedField } from "./restricted-fields.ts";
import { routineMailIssues, routineMailManifestSchema } from "./routine-mail.ts";
import { checkObjectSellable, sellableManifestSchema } from "./sellable.ts";
import { checkObjectStaffed, staffedManifestSchema } from "./staffed.ts";
import { checkObjectStates, resolveFieldPath, statesManifestSchema } from "./states.ts";
import {
  checkObjectStock,
  checkObjectStockMoves,
  stockManifestSchema,
  stockMovesManifestSchema,
} from "./stock.ts";
import { checkObjectTeam, teamManifestSchema } from "./team.ts";
import { PACK_TIERS } from "./tier.ts";
import { checkObjectUnique, uniqueManifestSchema } from "./unique.ts";
import { checkObjectWorkedOn, workedOnManifestSchema } from "./worked-on.ts";

export const EXTENSION_ID_RE = /^[a-z][a-z0-9]{1,29}$/;
export const OBJECT_NAME_RE = /^[a-z][a-z0-9]{0,29}$/;
export const FIELD_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
export const TOOL_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const OPERATION_RE = /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/;

/** Core objects extension fields can target, and which extension objects may not be named. */
export const CORE_OBJECT_NAMES = ["person", "organisation", "activity", "task"] as const;
const RESERVED_OBJECT_NAMES = new Set([
  ...CORE_OBJECT_NAMES,
  "affiliation",
  "user",
  "users",
  "tag",
  "tags",
  "view",
  "audit",
  "record",
]);
const RESERVED_EXTENSION_IDS = new Set([
  "core",
  "ops",
  "rec",
  "x",
  "sdk",
  "system",
  "record",
  "extension",
]);
/** Field names every record already has. */
export const RESERVED_FIELD_NAMES = new Set([
  "id",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "createdBy",
  "deletedBy",
  "tags",
]);
// The record's own times: fields every record has, set by the host, that a customer
// declaration's read may list beside its own fields (when their record was made or changed).
export const CUSTOMER_READ_HOST_FIELDS: ReadonlySet<string> = new Set(["createdAt", "updatedAt"]);
/** Operation prefixes no extension may be granted. */
export const FORBIDDEN_OPERATION_PREFIXES = ["extension.", "policy.", "user.", "audit."] as const;
const TEXT_LIKE: FieldTypeName[] = ["text", "email", "phone", "url", "select"];
/** Objects relations may point at. */
export const RELATION_CORE_TARGETS = ["person", "organisation", "task", LOCATION_OBJECT] as const;

const optionSchema = z.object({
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
] as const;

/** The other parts of an address, by the field of the same object that holds each (ADR 1690). */
export const ADDRESS_PARTS = ["line2", "city", "region", "postalCode", "country"] as const;
export type AddressPart = (typeof ADDRESS_PARTS)[number];
export type FieldFormat = (typeof FIELD_FORMATS)[number];
const FORMAT_TYPES: Record<FieldFormat, readonly FieldTypeName[]> = {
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
  // Stage 59 (ADR 0865): states in which the field does not change but by the pack's own tools.
  lockedIn: z.array(z.string().min(1).max(100)).min(1).max(20).optional(),
  // Its records move through its values: a board groups by it (ADR 1051).
  board: z.boolean().optional(),
  // Stage 54 step 2 (ADR 0811): only those granted this restricted permission of the pack read it.
  restricted: z.string().max(80).optional(),
  // A file field (ADR 0834, amended 2026-12-16): an agent may read its bytes on a test environment.
  agentReads: z.literal("testEnvironment").optional(),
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

// One condition of `when` (ADRs 0438 and 0689): a state of the record, or of the one `via` points
// to; or `via` alone, that the record it points to is public; or a tick box of the record with
// `is` (false: not ticked, empty included). Which shapes hold is checked below.
const readConditionSchema = z
  .object({
    via: z.string().max(40).optional(),
    field: z.string().max(40).optional(),
    in: z.array(z.string().max(100)).min(1).max(20).optional(),
    is: z.boolean().optional(),
  })
  .strict();

const readDeclarationSchema = z
  .object({
    read: z.array(z.string().max(40)).min(1).max(100),
    // One condition, or up to three that must all hold (ADR 0689).
    when: z.union([readConditionSchema, z.array(readConditionSchema).min(1).max(3)]).optional(),
  })
  .strict();

/** A `when` as its list of conditions, all of which must hold (ADR 0689). */
export function whenConditions<C>(when: C | readonly C[] | undefined): readonly C[] {
  if (when === undefined) return [];
  return Array.isArray(when) ? when : [when as C];
}

export const stagesManifestSchema = z.object({
  field: z.string().max(40),
  stage: z.object({
    type: z.string().max(40),
    order: z.string().max(40),
    requiredFields: z.string().max(40).optional(),
    probability: z.string().max(40).optional(),
    group: z.string().max(40).optional(),
  }),
  group: z.string().max(40).optional(),
  probability: z.object({ field: z.string().max(40), overridden: z.string().max(40) }).optional(),
  closedDate: z.string().max(40).optional(),
  status: z.string().max(40).optional(),
  defaultGroupSetting: z.string().max(40).optional(),
  requiredByType: z
    .partialRecord(z.enum(STAGE_TYPES), z.array(z.string().max(40)).max(50))
    .optional(),
});
export type StagesManifest = z.infer<typeof stagesManifestSchema>;

export /** The words of one notice the host sends for an acknowledged object (ADR 0706). */
const ackNotice = z
  .object({
    title: z.string().trim().min(1).max(ACKNOWLEDGE_NOTICE_TITLE_MAX),
    body: z.string().trim().min(1).max(ACKNOWLEDGE_NOTICE_BODY_MAX).optional(),
  })
  .strict();

/** A place key (ADR 1000): one camelCase word, as a screen's key. */
export const PLACE_KEY_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
const PLACE_KEY_MESSAGE =
  "A place key is one camelCase word of letters and digits, starting lowercase (bookings, people)";

/** Where a screen or a list is suggested for (ADR 1000): see `PlaceSuggestion`. */
export const placeManifestSchema = z
  .object({
    key: z.string().regex(PLACE_KEY_RE, PLACE_KEY_MESSAGE),
    order: z.number().int().min(0).max(10_000).optional(),
  })
  .strict();
export type PlaceManifest = z.infer<typeof placeManifestSchema>;

/**
 * A place's name when nothing gives it one (no preset, or a key the preset does not hold): the
 * key's words, the first capitalised. `people` reads "People", `frontOfHouse` "Front of house".
 */
export function placeLabel(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/**
 * A record page's tab key (ADR 1000, U26): one camelCase word, as a place key. Packs naming the
 * same key on the same page add sections to one tab; a preset orders and labels the keys.
 */
export const TAB_KEY_RE = PLACE_KEY_RE;
const TAB_KEY_MESSAGE =
  "A tab key is one camelCase word of letters and digits, starting lowercase (bookings, paperwork)";

/**
 * The tab keys of a person's and an organisation's page that packs join (ADR 1000): each a
 * question about the record. `overview` is what they hold and what needs sorting; the rest are
 * what we are selling them, what they are booked into, how they train or learn, what they pay and
 * buy, what was said, and the paperwork. A pack brings a new key only for a new question, and a
 * preset must then place it. With no preset, a page's tabs are in this order, then other keys.
 */
export const RECORD_TAB_KEYS = [
  "overview",
  "sales",
  "bookings",
  "training",
  "payments",
  "messages",
  "paperwork",
] as const;

/** A tab's name when no preset gives it one: the key's words (`paperwork` reads "Paperwork"). */
export const tabLabel = placeLabel;

/** What `cos ext check` tells an author whose record tab or record screen names no tab. */
export function missingTabMessage(on: string): string {
  const shared = on === "person" || on === "organisation";
  return (
    'Name the tab this is a section of (ADR 1000, U26): `tab: "<key>"`. ' +
    (shared
      ? `Join a tab packs share on ${on === "person" ? "a person" : "an organisation"}'s page (${RECORD_TAB_KEYS.join(", ")}), `
      : "Join the tab another declaration on this page names, ") +
    "or bring a new key only for a new question about the record"
  );
}

const objectManifestSchema = z.object({
  label: z.string().min(1).max(100),
  plural: z.string().min(1).max(100),
  icon: z.string().max(60).optional(),
  titleField: z.string().max(40),
  description: z.string().max(1000).optional(),
  renamedFrom: z.string().max(40).optional(),
  fields: z.record(z.string(), fieldManifestSchema),
  place: placeManifestSchema.optional(),
  navigation: z
    .enum(["settings", "none"], {
      // A manifest written before ADR 1000 is told what replaced the sidebar's default.
      error: (issue) =>
        issue.input === "main"
          ? '`navigation: "main"` was replaced by `place: { key }` (ADR 1000): an object is in the menu only when it suggests a place'
          : 'navigation is "settings" or "none"',
    })
    .optional(),
  indexes: z
    .array(z.array(z.string().max(40)).min(1).max(4))
    .max(16)
    .optional(),
  timelineLinks: z.array(z.string().max(40)).max(8).optional(),
  /** Fields whose values are live topics (ADR 1030). */
  live: z.array(z.string().max(40)).min(1).max(8).optional(),
  stages: stagesManifestSchema.optional(),
  capacity: capacityManifestSchema.optional(),
  sellable: sellableManifestSchema.optional(),
  stock: stockManifestSchema.optional(),
  stockMoves: stockMovesManifestSchema.optional(),
  allowance: allowanceManifestSchema.optional(),
  discount: discountManifestSchema.optional(),
  agreements: agreementsManifestSchema.optional(),
  healthNotes: healthNotesManifestSchema.optional(),
  states: statesManifestSchema.optional(),
  claims: claimsManifestSchema.optional(),
  unique: uniqueManifestSchema.optional(),
  recurring: recurringManifestSchema.optional(),
  staffed: staffedManifestSchema.optional(),
  workedOn: workedOnManifestSchema.optional(),
  billable: billableManifestSchema.optional(),
  team: teamManifestSchema.optional(),
  occupies: occupiesManifestSchema.optional(),
  located: locatedManifestSchema.optional(),
  agree: agreeManifestSchema.optional(),
  calendarEntry: calendarEntryManifestSchema.optional(),
  intake: intakeManifestSchema.optional(),
  checklists: checklistsManifestSchema.optional(),
  /** The roles parties can have on its records (stage 89 step 5, ADR 1141). */
  parties: partiesManifestSchema.optional(),
  owner: z.string().max(40).optional(),
  customer: z
    .object({
      field: z.string().max(40),
      read: z.array(z.string().max(40)).max(100),
      write: z.array(z.string().max(40)).max(100),
      requireAccess: z.array(z.string().max(40)).max(10).optional(),
      createOnly: z.array(z.string().max(40)).max(100).optional(),
      delete: z.boolean().optional(),
      guardians: z
        .object({ write: z.boolean().optional(), madeBy: z.string().max(40).optional() })
        .strict()
        .optional(),
    })
    .strict()
    .optional(),
  public: readDeclarationSchema.optional(),
  // Signed-in customers may be given a record's identity alone (no fields of the object's own):
  // fields other extensions add join it with `readWith` (ADR 0402, amended 2026-12-22).
  signedIn: readDeclarationSchema.extend({ read: z.array(z.string().max(40)).max(100) }).optional(),
  customerVia: z
    .object({
      from: z.string().max(81),
      field: z.string().max(40),
      read: z.array(z.string().max(40)).min(1).max(100),
    })
    .strict()
    .optional(),
  access: z
    .object({
      sources: z
        .array(
          z.union([
            z
              .object({
                via: z.string().max(81),
                field: z.string().max(40),
                through: z.string().max(40).optional(),
                states: z.array(z.string().max(60)).min(1).max(20).optional(),
                until: z.string().max(40).optional(),
              })
              .strict(),
            z
              .object({
                kind: z.string().regex(/^[a-z][a-zA-Z0-9]{0,39}$/),
                options: z
                  .record(
                    z.string().max(40),
                    z.union([
                      z.string().max(200),
                      z.number(),
                      z.boolean(),
                      z.array(z.string().max(200)).max(20),
                    ]),
                  )
                  .optional(),
              })
              .strict(),
          ]),
        )
        .min(1)
        .max(8),
    })
    .strict()
    .optional(),
  publishable: z
    .object({
      content: z.array(z.string().max(40)).min(1).max(40),
      slug: z.string().max(40).optional(),
      date: z.string().max(40).optional(),
      publishIn: z.array(z.string().max(100)).min(1).max(20).optional(),
      acknowledge: z
        .object({
          who: z.string().max(40),
          manage: z.string().max(80),
          // ADR 0706: more fields guarded as who must read is, who is told weekly, the words.
          managed: z.array(z.string().max(40)).min(1).max(8).optional(),
          owner: z.string().max(40).optional(),
          notices: z
            .object({
              asked: ackNotice.optional(),
              reminder: ackNotice
                .extend({
                  afterDays: z.number().int().min(1).max(ACKNOWLEDGE_REMINDER_MAX_DAYS),
                })
                .strict()
                .optional(),
              outstanding: ackNotice.optional(),
              welcome: ackNotice.optional(),
            })
            .strict()
            .optional(),
        })
        .strict()
        .optional(),
      staffRead: z.boolean().optional(),
      // The records that run its versions (ADR 1340, amended 2026-12-22).
      pinnedBy: z
        .object({
          object: z.string().max(40),
          field: z.string().max(40),
          version: z.string().max(40),
          live: z
            .object({
              field: z.string().max(40),
              in: z.array(z.string().max(100)).min(1).max(20),
            })
            .strict(),
        })
        .strict()
        .optional(),
      staffNames: z
        .array(
          z.union([
            z.string().max(40),
            z.object({ field: z.string().max(40), order: z.string().max(40) }).strict(),
          ]),
        )
        .min(1)
        .max(8)
        .optional(),
    })
    .strict()
    .optional(),
  navigationOrder: z
    .never({ error: "`navigationOrder` was replaced by `place: { key, order }` (ADR 1000)" })
    .optional(),
  requireOneOf: z
    .array(z.array(z.string().max(40)).min(2).max(8))
    .max(8)
    .optional(),
  differ: z
    .array(z.tuple([z.string().max(40), z.string().max(40)]))
    .max(8)
    .optional(),
  // The relation to itself naming what takes a deleted record's place (ADR 1340).
  replacedBy: z.string().max(40).optional(),
  titleDefault: z
    .object({
      from: z.array(z.string().max(40)).min(1).max(8),
      suffix: z.string().max(40).optional(),
    })
    .optional(),
  calendar: z
    .object({ date: z.string().max(40), end: z.string().max(40).optional() })
    .strict()
    .optional(),
  byHand: z
    .object({
      label: z.string().min(1).max(60),
      help: z.string().max(400).optional(),
      fields: z.array(z.string().max(40)).min(1).max(12),
      narrow: z
        .record(z.string().max(40), z.record(z.string().max(40), z.string().max(40)))
        .optional(),
      set: z
        .record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean()]))
        .optional(),
      tool: z
        .object({
          name: z.string().max(60),
          input: z.record(z.string().max(40), z.string().max(60)),
          made: z.string().max(60),
        })
        .strict()
        .optional(),
      times: z
        .object({
          weekdays: z.string().max(40),
          time: z.string().max(40),
          length: z.string().max(40),
        })
        .strict()
        .optional(),
    })
    .strict()
    .optional(),
  seed: z
    .record(z.string().max(40), z.record(z.string().max(40), z.unknown()))
    .refine((seed) => Object.keys(seed).length <= 200, "At most 200 seed records per object")
    .optional(),
  /** The archetype the object took (stage 89, ADR 1140), set by `adopt`. */
  archetype: z
    .object({
      name: z.string().max(40),
      fields: z.record(z.string().max(40), z.string().max(40)).optional(),
      states: z.record(z.string().max(100), z.string().max(100)).optional(),
    })
    .strict()
    .optional(),
});
export type ObjectManifest = z.infer<typeof objectManifestSchema>;

const jsonSchemaObject = z.record(z.string(), z.unknown());

export const recordActionManifestSchema = z.object({
  object: z.string().min(1).max(80),
  label: z.string().min(1).max(60),
  idInput: z.string().min(1).max(40),
  confirm: z.string().max(300).optional(),
  ask: z
    .object({
      input: z.string().min(1).max(40),
      label: z.string().min(1).max(60),
      options: z
        .array(z.object({ value: z.string().min(1).max(100), label: z.string().min(1).max(100) }))
        .min(1)
        .max(50),
    })
    .optional(),
  hideWhen: z
    .object({
      field: z.string().min(1).max(80),
      values: z.array(z.string().min(1).max(100)).min(1).max(50),
    })
    .optional(),
});
export type RecordActionManifest = z.infer<typeof recordActionManifestSchema>;

export const toolManifestSchema = z.object({
  description: z.string().min(20).max(2000),
  risk: z.enum(TOOL_RISKS),
  recordAction: recordActionManifestSchema.optional(),
  audiences: z.array(z.enum(TOOL_AUDIENCES)).min(1).max(4).optional(),
  customerFields: z.record(z.string().max(80), z.array(z.string().max(40)).max(50)).optional(),
  /** The permission a staff caller needs (`<id>:<word>`), for the extension's roles (ADR 0436). */
  permission: z.union([z.string().max(80), z.array(z.string().max(80)).min(1).max(5)]).optional(),
  /** Only a person may call it (ADR 0512). */
  humanOnly: z.literal(true).optional(),
  /** A person approves anyone else's call (ADR 0552). */
  personApproves: z.literal(true).optional(),
  /** The grant opens it without the role's limits, on purpose (ADR 0600). */
  grantLiftsRoleLimits: z.literal(true).optional(),
  /** Every staff account may call it, pack roles included; the host decides (ADR 0652). */
  anyStaff: z.literal(true).optional(),
  /** A grantable core permission it needs instead of records:read or records:write (ADR 0652). */
  corePermission: z.string().max(80).optional(),
  /** Input fields the audit log never keeps (ADR 0626). */
  redact: z.array(z.string().max(40)).max(20).optional(),
  /** Answer keys the host never keeps (ADR 0628). */
  redactResult: z.array(z.string().max(40)).max(20).optional(),
  /** A read that names live topics (ADR 1030). */
  live: z.literal(true).optional(),
  /** Every successful call of this read is audited, a person's included (ADR 0756). */
  auditReads: z.literal(true).optional(),
  /** Refused by the host outside a test environment (ADR 1332). */
  testOnly: z.literal(true).optional(),
  /** A read the host runs again until its answer has something, or the time is up (ADR 1332). */
  waits: z
    .object({
      until: z.string().min(1).max(40),
      maxSeconds: z.number().min(1).max(60),
      everySeconds: z.number().min(0.25).max(10),
    })
    .optional(),
  inputSchema: jsonSchemaObject,
  outputSchema: jsonSchemaObject,
});
export type ToolManifest = z.infer<typeof toolManifestSchema>;

/** A fixed staff role (ADR 0436): see `RoleSpec`. */
export const roleManifestSchema = z.object({
  label: z.string().min(1).max(60),
  description: z.string().min(10).max(500),
  permissions: z.array(z.string().max(80)).max(20).default([]),
  read: z.array(z.string().max(80)).max(20).default([]),
  /** Objects whose records the role reaches only on the organisation's local today (ADR 0553). */
  today: z
    .record(
      z.string().max(80),
      z.union([
        z.string().max(122),
        z
          .object({
            at: z.string().max(122),
            until: z.string().max(122).optional(),
            zone: z.string().max(122).optional(),
            /** The limit holds changes only: reading and new records are open (stage 79). */
            only: z.literal("changes").optional(),
          })
          .strict(),
      ]),
    )
    .optional(),
  /** The role finds anyone by name and reads their basics (stage 79, ADR 1000 note). */
  people: z.literal("basics").optional(),
  /** Objects whose records the role reaches only for the People its holder looks after (ADR 0889). */
  looksAfter: z.record(z.string().max(80), z.string().max(40)).optional(),
  /** Objects whose records the role reaches only through a live record naming its holder (ADR 0755). */
  mine: z.record(z.string().max(80), mineManifestSchema).optional(),
  /** Objects whose records the role may make or change itself (ADR 1001). */
  writes: z
    .record(
      z.string().max(80),
      z
        .object({
          where: z
            .record(z.string().max(40), z.array(z.string().min(1).max(100)).min(1).max(20))
            .optional(),
          create: z.boolean().optional(),
          change: z
            .object({
              any: z.boolean().optional(),
              made: z.boolean().optional(),
              through: z
                .object({ object: z.string().max(80), field: z.string().max(40) })
                .strict()
                .optional(),
            })
            .strict()
            .optional(),
        })
        .strict(),
    )
    .optional(),
});
export type RoleManifest = z.infer<typeof roleManifestSchema>;

/** A device role (ADR 0781): see `DeviceRoleSpec`. */
export const deviceRoleManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    description: z.string().min(10).max(500),
    permissions: z.array(z.string().max(80)).max(20).default([]),
    screen: z
      .object({ block: z.string().min(1).max(80), export: z.string().min(1).max(60) })
      .strict(),
  })
  .strict();
export type DeviceRoleManifest = z.infer<typeof deviceRoleManifestSchema>;

/** A view a screen can show (ADRs 1030 and 1032): see `ScreenViewSpec`. */
export const screenViewManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    description: z.string().min(10).max(500).optional(),
    block: z.string().min(1).max(80),
    export: z.string().min(1).max(80),
    read: z.string().min(1).max(40),
    selfSelect: z.literal(true).optional(),
    over: z.literal(true).optional(),
  })
  .strict();
export type ScreenViewManifest = z.infer<typeof screenViewManifestSchema>;

/** A role's or a tool's permission: `<extension id>:<word>`. */
export const EXTENSION_PERMISSION_RE = /^([a-z][a-z0-9]{1,29}):([a-z][a-zA-Z0-9]{0,39})$/;

/** A tool's permissions, one or several (any one opens it, ADR 0600); none when it declares none. */
export function toolPermissions(tool: {
  permission?: string | readonly string[] | undefined;
}): string[] {
  const p = tool.permission;
  return p === undefined ? [] : typeof p === "string" ? [p] : [...p];
}

export const viewManifestSchema = z.object({
  label: z.string().min(1).max(100),
  object: z.string().max(80),
  /** The view type (ADR 0056). Default table. */
  type: z.enum(["table", "board", "calendar", "gallery"]).optional(),
  filter: z.unknown().optional(),
  sort: z
    .object({ field: z.string().max(64), direction: z.enum(["asc", "desc"]).default("asc") })
    .optional(),
  columns: z.array(z.string().max(80)).max(100).optional(),
  groupBy: z.string().max(80).optional(),
  sumField: z.string().max(80).optional(),
  dateField: z.string().max(80).optional(),
  mode: z.enum(["month", "week", "agenda"]).optional(),
  imageField: z.string().max(80).optional(),
  cardFields: z.array(z.string().max(80)).max(8).optional(),
});
export type ViewManifest = z.infer<typeof viewManifestSchema>;

const RECORD_VIEW_TYPES = ["table", "board", "calendar", "gallery"] as const;

export const recordViewManifestSchema = z.object({
  label: z.string().min(1).max(100),
  on: z.string().min(1).max(80),
  view: z.object({
    type: z.enum(RECORD_VIEW_TYPES),
    object: z.string().min(1).max(80),
    relation: z.string().min(1).max(80),
    filter: z.unknown().optional(),
    sort: z
      .object({ field: z.string().max(64), direction: z.enum(["asc", "desc"]).default("asc") })
      .optional(),
    columns: z.array(z.string().max(80)).max(100).optional(),
    groupBy: z.string().max(80).optional(),
    sumField: z.string().max(80).optional(),
    dateField: z.string().max(80).optional(),
    mode: z.enum(["month", "week", "agenda"]).optional(),
    imageField: z.string().max(80).optional(),
    cardFields: z.array(z.string().max(80)).max(8).optional(),
  }),
  /**
   * The tab it is a section of (ADR 1000). Optional here so a manifest stored before it still
   * reads (the host then gives it a tab of its own); the check requires it on a record tab.
   */
  tab: z.string().regex(TAB_KEY_RE, TAB_KEY_MESSAGE).optional(),
  /** A table offers "Link a <record>", setting its relation to this record. */
  link: z.boolean().optional(),
  order: z.number().int().min(0).max(10_000).default(100),
});
export type RecordViewManifest = z.infer<typeof recordViewManifestSchema>;

/**
 * A dashboard an extension ships (stage 4b): read-only for everyone, listed beside the CRM's own
 * Overview while the extension is active, copyable. `home` makes it the default Home. The host
 * validates `filters` and `widgets` against its dashboard spec (ADR 0057) at check time.
 */
export const dashboardManifestSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  home: z.boolean().optional(),
  filters: z.array(z.record(z.string(), z.unknown())).max(8).default([]),
  widgets: z.array(z.record(z.string(), z.unknown())).min(1).max(30),
});
export type DashboardManifest = z.infer<typeof dashboardManifestSchema>;

export const settingManifestSchema = z.object({
  type: z.enum(["text", "number", "boolean", "select"]),
  label: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  required: z.boolean().optional(),
  default: z.union([z.string().max(1000), z.number(), z.boolean()]).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  options: z.array(optionSchema).max(200).optional(),
  personApproves: z.boolean().optional(),
});
export type SettingManifest = z.infer<typeof settingManifestSchema>;

export const permissionsManifestSchema = z.object({
  read: z.array(z.string().max(80)).max(100).default([]),
  write: z.array(z.string().max(80)).max(100).default([]),
  operations: z.array(z.string().max(100)).max(200).default([]),
  modules: z
    .array(
      z.enum(HOST_MODULES, {
        // A manifest written against the old contract is told the module's new name.
        error: (issue) =>
          (typeof issue.input === "string" ? renamedMessage(issue.input) : null) ??
          `Unknown host module; one of ${HOST_MODULES.join(", ")}`,
      }),
    )
    .max(HOST_MODULES.length)
    .default([]),
});
export type PermissionsManifest = z.infer<typeof permissionsManifestSchema>;

/** A shipped pack's staff screen (stage 47, ADR 0660): see `ScreenSpec`. */
export const screenManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    block: z.string().min(1).max(80),
    export: z.string().min(1).max(60),
    // Optional here, so a manifest installed before ADR 1316 is still read: the check requires it.
    width: z.enum(PAGE_WIDTHS).optional(),
    place: placeManifestSchema.optional(),
    // A part of Today's page (ADR 1410): see `TodayPartSuggestion`.
    onToday: z
      .object({
        lead: z.boolean().optional(),
        order: z.number().int().min(0).max(10_000).optional(),
      })
      .strict()
      .optional(),
    nav: z
      .never({
        error:
          "`nav` was replaced by `place: { key, order }` (ADR 1000): a screen suggests a place, and no longer names a section of its own",
      })
      .optional(),
    opens: z.array(z.string().max(80)).max(10).default([]),
    writes: z.array(z.string().max(81)).max(10).optional(),
    // Other packs whose hooks the screen is given (ADR 1385).
    uses: z.array(z.string().max(30)).max(5).optional(),
    record: z
      .object({
        object: z.string().min(1).max(81),
        as: z.string().min(1).max(40),
        // Optional here as on a record tab: the check requires it (ADR 1000).
        tab: z.string().regex(TAB_KEY_RE, TAB_KEY_MESSAGE).optional(),
      })
      .strict()
      .optional(),
    // The page of an object's records (ADR 1260): one of the objects the screen writes.
    page: z
      .object({ object: z.string().min(1).max(81) })
      .strict()
      .optional(),
  })
  .strict();
export type ScreenManifest = z.infer<typeof screenManifestSchema>;

/** A shipped pack's number on Today (stage 60, ADR 0870): see `TodayItemSpec`. */
export const todayItemManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    order: z.number().int().min(0).max(1000).optional(),
    // A string, not an enum: a money format is refused by the contract with the reason.
    format: z.string().min(1).max(20),
    sql: z.string().min(1).max(20_000),
    compare: z.enum(TODAY_ITEM_COMPARES).optional(),
    attention: z
      .union([
        z.object({ above: z.number().finite() }).strict(),
        z.object({ below: z.number().finite() }).strict(),
      ])
      .optional(),
    rows: z
      .object({
        sql: z.string().min(1).max(20_000),
        label: z.string().min(1).max(63),
        detail: z.string().min(1).max(63).optional(),
        record: z
          .object({ object: z.string().min(1).max(81), id: z.string().min(1).max(63) })
          .strict(),
      })
      .strict()
      .optional(),
    opens: z.array(z.string().max(80)).max(10),
    web: z
      .object({ screen: z.string().min(1).max(40) })
      .strict()
      .optional(),
  })
  .strict();
export type TodayItemManifest = z.infer<typeof todayItemManifestSchema>;

/** At most this many Today items per pack (stage 60). */
export const MAX_TODAY_ITEMS = 8;
/** A result column a Today item's rows name: `member`, `person_id`. */
const COLUMN_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

/** A block and the component it exports, as a portal section names them (ADR 0710). */
const sectionBlockSchema = z
  .object({ block: z.string().min(1).max(80), export: z.string().min(1).max(60) })
  .strict();

/** A shipped pack's section of My account (stage 48, ADR 0710): see `PortalSectionSpec`. */
export const portalSectionManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    web: sectionBlockSchema.optional(),
    native: sectionBlockSchema.optional(),
    order: z.number().int(),
    has: z.array(z.string().max(81)).max(10),
  })
  .strict();
export type PortalSectionManifest = z.infer<typeof portalSectionManifestSchema>;

/** Where a pack's section may sit: before the base sections, which start at 60. */
export const PORTAL_ORDER = { min: 1, max: 59 } as const;

/** A screen's key, as a tool's: `desk`, `classList`. */
export const SCREEN_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
/** A block's name: lowercase words joined by hyphens (`bookings-desk`). */
const BLOCK_NAME_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;
/** A component a block exports: `Desk`, `RosterWeek`. */
const COMPONENT_NAME_RE = /^[A-Z][A-Za-z0-9]{0,59}$/;

/** A declared part's name (stage 78 step 5, ADR 1130): `sessionLesson`, `waitlist`. */
export const PART_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
/** At most this many packs a part needs. */
export const MAX_PART_NEEDS = 5;

/** A role a part adds, or what it adds to one of the pack's roles: checked once merged. */
const partRoleSchema = z
  .object({
    label: z.string().min(1).max(60).optional(),
    description: z.string().min(10).max(500).optional(),
    permissions: z.array(z.string().max(80)).max(20).optional(),
    read: z.array(z.string().max(80)).max(20).optional(),
  })
  .catchall(z.unknown());

/** One declared part (stage 78 step 5, ADR 1130): see `PartSpec`. */
export const partManifestSchema = z
  .object({
    label: z.string().min(1).max(100),
    description: z.string().min(1).max(1000),
    needs: z
      .array(z.string().max(30))
      .max(MAX_PART_NEEDS, `A part needs at most ${MAX_PART_NEEDS} packs`)
      .optional(),
    switchable: z.boolean().optional(),
    objects: z
      .never({
        error:
          "A part holds no whole objects: an object a business may not want is a reason for a separate pack (ADR 1130)",
      })
      .optional(),
    fields: z.record(z.string(), z.record(z.string(), fieldManifestSchema)).optional(),
    permissions: z
      .object({
        read: z.array(z.string().max(80)).max(100).optional(),
        write: z.array(z.string().max(80)).max(100).optional(),
        operations: z.array(z.string().max(100)).max(200).optional(),
      })
      .strict()
      .optional(),
    grantable: z.array(z.string().max(80)).max(20).optional(),
    grantableLabels: z.record(z.string().max(80), z.string().min(10).max(300)).optional(),
    restricted: z.array(z.string().max(80)).max(20).optional(),
    roles: z.record(z.string(), partRoleSchema).optional(),
    views: z.record(z.string(), viewManifestSchema).optional(),
    recordTabs: z.record(z.string(), recordViewManifestSchema).optional(),
    recordPanels: z.record(z.string(), recordViewManifestSchema).optional(),
    dashboards: z.record(z.string(), dashboardManifestSchema).optional(),
    tools: z.record(z.string(), toolManifestSchema).optional(),
    automations: z.record(z.string(), automationManifestSchema).optional(),
    screens: z.record(z.string(), screenManifestSchema).optional(),
    todayItems: z.record(z.string(), todayItemManifestSchema).optional(),
    portal: z.record(z.string(), portalSectionManifestSchema).optional(),
    documentVariants: z
      .record(
        z.string().max(81),
        z.record(z.string().max(200), z.record(z.string(), z.record(z.string(), z.unknown()))),
      )
      .optional(),
  })
  .strict();
export type PartManifest = z.infer<typeof partManifestSchema>;

export const manifestSchema = z.object({
  id: z.string(),
  version: z.string(),
  contractVersion: z.number().int(),
  label: z.string().max(100).optional(),
  description: z.string().max(2000).optional(),
  /** General or domain (ADR 0980, stage 78 step 4); every shipped pack declares one. */
  tier: z.enum(PACK_TIERS).optional(),
  requires: z
    .array(z.string().regex(/^[a-z][a-z0-9]*$/))
    .max(10)
    .optional(),
  permissions: permissionsManifestSchema.default({
    read: [],
    write: [],
    operations: [],
    modules: [],
  }),
  objects: z.record(z.string(), objectManifestSchema).default({}),
  fields: z.record(z.string(), z.record(z.string(), fieldManifestSchema)).default({}),
  views: z.record(z.string(), viewManifestSchema).default({}),
  recordTabs: z.record(z.string(), recordViewManifestSchema).default({}),
  recordPanels: z.record(z.string(), recordViewManifestSchema).default({}),
  settings: z.record(z.string(), settingManifestSchema).default({}),
  /** The place the settings are about (ADR 1000). */
  settingsPlace: z.string().regex(PLACE_KEY_RE, PLACE_KEY_MESSAGE).optional(),
  dashboards: z.record(z.string(), dashboardManifestSchema).default({}),
  tools: z.record(z.string(), toolManifestSchema).default({}),
  automations: z.record(z.string(), automationManifestSchema).default({}),
  roles: z.record(z.string(), roleManifestSchema).default({}),
  /** A shipped pack's device roles, for an enrolled device (ADR 0781). */
  deviceRoles: z.record(z.string(), deviceRoleManifestSchema).optional(),
  /** A shipped pack's views a screen can show (ADRs 1030 and 1032). */
  screenViews: z.record(z.string(), screenViewManifestSchema).optional(),
  /** A shipped pack's page a paired screen draws (stage 83 step 5). */
  screenPage: z
    .object({ block: z.string().min(1).max(80), export: z.string().min(1).max(80) })
    .strict()
    .optional(),
  /** Tool permissions an admin may grant one by one (ADR 0449). */
  grantable: z.array(z.string().max(80)).max(20).optional(),
  /** A shipped extension's routine mail (ADR 0590). */
  routineMail: routineMailManifestSchema.optional(),
  /** A shipped extension's journey signals (stage 53, ADR 0802). */
  journeySignals: journeySignalsManifestSchema.optional(),
  /** A shipped pack's measures: figures about a Person rules read (stage 82, ADR 1020). */
  measures: measuresManifestSchema.optional(),
  /** A shipped pack's message blanks: places in a message the host fills (ADR 1471). */
  messageBlanks: messageBlanksManifestSchema.optional(),
  /** What each grantable permission gives, in plain words, for the admin (ADR 0600). */
  grantableLabels: z.record(z.string().max(80), z.string().min(10).max(300)).optional(),
  /** Tool permissions held by admins and by grant only (ADR 0625). */
  restricted: z.array(z.string().max(80)).max(20).optional(),
  /** The roster's rules this extension sets for the host (ADR 0626). */
  staffing: z
    .object({
      rosters: z.string().max(80),
      /** Who reads and locks pay (ADR 0627): a restricted permission of this extension. */
      pays: z.string().max(80).optional(),
      settings: z
        .object({
          offerCutoffMinutes: z.string().max(64).optional(),
          uncoveredDays: z.string().max(64).optional(),
          payPeriod: z.string().max(64).optional(),
          payPeriodStart: z.string().max(64).optional(),
          payPeriodDay: z.string().max(64).optional(),
          /** Staff record their time (stage 58, ADR 0850): a boolean setting, off by default. */
          recordsTime: z.string().max(64).optional(),
          /** How many days back time may be entered. */
          enterDays: z.string().max(64).optional(),
          /** Hours after a shift's end an open entry is marked finish missing. */
          finishMissingHours: z.string().max(64).optional(),
          /** Minutes an entry may differ from its shift and still match it (ADR 0851). */
          matchMinutes: z.string().max(64).optional(),
          /**
           * Pay counts approved recorded hours from this local date (ADR 0852): a text setting,
           * empty by default (pay from the roster). A pay holder's: needs `pays`.
           */
          recordedFrom: z.string().max(64).optional(),
        })
        .strict()
        .optional(),
    })
    .strict()
    .optional(),
  /** A shipped pack's staff screens in the product's admin (stage 47, ADR 0660). */
  screens: z.record(z.string(), screenManifestSchema).optional(),
  /** A shipped pack's sections of My account (stage 48, ADR 0710). */
  portal: z.record(z.string(), portalSectionManifestSchema).optional(),
  /** A shipped pack's numbers on the owner's Today (stage 60, ADR 0870). */
  todayItems: z.record(z.string(), todayItemManifestSchema).optional(),
  /** Declared parts (stage 78 step 5, ADR 1130): on beside the packs they need, or switched on. */
  parts: z.record(z.string(), partManifestSchema).optional(),
});
export type ExtensionManifest = z.infer<typeof manifestSchema>;

/**
 * A document field's schema, size and paths (ADR 0445); and that no other type carries them.
 * `fields` are the other fields the same extension declares on the object, which a path's name
 * may not repeat.
 */
function checkDocumentField(
  path: string,
  name: string,
  field: FieldManifest,
  fields: Record<string, FieldManifest>,
  known: ReadonlySet<string>,
  contract: (path: string, message: string) => void,
): void {
  if (field.type === "image" || field.type === "video") {
    for (const key of ["schema", "maxBytes", "paths", "rules"] as const) {
      if (field[key] !== undefined) {
        contract(
          `${path}.${key}`,
          `An ${field.type} field has the platform's schema and no ${key}`,
        );
      }
    }
    if (field.track) contract(`${path}.track`, `An ${field.type} is not tracked on the timeline`);
    return;
  }
  if (field.type === "richText") {
    // One fixed schema (ADR 0440): a field declares at most its size.
    for (const key of ["schema", "paths", "rules"] as const) {
      if (field[key] !== undefined) {
        contract(`${path}.${key}`, `A richText field has the platform's schema and no ${key}`);
      }
    }
    if (field.track) contract(`${path}.track`, "Rich text is not tracked on the timeline");
    if (
      field.maxBytes !== undefined &&
      (field.maxBytes < 1024 || field.maxBytes > DOCUMENT_MAX_BYTES)
    ) {
      contract(`${path}.maxBytes`, `maxBytes is from 1024 to ${DOCUMENT_MAX_BYTES}`);
    }
    return;
  }
  if (field.type !== "document") {
    for (const key of ["schema", "maxBytes", "paths", "rules"] as const) {
      if (field[key] !== undefined) {
        contract(`${path}.${key}`, `Only document and richText fields take ${key}`);
      }
    }
    return;
  }
  if (field.track) contract(`${path}.track`, "A document is not tracked on the timeline");
  if (!field.schema) {
    contract(`${path}.schema`, "A document field declares its schema");
    return;
  }
  // A document's refs may also name the media library (stage 42, ADR 0475): a lesson's video.
  const problems = checkDocumentSchema(field.schema, new Set([...known, "media"]));
  for (const [at, message] of problems) contract(`${path}.schema${at ? `.${at}` : ""}`, message);
  if (
    field.maxBytes !== undefined &&
    (field.maxBytes < 1024 || field.maxBytes > DOCUMENT_MAX_BYTES)
  ) {
    contract(`${path}.maxBytes`, `maxBytes is from 1024 to ${DOCUMENT_MAX_BYTES}`);
  }
  const paths = Object.entries(field.paths ?? {});
  if (paths.length > DOCUMENT_MAX_PATHS) {
    contract(`${path}.paths`, `A document declares at most ${DOCUMENT_MAX_PATHS} paths`);
  }
  for (const [pathName, spec] of paths) {
    const at = `${path}.paths.${pathName}`;
    if (!FIELD_NAME_RE.test(pathName) || RESERVED_FIELD_NAMES.has(pathName)) {
      contract(at, `A path's name is a camelCase field name that is not reserved`);
    }
    if (Object.hasOwn(fields, pathName)) {
      contract(at, `"${pathName}" is already a field: a path's name is a column of its own`);
    }
    const others = Object.entries(fields).filter(
      ([other, f]) => other !== name && f.type === "document" && f.paths && pathName in f.paths,
    );
    if (others.length) contract(at, `"${pathName}" is a path of ${others[0]?.[0]} too`);
    if (!problems.length) {
      const reached = documentPathNode(field.schema as unknown as DocumentSchema, spec);
      if (typeof reached === "string") contract(`${at}.path`, reached);
    }
  }
  if (field.rules !== undefined && !problems.length) {
    // A rule's `when` names a select field of the object, by its values (ADR 1340).
    const selects = new Map(
      Object.entries(fields)
        .filter(([, f]) => f.type === "select")
        .map(([n, f]) => [
          n,
          (f.options ?? []).map((o) => (typeof o === "string" ? o : String(o.value))),
        ]),
    );
    for (const [at, message] of checkDocumentRules(
      field.schema as unknown as DocumentSchema,
      field.rules,
      selects,
    )) {
      contract(`${path}.rules${at ? `.${at}` : ""}`, message);
    }
  }
}

/** One problem `check` found. `path` points into the manifest, e.g. `objects.project.fields.x`. */
export interface ManifestIssue {
  code:
    | "contract"
    | "formula_syntax"
    | "formula_type"
    | "formula_unknown_field"
    | "formula_unknown_function"
    | "formula_cycle"
    | "formula_too_complex";
  path: string;
  message: string;
  /** For formula issues: the character span in the expression. */
  span?: { start: number; end: number };
}

function normaliseOptions(options: readonly unknown[] | undefined) {
  return options?.map((option) =>
    typeof option === "string"
      ? { value: option, label: option }
      : {
          ...(option as { value: string; label?: string; color?: string }),
          label: (option as { label?: string }).label ?? (option as { value: string }).value ?? "",
        },
  );
}

function fieldToManifest(spec: Record<string, unknown>): Record<string, unknown> {
  const { options, ...rest } = spec;
  return {
    ...rest,
    ...(options ? { options: normaliseOptions(options as unknown[]) } : {}),
  };
}

function fieldsToManifest(fields: Record<string, unknown> | undefined) {
  return Object.fromEntries(
    Object.entries(fields ?? {}).map(([name, spec]) => [
      name,
      fieldToManifest(spec as Record<string, unknown>),
    ]),
  );
}

/**
 * Turns a live extension into its JSON manifest. Tool schemas become JSON Schema. Runs wherever
 * the extension is loaded (the sandbox, or the testing harness).
 */
export function toManifest(extension: Extension): ExtensionManifest {
  const raw = {
    id: extension.id,
    version: extension.version,
    contractVersion: extension.contractVersion,
    ...(extension.label ? { label: extension.label } : {}),
    ...(extension.description ? { description: extension.description } : {}),
    ...(extension.tier ? { tier: extension.tier } : {}),
    permissions: extension.permissions ?? {},
    objects: Object.fromEntries(
      Object.entries(extension.objects ?? {}).map(([name, object]) => [
        name,
        { ...object, fields: fieldsToManifest(object.fields as Record<string, unknown>) },
      ]),
    ),
    fields: Object.fromEntries(
      Object.entries(extension.fields ?? {}).map(([target, fields]) => [
        target,
        fieldsToManifest(fields as Record<string, unknown>),
      ]),
    ),
    views: extension.views ?? {},
    dashboards: extension.dashboards ?? {},
    recordTabs: extension.recordTabs ?? {},
    recordPanels: extension.recordPanels ?? {},
    ...(extension.settingsPlace !== undefined ? { settingsPlace: extension.settingsPlace } : {}),
    settings: Object.fromEntries(
      Object.entries(extension.settings ?? {}).map(([name, setting]) => [
        name,
        fieldToManifest(setting as unknown as Record<string, unknown>),
      ]),
    ),
    tools: Object.fromEntries(
      Object.entries(extension.tools ?? {}).map(([name, tool]) => [
        name,
        {
          description: tool.description,
          risk: tool.risk ?? "write",
          ...(tool.recordAction ? { recordAction: tool.recordAction } : {}),
          ...(tool.audiences ? { audiences: [...tool.audiences] } : {}),
          ...(tool.permission
            ? {
                permission:
                  typeof tool.permission === "string" ? tool.permission : [...tool.permission],
              }
            : {}),
          ...(tool.humanOnly ? { humanOnly: true as const } : {}),
          ...(tool.personApproves ? { personApproves: true as const } : {}),
          ...(tool.grantLiftsRoleLimits ? { grantLiftsRoleLimits: true as const } : {}),
          ...(tool.anyStaff ? { anyStaff: true as const } : {}),
          ...(tool.corePermission ? { corePermission: tool.corePermission } : {}),
          ...(tool.redact?.length ? { redact: [...tool.redact] } : {}),
          ...(tool.redactResult?.length ? { redactResult: [...tool.redactResult] } : {}),
          ...(tool.live ? { live: true as const } : {}),
          ...(tool.auditReads ? { auditReads: true as const } : {}),
          ...(tool.testOnly ? { testOnly: true as const } : {}),
          ...(tool.waits ? { waits: { ...tool.waits } } : {}),
          ...(tool.customerFields
            ? {
                customerFields: Object.fromEntries(
                  Object.entries(tool.customerFields).map(([object, fields]) => [
                    object,
                    [...fields],
                  ]),
                ),
              }
            : {}),
          inputSchema: z.toJSONSchema(tool.input, { io: "input", unrepresentable: "any" }),
          outputSchema: z.toJSONSchema(tool.output, { io: "output", unrepresentable: "any" }),
        },
      ]),
    ),
    automations: Object.fromEntries(
      Object.entries(extension.automations ?? {}).map(([name, automation]) => [
        name,
        {
          label: automation.label,
          description: automation.description,
          trigger: automation.trigger,
          ...(automation.conditions ? { conditions: automation.conditions } : {}),
          steps: automation.steps,
          ...(automation.onRejected ? { onRejected: automation.onRejected } : {}),
          ...(automation.rails ? { rails: automation.rails } : {}),
          ...(automation.connections?.length ? { connections: automation.connections } : {}),
          ...(automation.enabled === false ? { enabled: false } : {}),
          ...(automation.onlyWith?.length ? { onlyWith: [...automation.onlyWith] } : {}),
        },
      ]),
    ),
    ...(extension.grantable ? { grantable: [...extension.grantable] } : {}),
    ...(extension.grantableLabels ? { grantableLabels: { ...extension.grantableLabels } } : {}),
    ...(extension.restricted ? { restricted: [...extension.restricted] } : {}),
    ...(extension.staffing
      ? {
          staffing: {
            rosters: extension.staffing.rosters,
            ...(extension.staffing.pays ? { pays: extension.staffing.pays } : {}),
            ...(extension.staffing.settings
              ? { settings: { ...extension.staffing.settings } }
              : {}),
          },
        }
      : {}),
    ...(extension.screens && Object.keys(extension.screens).length
      ? {
          screens: Object.fromEntries(
            Object.entries(extension.screens).map(([name, screen]) => [
              name,
              {
                label: screen.label,
                block: screen.block,
                export: screen.export,
                // A pack compiled before ADR 1316 names no width: the check says what to write.
                ...(screen.width !== undefined ? { width: screen.width } : {}),
                // `nav` (before ADR 1000) is carried only so the check can refuse it by name.
                ...("nav" in screen ? { nav: (screen as { nav?: unknown }).nav } : {}),
                ...(screen.place
                  ? {
                      place: {
                        key: screen.place.key,
                        ...(screen.place.order !== undefined ? { order: screen.place.order } : {}),
                      },
                    }
                  : {}),
                ...(screen.onToday
                  ? {
                      onToday: {
                        ...(screen.onToday.lead !== undefined ? { lead: screen.onToday.lead } : {}),
                        ...(screen.onToday.order !== undefined
                          ? { order: screen.onToday.order }
                          : {}),
                      },
                    }
                  : {}),
                opens: [...(screen.opens ?? [])],
                ...(screen.writes?.length ? { writes: [...screen.writes] } : {}),
                ...(screen.uses?.length ? { uses: [...screen.uses] } : {}),
                ...(screen.page ? { page: { object: screen.page.object } } : {}),
                ...(screen.record
                  ? {
                      record: {
                        object: screen.record.object,
                        as: screen.record.as,
                        // A pack compiled before ADR 1000 names no tab: the check says what to write.
                        ...(screen.record.tab !== undefined ? { tab: screen.record.tab } : {}),
                      },
                    }
                  : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(extension.deviceRoles && Object.keys(extension.deviceRoles).length
      ? {
          deviceRoles: Object.fromEntries(
            Object.entries(extension.deviceRoles).map(([name, role]) => [
              name,
              {
                label: role.label,
                description: role.description,
                permissions: [...role.permissions],
                screen: { block: role.screen.block, export: role.screen.export },
              },
            ]),
          ),
        }
      : {}),
    ...(extension.screenViews && Object.keys(extension.screenViews).length
      ? {
          screenViews: Object.fromEntries(
            Object.entries(extension.screenViews).map(([name, view]) => [
              name,
              {
                label: view.label,
                ...(view.description !== undefined ? { description: view.description } : {}),
                block: view.block,
                export: view.export,
                read: view.read,
                ...(view.selfSelect ? { selfSelect: true as const } : {}),
                ...(view.over ? { over: true as const } : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(extension.screenPage
      ? { screenPage: { block: extension.screenPage.block, export: extension.screenPage.export } }
      : {}),
    ...(extension.todayItems && Object.keys(extension.todayItems).length
      ? {
          todayItems: Object.fromEntries(
            Object.entries(extension.todayItems).map(([name, item]) => [
              name,
              {
                label: item.label,
                ...(item.order !== undefined ? { order: item.order } : {}),
                format: item.format,
                sql: item.sql,
                ...(item.compare ? { compare: item.compare } : {}),
                ...(item.attention ? { attention: { ...item.attention } } : {}),
                ...(item.rows
                  ? {
                      rows: {
                        sql: item.rows.sql,
                        label: item.rows.label,
                        ...(item.rows.detail ? { detail: item.rows.detail } : {}),
                        record: { object: item.rows.record.object, id: item.rows.record.id },
                      },
                    }
                  : {}),
                opens: [...item.opens],
                ...(item.web ? { web: { screen: item.web.screen } } : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(extension.portal && Object.keys(extension.portal).length
      ? {
          portal: Object.fromEntries(
            Object.entries(extension.portal).map(([key, section]) => [
              key,
              {
                label: section.label,
                ...(section.web
                  ? { web: { block: section.web.block, export: section.web.export } }
                  : {}),
                ...(section.native
                  ? { native: { block: section.native.block, export: section.native.export } }
                  : {}),
                order: section.order,
                has: [...section.has],
              },
            ]),
          ),
        }
      : {}),
    ...(extension.requires?.length ? { requires: [...extension.requires] } : {}),
    ...(extension.routineMail && Object.keys(extension.routineMail).length
      ? { routineMail: extension.routineMail }
      : {}),
    ...(extension.journeySignals && Object.keys(extension.journeySignals).length
      ? { journeySignals: extension.journeySignals }
      : {}),
    ...(extension.measures && Object.keys(extension.measures).length
      ? { measures: extension.measures }
      : {}),
    ...(extension.messageBlanks && Object.keys(extension.messageBlanks).length
      ? { messageBlanks: extension.messageBlanks }
      : {}),
    roles: Object.fromEntries(
      Object.entries(extension.roles ?? {}).map(([name, role]) => [
        name,
        {
          label: role.label,
          description: role.description,
          permissions: [...role.permissions],
          read: [...role.read],
          ...(role.today ? { today: { ...role.today } } : {}),
          ...(role.people ? { people: role.people } : {}),
          ...(role.writes ? { writes: JSON.parse(JSON.stringify(role.writes)) } : {}),
          ...(role.looksAfter ? { looksAfter: { ...role.looksAfter } } : {}),
          // Plain data: copied so the manifest shares nothing with the definition.
          ...(role.mine ? { mine: JSON.parse(JSON.stringify(role.mine)) } : {}),
        },
      ]),
    ),
    ...(extension.parts && Object.keys(extension.parts).length
      ? { parts: partsToManifest(extension) }
      : {}),
  };
  const parsed = manifestSchema.safeParse(raw);
  if (!parsed.success) {
    // Return what we have; validateManifest reports the structural issues.
    return raw as unknown as ExtensionManifest;
  }
  return parsed.data;
}

/**
 * A live extension's declared parts as manifest JSON (stage 78 step 5): each part's fields, tools,
 * automations, screens, Today items and sections converted as the extension's own are (the same
 * conversion, on the part's contents alone), the rest copied as plain data.
 */
function partsToManifest(extension: Extension): Record<string, unknown> {
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
  return Object.fromEntries(
    Object.entries(extension.parts ?? {}).map(([name, part]) => {
      const inner = toManifest({
        id: extension.id,
        version: extension.version,
        contractVersion: extension.contractVersion,
        ...(part.fields ? { fields: part.fields } : {}),
        ...(part.tools ? { tools: part.tools } : {}),
        ...(part.automations ? { automations: part.automations } : {}),
        ...(part.screens ? { screens: part.screens } : {}),
        ...(part.todayItems ? { todayItems: part.todayItems } : {}),
        ...(part.portal ? { portal: part.portal } : {}),
      } as Extension);
      const copied = (
        [
          "permissions",
          "grantable",
          "grantableLabels",
          "restricted",
          "roles",
          "views",
          "recordTabs",
          "recordPanels",
          "dashboards",
          "documentVariants",
          // Carried only so the check refuses it by name: a part holds no whole objects.
          "objects",
        ] as const
      ).flatMap((key) => {
        const value = (part as unknown as Record<string, unknown>)[key];
        return value === undefined ? [] : [[key, plain(value)] as const];
      });
      return [
        name,
        {
          label: part.label,
          description: part.description,
          ...(part.needs ? { needs: [...part.needs] } : {}),
          ...(part.switchable !== undefined ? { switchable: part.switchable } : {}),
          ...(part.fields ? { fields: inner.fields } : {}),
          ...(part.tools ? { tools: inner.tools } : {}),
          ...(part.automations ? { automations: inner.automations } : {}),
          ...(part.screens ? { screens: inner.screens ?? {} } : {}),
          ...(part.todayItems ? { todayItems: inner.todayItems ?? {} } : {}),
          ...(part.portal ? { portal: inner.portal ?? {} } : {}),
          ...Object.fromEntries(copied),
        },
      ];
    }),
  );
}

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

function coreFormulaRefs(object: string): Record<string, FormulaFieldRef> {
  const fields = (CORE_FORMULA_FIELDS as Record<string, Record<string, string>>)[object];
  if (!fields) return {};
  return Object.fromEntries(
    Object.entries(fields).map(([name, type]) => [name, { type, sql: name } as FormulaFieldRef]),
  );
}

export interface ValidateOptions {
  /**
   * Fields a formula on `object` may read, other than the extension's own fields on it: the
   * host supplies core and installed fields. Default: none.
   */
  baseFields?: (object: string) => Record<string, FormulaFieldRef>;
  /** Objects that exist outside this extension (`person`, `other.thing`). Default: core only. */
  knownObjects?: readonly string[];
  /**
   * Field types of objects outside this extension (installed extensions' objects), for the
   * automation checks; null when unknown (those checks are skipped). Core objects are built in.
   */
  objectFields?: (object: string) => Record<string, FieldTypeName> | null;
  /**
   * Further ids no extension may take: the host passes the namespaces of its own permissions
   * (`agreements`, `orders`, `people`, …), derived from its permission list, so a pack can never
   * declare a core permission such as `agreements:manage` as its own grantable one.
   */
  reservedIds?: readonly string[];
  /**
   * Packs installed (or beside it, for `cos ext check`) whose objects are in `knownObjects`: a
   * declared part that needs only these is checked in full; one that needs another is checked
   * for its shape and names only, and in full once that pack is installed (stage 78 step 5).
   * Default: the packs `knownObjects` names an object of.
   */
  packs?: readonly string[];
}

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

/**
 * A shipped pack's screens (stage 47, ADR 0660), against its own manifest: each names a web block
 * of this pack and a component it exports (that both exist is the admin's build's check, which
 * fails on a missing one), and is gated by this pack's own tools, at least one of them for staff
 * only. A record screen is on one of this pack's objects or a base one. That only a shipped pack
 * declares screens is the host's check (`cos ext check` and install refuse a runtime one).
 */
export function screenIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  // The screen that is each object's page: an object has one.
  const pages = new Map<string, string>();
  for (const [name, screen] of Object.entries(m.screens ?? {})) {
    const path = `screens.${name}`;
    if (!SCREEN_NAME_RE.test(name)) add(path, `Screen name "${name}" must be camelCase`);
    if (
      !BLOCK_NAME_RE.test(screen.block) ||
      !screen.block.startsWith(`${m.id}-`) ||
      screen.block.includes("-native-")
    ) {
      add(
        `${path}.block`,
        `"${screen.block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(screen.export)) {
      add(`${path}.export`, `"${screen.export}" must be the name of a component (PascalCase)`);
    }
    const seen = new Set<string>();
    let staffOnly = false;
    screen.opens.forEach((tool, i) => {
      const at = `${path}.opens.${i}`;
      if (seen.has(tool)) add(at, `"${tool}" is named twice`);
      seen.add(tool);
      const spec = Object.hasOwn(m.tools, tool) ? m.tools[tool] : undefined;
      if (!spec) {
        add(at, `"${tool}" is not a tool of this pack: a screen is gated by its own pack's tools`);
        return;
      }
      const audiences = spec.audiences ?? ["staff"];
      if (!audiences.includes("staff")) {
        add(at, `"${tool}" is not for staff, so no member of staff could open this screen`);
      }
      if (audiences.every((a) => a === "staff")) staffOnly = true;
    });
    const writes = screen.writes ?? [];
    writes.forEach((object, i) => {
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      if (local === null || !Object.hasOwn(m.objects, local)) {
        add(`${path}.writes.${i}`, `"${object}" must be an object of this pack (${m.id}.<object>)`);
      }
    });
    const used = new Set<string>();
    (screen.uses ?? []).forEach((pack, i) => {
      const at = `${path}.uses.${i}`;
      if (!EXTENSION_ID_RE.test(pack)) add(at, `"${pack}" is not a pack's id`);
      else if (pack === m.id) add(at, "A screen is always given its own pack's hooks");
      else if (used.has(pack)) add(at, `"${pack}" is named twice`);
      used.add(pack);
    });
    if (screen.width === undefined) {
      add(
        `${path}.width`,
        `A screen names its page width: ${PAGE_WIDTHS.map((w) => `"${w}"`).join(", ")} (wide for a table, a list, a board, a timetable, a roster or a builder; standard for a record's or a detail page and a dashboard; narrow for settings, a form or a feed)`,
      );
    }
    if (!screen.opens.length && !writes.length) {
      add(
        `${path}.opens`,
        "A screen names at least one tool (opens) or object (writes) that gates it",
      );
    }
    // A record screen is a tab on a staff record page, about that one record: a gate of tools staff
    // share with customers (a coach logging a client's sets) is staff's there. Any other screen
    // names a tool for staff only, or writes an object, so no customer's screen becomes a staff one.
    if (screen.opens.length && !staffOnly && !writes.length && !screen.record) {
      add(
        `${path}.opens`,
        "A screen's gate names at least one tool for staff only: a tool open to customers or the public is never the only gate",
      );
    }
    if (screen.record) {
      const { object, as } = screen.record;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const own = local !== null && Object.hasOwn(m.objects, local);
      if (!own && object !== "person" && object !== "organisation") {
        add(
          `${path}.record.object`,
          `"${object}" must be an object of this pack (${m.id}.<object>), person or organisation`,
        );
      }
      if (!FIELD_NAME_RE.test(as)) add(`${path}.record.as`, `"${as}" must be a camelCase prop`);
      if (screen.record.tab === undefined) add(`${path}.record.tab`, missingTabMessage(object));
    }
    // A part of Today is about the day, never one record: it is given no record to show.
    if (screen.onToday && (screen.record || screen.page)) {
      add(
        `${path}.onToday`,
        "A screen on Today is about the day: a record screen or a record's page is never a part of it",
      );
    }
    if (screen.page) {
      const { object } = screen.page;
      if (!writes.includes(object)) {
        add(
          `${path}.page.object`,
          `"${object}" must be one of the objects this screen writes: a record's page is where it is changed`,
        );
      }
      if (screen.record) {
        add(`${path}.page`, "A record screen is a tab on a record's page, never the page itself");
      }
      const other = pages.get(object);
      if (other) add(`${path}.page.object`, `"${object}" already has its page: screens.${other}`);
      pages.set(object, name);
    }
  }
  return issues;
}

/**
 * Device roles and the tools open to a device (ADR 0781), against the manifest itself:
 *   - a tool open to `device` is open to nobody else, is a read or a write, and names a
 *     permission of this pack that a device role holds; it is no record action, waits for no
 *     person and is no staff tool's;
 *   - a device role holds at least one permission, each a permission of this pack's device tools
 *     only (never a staff tool's, a staff role's, a grantable or a restricted one), and names its
 *     screen: a web block of this pack and the component it exports.
 * That only a shipped pack declares device roles is the host's check (`cos ext check` and
 * install refuse a runtime one).
 */
export function deviceRoleIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const roles = m.deviceRoles ?? {};
  // A screen view's read (ADR 1032) is a device tool too: its permission is held by the screens
  // showing it, as a device role's is by the devices holding the role.
  const viewReads = new Set(Object.values(m.screenViews ?? {}).map((view) => view.read));
  const held = new Set([
    ...Object.values(roles).flatMap((role) => role.permissions),
    ...Object.entries(m.tools)
      .filter(([name]) => viewReads.has(name))
      .flatMap(([, tool]) => toolPermissions(tool)),
  ]);
  const staffHeld = new Set([
    ...Object.values(m.roles).flatMap((role) => role.permissions),
    ...(m.grantable ?? []),
    ...(m.restricted ?? []),
  ]);
  for (const [name, tool] of Object.entries(m.tools)) {
    const audiences = tool.audiences ?? [];
    if (!audiences.includes("device")) continue;
    const path = `tools.${name}`;
    if (audiences.length !== 1) {
      add(
        `${path}.audiences`,
        'A tool open to device is open to nobody else: audiences ["device"]',
      );
    }
    const permissions = toolPermissions(tool);
    if (!permissions.length) {
      add(`${path}.permission`, "A tool open to device names the permission a device role holds");
    }
    for (const permission of permissions) {
      if (!held.has(permission)) {
        add(`${path}.permission`, `No device role of this pack holds "${permission}"`);
      }
    }
    if (tool.recordAction || tool.grantLiftsRoleLimits) {
      add(path, "A tool open to device is no record action and lifts no staff role's limits");
    }
  }
  for (const [name, role] of Object.entries(roles)) {
    const path = `deviceRoles.${name}`;
    if (!FIELD_NAME_RE.test(name)) add(path, `Device role name "${name}" must be camelCase`);
    if (!role.permissions.length)
      add(`${path}.permissions`, "A device role holds at least one permission");
    for (const permission of role.permissions) {
      const tools = Object.values(m.tools).filter((t) => toolPermissions(t).includes(permission));
      const ok =
        EXTENSION_PERMISSION_RE.exec(permission)?.[1] === m.id &&
        tools.length > 0 &&
        tools.every((t) => t.audiences?.length === 1 && t.audiences[0] === "device");
      if (!ok) {
        add(
          `${path}.permissions`,
          `"${permission}" must be the permission of this pack's tools open to device only (audiences ["device"])`,
        );
      }
      if (staffHeld.has(permission)) {
        add(
          `${path}.permissions`,
          `"${permission}" is a staff role's, grantable or restricted: a device role's permission is held by devices only`,
        );
      }
    }
    if (
      !BLOCK_NAME_RE.test(role.screen.block) ||
      !role.screen.block.startsWith(`${m.id}-`) ||
      role.screen.block.includes("-native-")
    ) {
      add(
        `${path}.screen.block`,
        `"${role.screen.block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(role.screen.export)) {
      add(
        `${path}.screen.export`,
        `"${role.screen.export}" must be the name of a component (PascalCase)`,
      );
    }
  }
  return issues;
}

/** At most this many views a pack declares for screens. */
export const MAX_SCREEN_VIEWS = 30;

/**
 * Keys that name a person in a view's read (its input or output): a view about one person is
 * never one a screen may choose for itself (ADR 0781's note of 2026-12-09, ADR 1032).
 */
export const PERSON_KEY_RE = /person|people|client|member|customer|contact|patient|user/i;

/** The property names of a JSON Schema, at any depth, that name a person (`PERSON_KEY_RE`). */
export function personKeysOf(schema: unknown, at = ""): string[] {
  if (!schema || typeof schema !== "object") return [];
  const out: string[] = [];
  const node = schema as Record<string, unknown>;
  const properties = node.properties;
  if (properties && typeof properties === "object") {
    for (const [key, value] of Object.entries(properties as Record<string, unknown>)) {
      const path = at ? `${at}.${key}` : key;
      if (PERSON_KEY_RE.test(key)) out.push(path);
      out.push(...personKeysOf(value, path));
    }
  }
  for (const key of ["items", "additionalProperties", "anyOf", "oneOf", "allOf"]) {
    const child = node[key];
    if (Array.isArray(child)) for (const c of child) out.push(...personKeysOf(c, at));
    else out.push(...personKeysOf(child, at));
  }
  return [...new Set(out)];
}

/**
 * A shipped pack's screen views (stage 83 step 4, ADRs 1030 and 1032), against its own manifest:
 *   - a view's block is a web block of this pack, and its read a tool of this pack open to
 *     `device` only, a read, naming a permission of this pack no staff role, grant or restriction
 *     holds, waiting for no person, no record action, lifting no role's limits;
 *   - `selfSelect` only on a view about no one person: its read's input and output name no
 *     person (`PERSON_KEY_RE`).
 * That only a shipped pack declares views is the host's check (`cos ext check` and install refuse
 * a runtime one).
 */
export function screenViewIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const views = Object.entries(m.screenViews ?? {});
  if (m.screenPage) {
    const { block, export: name } = m.screenPage;
    if (!BLOCK_NAME_RE.test(block) || !block.startsWith(`${m.id}-`) || block.includes("-native-")) {
      add(
        "screenPage.block",
        `"${block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(name)) {
      add("screenPage.export", `"${name}" must be the name of a component (PascalCase)`);
    }
  }
  if (views.length > MAX_SCREEN_VIEWS) {
    add("screenViews", `A pack declares at most ${MAX_SCREEN_VIEWS} screen views`);
  }
  const staffHeld = new Set([
    ...Object.values(m.roles).flatMap((role) => role.permissions),
    ...(m.grantable ?? []),
    ...(m.restricted ?? []),
  ]);
  for (const [name, view] of views) {
    const path = `screenViews.${name}`;
    if (!FIELD_NAME_RE.test(name)) add(path, `Screen view name "${name}" must be camelCase`);
    if (
      !BLOCK_NAME_RE.test(view.block) ||
      !view.block.startsWith(`${m.id}-`) ||
      view.block.includes("-native-")
    ) {
      add(
        `${path}.block`,
        `"${view.block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(view.export)) {
      add(`${path}.export`, `"${view.export}" must be the name of a component (PascalCase)`);
    }
    const tool = Object.hasOwn(m.tools, view.read) ? m.tools[view.read] : undefined;
    if (!tool) {
      add(`${path}.read`, `"${view.read}" must be a tool of this pack`);
      continue;
    }
    const audiences = tool.audiences ?? [];
    if (audiences.length !== 1 || audiences[0] !== "device") {
      add(`${path}.read`, `A screen view's read is open to device only: tools.${view.read}`);
    }
    if (tool.risk !== "read") add(`${path}.read`, "A screen view's read is a read (risk read)");
    if (
      tool.personApproves ||
      tool.humanOnly ||
      tool.recordAction ||
      tool.grantLiftsRoleLimits ||
      tool.anyStaff ||
      tool.corePermission !== undefined
    ) {
      add(
        `${path}.read`,
        "A screen view's read waits for no person, is no record action, names no core permission and lifts no role's limits",
      );
    }
    const permissions = toolPermissions(tool);
    if (!permissions.length) {
      add(`${path}.read`, "A screen view's read names a permission of this pack");
    }
    for (const permission of permissions) {
      if (EXTENSION_PERMISSION_RE.exec(permission)?.[1] !== m.id) {
        add(`${path}.read`, `"${permission}" must be a permission of this pack`);
      }
      if (staffHeld.has(permission)) {
        add(
          `${path}.read`,
          `"${permission}" is a staff role's, grantable or restricted: a screen view's read is held by screens only`,
        );
      }
    }
    if (view.over && !view.selfSelect) {
      add(
        `${path}.over`,
        "A view runs over another only when the screen may choose it itself: add selfSelect",
      );
    }
    if (view.selfSelect) {
      const named = [
        ...personKeysOf(tool.inputSchema).map((k) => `input ${k}`),
        ...personKeysOf(tool.outputSchema).map((k) => `output ${k}`),
      ];
      if (named.length) {
        add(
          `${path}.selfSelect`,
          `A screen chooses for itself only a view about no one person; tools.${view.read} names a person (${named.join(", ")}): leave selfSelect out, so staff put it on a screen`,
        );
      }
    }
  }
  return issues;
}

/**
 * A shipped pack's Today items (stage 60, ADR 0870), against its own manifest: at most 8, keys
 * camelCase, a count or a percent (never money: that is the host's, through Finance reports), gated
 * by this pack's own tools as a screen is (at least one for staff only), rows that open one of
 * this pack's objects or a base one, and a web screen this pack declares. What the SQL reads,
 * that it writes nothing and that it returns `value` is the host's check (it has the SQL guards);
 * so is that only a shipped pack declares items (`cos ext check` and install refuse a runtime one).
 */
export function todayItemIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const items = Object.entries(m.todayItems ?? {});
  if (items.length > MAX_TODAY_ITEMS) {
    add("todayItems", `A pack declares at most ${MAX_TODAY_ITEMS} Today items`);
  }
  for (const [name, item] of items) {
    const path = `todayItems.${name}`;
    if (!SCREEN_NAME_RE.test(name)) add(path, `Today item name "${name}" must be camelCase`);
    if (!(TODAY_ITEM_FORMATS as readonly string[]).includes(item.format)) {
      add(
        `${path}.format`,
        /money|currency|amount/i.test(item.format)
          ? "A pack declares no money item: money on Today is the host's, from Finance reports (stage 52)"
          : `"${item.format}" must be one of ${TODAY_ITEM_FORMATS.join(", ")}`,
      );
    }
    const seen = new Set<string>();
    let staffOnly = false;
    item.opens.forEach((tool, i) => {
      const at = `${path}.opens.${i}`;
      if (seen.has(tool)) add(at, `"${tool}" is named twice`);
      seen.add(tool);
      const spec = Object.hasOwn(m.tools, tool) ? m.tools[tool] : undefined;
      if (!spec) {
        add(
          at,
          `"${tool}" is not a tool of this pack: a Today item is gated by its own pack's tools`,
        );
        return;
      }
      const audiences = spec.audiences ?? ["staff"];
      if (!audiences.includes("staff")) {
        add(at, `"${tool}" is not for staff, so no member of staff could see this item`);
      }
      if (audiences.every((a) => a === "staff")) staffOnly = true;
    });
    if (!item.opens.length) {
      add(`${path}.opens`, "A Today item names at least one of this pack's tools that gates it");
    } else if (!staffOnly) {
      add(
        `${path}.opens`,
        "A Today item's gate names at least one tool for staff only: a tool open to customers or the public is never the only gate",
      );
    }
    if (item.rows) {
      const { label, detail, record } = item.rows;
      for (const [key, column] of [
        ["label", label],
        ["detail", detail],
        ["record.id", record.id],
      ] as const) {
        if (column !== undefined && !COLUMN_NAME_RE.test(column)) {
          add(`${path}.rows.${key}`, `"${column}" must be the name of a column the rows return`);
        }
      }
      const local = record.object.startsWith(`${m.id}.`)
        ? record.object.slice(m.id.length + 1)
        : null;
      const own = local !== null && Object.hasOwn(m.objects, local);
      if (!own && record.object !== "person" && record.object !== "organisation") {
        add(
          `${path}.rows.record.object`,
          `"${record.object}" must be an object of this pack (${m.id}.<object>), person or organisation`,
        );
      }
    }
    if (item.web && !Object.hasOwn(m.screens ?? {}, item.web.screen)) {
      add(`${path}.web.screen`, `"${item.web.screen}" is not a screen this pack declares`);
    }
  }
  return issues;
}

/**
 * A shipped pack's sections of My account (stage 48, ADR 0710), against its own manifest: each
 * names a web block of this pack (never a native one) and a native block of this pack, at least
 * one of the two, each with a component it exports; sits before the base sections; and shows on
 * records of this pack's own objects that declare a customer (`has`, never empty). What the
 * blocks are (their skin, their pack, that they call only what a customer or the public may) is
 * read from their block.json by `cos ext check`; that only a shipped pack declares sections is the
 * host's check (`cos ext check` and install refuse a runtime one).
 */
export function portalIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  for (const [key, section] of Object.entries(m.portal ?? {})) {
    const path = `portal.${key}`;
    if (!SCREEN_NAME_RE.test(key)) add(path, `Section key "${key}" must be camelCase`);
    if (!section.web && !section.native) {
      add(path, "A section names its web block, its native block, or both");
    }
    if (section.web) {
      const { block } = section.web;
      if (
        !BLOCK_NAME_RE.test(block) ||
        !block.startsWith(`${m.id}-`) ||
        block.includes("-native-")
      ) {
        add(
          `${path}.web.block`,
          `"${block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
        );
      }
    }
    if (section.native) {
      const { block } = section.native;
      if (!BLOCK_NAME_RE.test(block) || !block.startsWith(`${m.id}-native-`)) {
        add(
          `${path}.native.block`,
          `"${block}" must be a native block of this pack (${m.id}-native-<name>, never a web one or another pack's)`,
        );
      }
    }
    for (const skin of ["web", "native"] as const) {
      const named = section[skin]?.export;
      if (named !== undefined && !COMPONENT_NAME_RE.test(named)) {
        add(`${path}.${skin}.export`, `"${named}" must be the name of a component (PascalCase)`);
      }
    }
    if (section.order < PORTAL_ORDER.min || section.order > PORTAL_ORDER.max) {
      add(
        `${path}.order`,
        `A section's order is ${PORTAL_ORDER.min} to ${PORTAL_ORDER.max}: the base sections come after`,
      );
    }
    if (!section.has.length) {
      add(
        `${path}.has`,
        "A section names at least one object whose records are the customer's: a page anyone may open is a page the client links to, not a section",
      );
    }
    const seen = new Set<string>();
    section.has.forEach((object, i) => {
      const at = `${path}.has.${i}`;
      if (seen.has(object)) add(at, `"${object}" is named twice`);
      seen.add(object);
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const own = local !== null && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!own) {
        add(at, `"${object}" must be an object of this pack (${m.id}.<object>)`);
      } else if (!own.customer) {
        add(
          at,
          `"${object}" declares no customer: a section shows on records that are the customer's own`,
        );
      }
    });
  }
  return issues;
}

/**
 * The contract check: structure (zod), names, references, permissions and formulas. Returns
 * every issue found (empty when the manifest is valid) and the parsed manifest when it parsed.
 */
/** Every property name of a JSON schema, at any depth (objects, arrays, unions). */
function schemaKeys(schema: unknown, into: Set<string> = new Set()): Set<string> {
  if (!schema || typeof schema !== "object") return into;
  const node = schema as Record<string, unknown>;
  const properties = node.properties;
  if (properties && typeof properties === "object") {
    for (const [key, value] of Object.entries(properties as Record<string, unknown>)) {
      into.add(key);
      schemaKeys(value, into);
    }
  }
  for (const key of ["items", "additionalProperties"]) schemaKeys(node[key], into);
  for (const key of ["anyOf", "oneOf", "allOf"]) {
    if (Array.isArray(node[key])) for (const part of node[key] as unknown[]) schemaKeys(part, into);
  }
  return into;
}

export function validateManifest(
  input: unknown,
  options: ValidateOptions = {},
): { manifest: ExtensionManifest | null; issues: ManifestIssue[] } {
  const whole = validateWhole(input, options);
  const declared = whole.manifest;
  if (!declared?.parts || !Object.keys(declared.parts).length) return whole;
  // Declared parts (stage 78 step 5, ADR 1130). The pack alone, every part off, is checked above:
  // nothing of the pack's own may lean on what a part adds. Each part is then checked merged in
  // on its own, and all of them together, and what the check finds in what a part added is
  // reported at the part. A part needing a pack that is not here is checked for its shape and
  // names only; its contents are checked when that pack is installed (the install re-checks it).
  const issues: ManifestIssue[] = [...whole.issues];
  const seen = new Set(issues.map((i) => `${i.path}|${i.message}`));
  const push = (issue: ManifestIssue) => {
    const key = `${issue.path}|${issue.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push(issue);
  };
  for (const issue of partIssues(declared)) push({ code: "contract", ...issue });
  const packs = new Set([
    ...(options.packs ?? []),
    ...(options.knownObjects ?? []).filter((o) => o.includes(".")).map((o) => o.split(".")[0]),
  ]);
  const ready = Object.entries(declared.parts)
    .filter(([, part]) => (part.needs ?? []).every((id) => packs.has(id)))
    .map(([name]) => name);
  const sets = [...ready.map((name) => [name]), ...(ready.length > 1 ? [ready] : [])];
  for (const names of sets) {
    const withParts = mergeParts(declared, names);
    for (const issue of withParts.issues) push({ code: "contract", ...issue });
    const result = validateWhole({ ...withParts.manifest, parts: undefined }, options);
    for (const issue of result.issues) {
      if (whole.issues.some((w) => w.path === issue.path && w.message === issue.message)) continue;
      const at = declaredPath(withParts.origins, issue.path);
      push(
        at
          ? { ...issue, path: at }
          : {
              ...issue,
              path: `parts.${names.join(", parts.")}`,
              message: `${issue.path}: ${issue.message}`,
            },
      );
    }
  }
  return { manifest: declared, issues };
}

/** The contract check of one manifest as it is, parts aside (`validateManifest` adds them). */
function validateWhole(
  input: unknown,
  options: ValidateOptions = {},
): { manifest: ExtensionManifest | null; issues: ManifestIssue[] } {
  const issues: ManifestIssue[] = [];
  const contract = (path: string, message: string) =>
    issues.push({ code: "contract", path, message });

  const parsed = manifestSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      contract(issue.path.join(".") || "(root)", issue.message);
    }
    return { manifest: null, issues };
  }
  const m = parsed.data;

  if (
    !EXTENSION_ID_RE.test(m.id) ||
    RESERVED_EXTENSION_IDS.has(m.id) ||
    options.reservedIds?.includes(m.id)
  ) {
    contract(
      "id",
      `Extension id "${m.id}" must be 2-30 lowercase letters or digits, start with a letter, and not be reserved`,
    );
  }
  if (!SEMVER_RE.test(m.version))
    contract("version", `Version "${m.version}" must be semver, e.g. 1.0.0`);
  if (!SUPPORTED_CONTRACT_VERSIONS.includes(m.contractVersion)) {
    contract(
      "contractVersion",
      `Contract version ${m.contractVersion} is not supported (supported: ${SUPPORTED_CONTRACT_VERSIONS.join(", ")})`,
    );
  }

  const ownObjects = Object.keys(m.objects).map((name) => `${m.id}.${name}`);
  const known = new Set<string>([
    ...CORE_OBJECT_NAMES,
    ...(options.knownObjects ?? []),
    ...ownObjects,
  ]);

  const checkFields = (
    base: string,
    object: string,
    fields: Record<string, FieldManifest>,
    env: Record<string, FormulaFieldRef>,
  ) => {
    for (const [name, field] of Object.entries(fields)) {
      const path = `${base}.${name}`;
      if (!FIELD_NAME_RE.test(name)) {
        contract(
          path,
          `Field name "${name}" must be camelCase letters and digits, starting lowercase`,
        );
      }
      if (RESERVED_FIELD_NAMES.has(name)) contract(path, `"${name}" is reserved on every record`);
      if (field.renamedFrom !== undefined && !FIELD_NAME_RE.test(field.renamedFrom)) {
        contract(`${path}.renamedFrom`, "renamedFrom must be a valid field name");
      }
      if (field.renamedFrom === name)
        contract(`${path}.renamedFrom`, "renamedFrom equals the name");
      if (field.type === "select" || field.type === "multiSelect") {
        // One whose options admins add to (a pick-or-add list: where an item is) may start empty.
        if (!field.options?.length && field.editableOptions !== true)
          contract(`${path}.options`, `${field.type} fields need options`);
        const values = field.options?.map((o) => o.value) ?? [];
        if (new Set(values).size !== values.length) {
          contract(`${path}.options`, "Option values must be unique");
        }
        for (const option of field.options ?? []) {
          if (!option.requires?.length) continue;
          if (field.type !== "select") {
            contract(`${path}.options`, "Only select fields take `requires`");
            continue;
          }
          for (const required of option.requires) {
            if (!(required in fields)) {
              contract(
                `${path}.options`,
                `Option "${option.value}" requires "${required}", which is not a field here`,
              );
            }
          }
        }
        if (!field.editableOptions && field.options?.some((o) => o.fixed !== undefined)) {
          contract(`${path}.options`, "Only fields with editableOptions take `fixed`");
        }
      } else if (field.options) {
        contract(`${path}.options`, `Only select and multiSelect fields take options`);
      }
      if (
        field.editableOptions !== undefined &&
        field.type !== "select" &&
        field.type !== "multiSelect"
      ) {
        contract(
          `${path}.editableOptions`,
          "Only select and multiSelect fields take editableOptions",
        );
      }
      if (field.type === "relation") {
        if (!field.to) contract(`${path}.to`, "relation fields need `to`");
        else if (
          !(RELATION_CORE_TARGETS as readonly string[]).includes(field.to) &&
          !(field.to.includes(".") && known.has(field.to))
        ) {
          contract(
            `${path}.to`,
            `Unknown relation target "${field.to}". Use person, organisation, task, location or <extension>.<object>`,
          );
        }
      } else if (field.to !== undefined || field.many !== undefined) {
        contract(path, "Only relation fields take `to` and `many`");
      }
      if (field.type === "currency" && field.currency === undefined) {
        // Default applied by the host; nothing to report.
      } else if (field.type !== "currency" && field.currency !== undefined) {
        contract(`${path}.currency`, "Only currency fields take `currency`");
      }
      if (field.readOnly && field.required) {
        contract(`${path}.readOnly`, "A read-only field is set by the host and cannot be required");
      }
      if (field.format !== undefined && !FORMAT_TYPES[field.format].includes(field.type)) {
        contract(
          `${path}.format`,
          `The ${field.format} format is for ${FORMAT_TYPES[field.format].join(" or ")} fields`,
        );
      }
      if ((field.format === "record") !== (field.refersTo !== undefined)) {
        contract(
          `${path}.refersTo`,
          "A record format names the objects its id may be of (refersTo), and only it does",
        );
      }
      const placed = field.format === "region" || field.format === "postcode";
      if (placed !== (field.countryField !== undefined)) {
        contract(
          `${path}.countryField`,
          "A region or postcode format names the country field it is of (countryField), and only it does",
        );
      } else if (placed) {
        const of = Object.hasOwn(fields, field.countryField ?? "")
          ? fields[field.countryField ?? ""]
          : undefined;
        if (of?.type !== "country") {
          contract(
            `${path}.countryField`,
            `"${field.countryField}" is not a country field of this object`,
          );
        }
      }
      if ((field.format === "address") !== (field.addressFields !== undefined)) {
        contract(
          `${path}.addressFields`,
          "An address format names the fields that hold its other parts (addressFields), and only it does",
        );
      } else if (field.addressFields) {
        for (const [part, other] of Object.entries(field.addressFields)) {
          const of = Object.hasOwn(fields, other) ? fields[other] : undefined;
          const fits =
            other !== name &&
            (of?.type === "text" || (part === "country" && of?.type === "country"));
          if (!fits) {
            contract(
              `${path}.addressFields.${part}`,
              `"${other}" is not a ${part === "country" ? "country or text" : "text"} field of this object`,
            );
          }
        }
      }
      if (field.zoneField !== undefined) {
        const zone = Object.hasOwn(fields, field.zoneField) ? fields[field.zoneField] : undefined;
        if (field.type !== "datetime") {
          contract(
            `${path}.zoneField`,
            "Only a datetime field names the time zone it is in (zoneField)",
          );
        } else if (zone?.type !== "timezone") {
          contract(
            `${path}.zoneField`,
            `"${field.zoneField}" is not a timezone field of this object`,
          );
        }
      }
      if (field.format === "timeOfDayEnd" && !field.readOnly && (field.min ?? 0) < 1) {
        contract(
          `${path}.min`,
          "An end-of-day time is an upper bound: give it min 1, so 00:00 (allowing nothing) is refused",
        );
      }
      if (field.snapshotOf !== undefined) {
        const of = fields[field.snapshotOf];
        if (field.type !== "text") {
          contract(`${path}.snapshotOf`, "Only a text field keeps a name (snapshotOf)");
        } else if (!of || !(of.type === "user" || (of.type === "relation" && !of.many))) {
          contract(
            `${path}.snapshotOf`,
            `"${field.snapshotOf}" is not a user field or a single relation here`,
          );
        }
      }
      if (field.internal && field.required) {
        contract(
          `${path}.internal`,
          "An internal field cannot be required: no form shows it to fill in",
        );
      }
      checkDocumentField(path, name, field, fields, known, contract);
      if (["number", "currency", "percent"].includes(field.type)) {
        if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
          contract(`${path}.min`, "min is above max");
        }
        if (typeof field.default === "number") {
          const d = field.default;
          const step = field.step;
          if (
            (field.min !== undefined && d < field.min) ||
            (field.max !== undefined && d > field.max) ||
            (step !== undefined && !onStep(d, field.min ?? 0, step))
          ) {
            contract(`${path}.default`, "The default is outside the field's min, max or step");
          }
        }
      } else {
        for (const key of ["min", "max", "step"] as const) {
          if (field[key] !== undefined)
            contract(`${path}.${key}`, `Only number fields take ${key}`);
        }
      }
      if (field.type === "formula") {
        if (field.required) contract(`${path}.required`, "Formula fields cannot be required");
        if (field.track)
          contract(`${path}.track`, "Formula fields cannot be tracked on the timeline");
        if (!field.expression?.trim()) {
          contract(`${path}.expression`, "formula fields need an expression");
        } else {
          const result = checkFormula(field.expression, { fields: env }, name);
          if (!result.ok) {
            issues.push({
              code: result.issue.code,
              path: `${path}.expression`,
              message: `${object}.${name}: ${result.issue.message}`,
              span: result.issue.span,
            });
          }
        }
      } else if (field.expression !== undefined) {
        contract(`${path}.expression`, "Only formula fields take an expression");
      }
    }
  };

  for (const [name, object] of Object.entries(m.objects)) {
    const path = `objects.${name}`;
    if (!OBJECT_NAME_RE.test(name)) {
      contract(
        path,
        `Object name "${name}" must be lowercase letters and digits, starting with a letter`,
      );
    }
    if (RESERVED_OBJECT_NAMES.has(name)) contract(path, `"${name}" is a reserved object name`);
    if (object.renamedFrom !== undefined && !OBJECT_NAME_RE.test(object.renamedFrom)) {
      contract(`${path}.renamedFrom`, "renamedFrom must be a valid object name");
    }
    const title = object.fields[object.titleField];
    if (!title) {
      contract(`${path}.titleField`, `titleField "${object.titleField}" is not a field of ${name}`);
    } else if (!TEXT_LIKE.includes(title.type)) {
      contract(
        `${path}.titleField`,
        `titleField must be a text-like field (${TEXT_LIKE.join(", ")})`,
      );
    }
    // Every record's own timestamps can be read too, as on the host (formulaEnvironment).
    const env = objectFormulaEnvironment(object);
    checkFields(`${path}.fields`, `${m.id}.${name}`, object.fields, env);
    checkObjectBehaviour(m, name, object, contract);
    checkArchetypeMark(name, object, contract);
    checkObjectParties(m.objects, name, object, contract);
    checkObjectCapacity(m, name, object, contract);
    checkObjectSellable(m, name, object, contract);
    checkObjectStock(m, name, object, contract);
    checkObjectStockMoves(m, name, object, contract);
    checkObjectAllowance(m, name, object, contract);
    checkObjectDiscount(m, name, object, contract);
    checkObjectAgreements(m, name, object, contract);
    checkObjectHealthNotes(m, name, object, contract);
    checkObjectStates(m, name, object, contract);
    checkObjectClaims(m, name, object, contract);
    checkObjectUnique(m, name, object, contract);
    checkObjectRecurring(m, name, object, contract);
    checkObjectStaffed(m, name, object, contract);
    checkObjectWorkedOn(m, name, object, contract);
    checkObjectBillable(m, name, object, contract);
    checkObjectTeam(m, name, object, contract);
    checkObjectOccupies(m, name, object, contract);
    checkObjectLocated(m, name, object, contract);
    checkObjectCalendarEntry(m, name, object, contract);
    checkObjectIntake(m, name, object, contract);
    checkObjectChecklists(m, name, object, contract);
    object.requireOneOf?.forEach((group, i) => {
      for (const field of group) {
        if (!object.fields[field]) {
          contract(`${path}.requireOneOf.${i}`, `"${field}" is not a field of ${name}`);
        }
      }
    });
    object.differ?.forEach((pair, i) => {
      for (const field of pair) {
        if (!object.fields[field]) {
          contract(`${path}.differ.${i}`, `"${field}" is not a field of ${name}`);
        }
      }
      if (pair[0] === pair[1]) contract(`${path}.differ.${i}`, "name two different fields");
    });
    if (object.replacedBy !== undefined) {
      const by = object.fields[object.replacedBy];
      const self = `${m.id}.${name}`;
      if (by?.type !== "relation" || by.to !== self || by.many) {
        contract(
          `${path}.replacedBy`,
          `"${object.replacedBy}" is not a relation of ${name} to one ${self}`,
        );
      }
    }
    for (const field of object.titleDefault?.from ?? []) {
      if (object.fields[field]?.type !== "relation") {
        contract(`${path}.titleDefault`, `"${field}" is not a relation field of ${name}`);
      }
    }
    checkObjectByHand(m, name, object, contract);
    for (const [fieldName, field] of Object.entries(object.fields)) {
      const fieldPath = `${path}.fields.${fieldName}`;
      if (field.default !== undefined) {
        const expected =
          field.type === "boolean"
            ? "boolean"
            : ["number", "currency", "percent"].includes(field.type)
              ? "number"
              : ["text", "longText", "select", "date", "email", "phone", "url"].includes(field.type)
                ? "string"
                : null;
        if (!expected) contract(`${fieldPath}.default`, `${field.type} fields take no default`);
        else if (typeof field.default !== expected) {
          contract(`${fieldPath}.default`, `The default must be a ${expected}`);
        } else if (
          field.type === "select" &&
          !field.options?.some((o) => o.value === field.default)
        ) {
          contract(`${fieldPath}.default`, "The default must be one of the options");
        }
      }
      if (field.defaultSetting !== undefined && !m.settings[field.defaultSetting]) {
        contract(
          `${fieldPath}.defaultSetting`,
          `"${field.defaultSetting}" is not one of this extension's settings`,
        );
      }
    }
    if (object.owner !== undefined) {
      const owner = object.fields[object.owner];
      if (!owner) contract(`${path}.owner`, `owner "${object.owner}" is not a field of ${name}`);
      else if (owner.type !== "user") contract(`${path}.owner`, "owner must name a user field");
    }
    if (object.customer !== undefined) {
      const c = object.customer;
      const whose = object.fields[c.field];
      if (!whose) {
        contract(`${path}.customer.field`, `customer field "${c.field}" is not a field of ${name}`);
      } else if (whose.type !== "relation" || whose.to !== "person" || whose.many) {
        contract(`${path}.customer.field`, "customer.field must be a relation to one person");
      }
      for (const key of ["read", "write"] as const) {
        if (new Set(c[key]).size !== c[key].length) {
          contract(`${path}.customer.${key}`, `customer.${key} lists a field twice`);
        }
        for (const fieldName of c[key]) {
          // The record's own times are fields every record has (the host sets them): a customer
          // may read when their record was made or last changed, never set it.
          if (key === "read" && CUSTOMER_READ_HOST_FIELDS.has(fieldName)) continue;
          if (!object.fields[fieldName]) {
            contract(
              `${path}.customer.${key}`,
              `customer.${key} lists "${fieldName}", which is not a field of ${name}`,
            );
          }
        }
      }
      for (const fieldName of c.write) {
        if (fieldName === c.field) {
          contract(`${path}.customer.write`, "customer.write may not list the customer field");
        }
        if (!c.read.includes(fieldName)) {
          contract(
            `${path}.customer.write`,
            `customer.write lists "${fieldName}", which customer.read does not`,
          );
        }
      }
    }
  }

  // What the public may read (ADR 0438): fields of the object's own, and a condition on a
  // state of the record or of one record of this extension it points to.
  // What every signed-in customer may read (ADR 0447) has the same shape and the same checks.
  const readDeclarations = Object.entries(m.objects).flatMap(([name, object]) =>
    (["public", "signedIn"] as const).flatMap((key) => {
      const declared = object[key];
      return declared ? [{ name, object, key, p: declared }] : [];
    }),
  );
  for (const { name, object, key, p } of readDeclarations) {
    const path = `objects.${name}.${key}`;
    // A publishable object with an author (ADR 0810) declares both: the author reads the working
    // copy, the public the published version.
    if (key === "public" && object.customer && !object.publishable) {
      contract(path, "An object declares customer or public, not both");
    }
    if (key === "signedIn" && object.public) {
      contract(
        path,
        "An object declares public or signedIn, not both: the public's is read by customers too",
      );
    }
    if (new Set(p.read).size !== p.read.length)
      contract(`${path}.read`, `${key}.read lists a field twice`);
    for (const fieldName of p.read) {
      const hostField =
        key === "public" &&
        object.publishable !== undefined &&
        (fieldName === "publishedAt" || fieldName === "publishedVersion");
      if (!object.fields[fieldName] && !hostField) {
        contract(
          `${path}.read`,
          `${key}.read lists "${fieldName}", which is not a field of ${name}`,
        );
      }
    }
    if (key === "signedIn" && object.customer) {
      // Shared records are read with the fields a customer reads of their own, and no other.
      for (const fieldName of p.read) {
        if (!object.customer.read.includes(fieldName)) {
          contract(
            `${path}.read`,
            `signedIn.read lists "${fieldName}", which customer.read does not: a shared record shows no more than one's own`,
          );
        }
      }
    }
    if (!p.when) continue;
    // One condition, or a list of them that must all hold (ADR 0689).
    const list = Array.isArray(p.when);
    whenConditions(p.when).forEach((when, i) => {
      const at = list ? `${path}.when.${i}` : `${path}.when`;
      let target = object;
      let targetName = name;
      if (when.is !== undefined) {
        // A tick box of the record itself: ticked, or not (empty included).
        const box = when.field === undefined ? undefined : object.fields[when.field];
        if (when.via !== undefined || when.in !== undefined || box?.type !== "boolean") {
          contract(at, `${key}.when.is names a boolean field of ${name}, with no via and no in`);
        }
        return;
      }
      if (when.via !== undefined) {
        const via = object.fields[when.via];
        const local =
          via?.type === "relation" && !via.many && via.to?.startsWith(`${m.id}.`)
            ? via.to.slice(m.id.length + 1)
            : null;
        const pointed = local ? m.objects[local] : undefined;
        if (!pointed || !local) {
          contract(
            `${at}.via`,
            `${key}.when.via must name a relation of ${name} to one record of another of this extension's objects`,
          );
          return;
        }
        target = pointed;
        targetName = local;
      }
      if (when.field === undefined && when.in === undefined) {
        // `via` alone (ADR 0689): the record it points to is one the public reads.
        if (when.via === undefined) {
          contract(at, `${key}.when needs a field and its values, or a via`);
        } else if (key !== "public") {
          contract(
            `${at}.via`,
            "via alone is the public's: it reads the record it points to as the public does",
          );
        } else if (!target.public) {
          contract(
            `${at}.via`,
            `${targetName} declares no public: via alone means its record is one the public reads`,
          );
        } else if (whenConditions(target.public.when).some((c) => c.field === undefined)) {
          contract(
            `${at}.via`,
            `${targetName}'s own public.when uses via alone: one step only, no chains`,
          );
        }
        return;
      }
      if (when.field === undefined || when.in === undefined) {
        contract(at, `${key}.when names a field and its values (in) together`);
        return;
      }
      const field = target.fields[when.field];
      if (field?.type !== "select") {
        contract(`${at}.field`, `${key}.when.field must name a select field of ${targetName}`);
        return;
      }
      const values = new Set(
        (field.options ?? []).map((o) => (typeof o === "string" ? o : o.value)),
      );
      for (const value of when.in) {
        if (!values.has(value)) {
          contract(`${at}.in`, `"${value}" is not an option of ${targetName}.${when.field}`);
        }
      }
    });
  }

  // Versions (ADR 0446): the content a version keeps is fields of the object's own that a person
  // edits, and the host's two published fields are not taken.
  for (const [name, object] of Object.entries(m.objects)) {
    const p = object.publishable;
    if (!p) continue;
    const path = `objects.${name}.publishable`;
    if (new Set(p.content).size !== p.content.length) {
      contract(`${path}.content`, "publishable.content lists a field twice");
    }
    for (const fieldName of p.content) {
      const field = object.fields[fieldName];
      if (!field) {
        contract(`${path}.content`, `"${fieldName}" is not a field of ${name}`);
      } else if (field.type === "formula" || (field.readOnly && !object.customer)) {
        // With an author (ADR 0810) the content is the author's and what the host sets beside it
        // (what a review is about): a read-only field may be content, a formula still not.
        contract(
          `${path}.content`,
          `"${fieldName}" is ${field.type === "formula" ? "a formula" : "read-only"}: content is what staff edit`,
        );
      }
    }
    // The records that run its versions (ADR 1340, amended 2026-12-22): one of this extension's
    // objects, its relation here, a number field for the version and a select for when it runs.
    if (p.pinnedBy) {
      const pin = p.pinnedBy;
      const holder = m.objects[pin.object];
      const at = `${path}.pinnedBy`;
      if (!holder) {
        contract(`${at}.object`, `"${pin.object}" is not an object of this extension`);
      } else {
        const link = holder.fields[pin.field];
        if (link?.type !== "relation" || (link.to !== name && link.to !== `${m.id}.${name}`)) {
          contract(
            `${at}.field`,
            `pinnedBy.field must name a relation of ${pin.object} to ${name}`,
          );
        }
        if (holder.fields[pin.version]?.type !== "number") {
          contract(`${at}.version`, `pinnedBy.version must name a number field of ${pin.object}`);
        }
        const live = holder.fields[pin.live.field];
        const values = new Set((live?.options ?? []).map((o) => o.value));
        if (live?.type !== "select" || pin.live.in.some((v) => !values.has(v))) {
          contract(
            `${at}.live`,
            `pinnedBy.live must name a select field of ${pin.object} and values it has`,
          );
        }
      }
    }
    // The address and the date a reader is shown (stage 28, ADR 0441, ADR 0442).
    if (p.slug !== undefined) {
      const slug = object.fields[p.slug];
      if (slug?.type !== "slug") {
        contract(`${path}.slug`, `publishable.slug must name a slug field of ${name}`);
      } else if (p.content.includes(p.slug)) {
        contract(
          `${path}.slug`,
          "The slug is the record's address, not content: leave it out of content",
        );
      }
    }
    if (p.date !== undefined) {
      const date = object.fields[p.date];
      if (!date || (date.type !== "date" && date.type !== "datetime")) {
        contract(`${path}.date`, `publishable.date must name a date or datetime field of ${name}`);
      } else if (!p.content.includes(p.date)) {
        contract(`${path}.date`, "publishable.date is content: list it in content too");
      }
    }
    // Staff read names (ADR 0708): the title of a related record of the same pack, beside the
    // values a staff reader is given; never a person, an organisation or another pack's record.
    if (p.staffNames !== undefined) {
      if (p.staffRead !== true) {
        contract(`${path}.staffNames`, "publishable.staffNames needs staffRead");
      }
      for (const entry of p.staffNames) {
        const fieldName = typeof entry === "string" ? entry : entry.field;
        const orderName = typeof entry === "string" ? undefined : entry.order;
        const field = object.fields[fieldName];
        const to = field?.type === "relation" ? field.to : undefined;
        const local = to?.startsWith(`${m.id}.`) ? to.slice(m.id.length + 1) : undefined;
        if (!p.content.includes(fieldName) || !to || field?.many) {
          contract(
            `${path}.staffNames`,
            `"${fieldName}" must be a single relation field listed in content`,
          );
        } else if (local === undefined || !m.objects[local] || local === name) {
          contract(
            `${path}.staffNames`,
            `"${fieldName}" must relate to another object of this pack (${m.id}.*)`,
          );
        } else {
          // Its title goes to every staff reader, pack roles included, read as it is on the
          // record: so the target is a plain grouping object with no row rules of its own (no
          // versions whose draft is not yet published, no customer, no access holders), and its
          // title is plain text (never an email, a phone or a choice).
          const target = m.objects[local] as (typeof m.objects)[string];
          const rules = (
            [
              ["publishable", target.publishable],
              ["customer", target.customer],
              ["customerVia", target.customerVia],
              ["access", target.access],
            ] as const
          )
            .filter(([, declared]) => declared !== undefined)
            .map(([key]) => key);
          if (rules.length) {
            contract(
              `${path}.staffNames`,
              `"${fieldName}" relates to ${m.id}.${local}, which declares ${rules.join(", ")}: staffNames names only an object with no row rules of its own`,
            );
          } else if (target.fields[target.titleField]?.type !== "text") {
            contract(
              `${path}.staffNames`,
              `"${fieldName}" relates to ${m.id}.${local}, whose title field is not plain text`,
            );
          } else if (orderName !== undefined && target.fields[orderName]?.type !== "number") {
            contract(
              `${path}.staffNames`,
              `"${fieldName}" orders by "${orderName}", which is not a number field of ${m.id}.${local}`,
            );
          }
        }
      }
    }
    // The states a record may be published in (ADR 0810): values of the object's states field.
    if (p.publishIn !== undefined) {
      const stateField = object.states ? object.fields[object.states.field] : undefined;
      if (!object.states || stateField?.type !== "select") {
        contract(`${path}.publishIn`, "publishable.publishIn names states: declare states first");
      } else {
        const states = new Set(
          (stateField.options ?? []).map((o) => (typeof o === "string" ? o : o.value)),
        );
        if (new Set(p.publishIn).size !== p.publishIn.length) {
          contract(`${path}.publishIn`, "publishable.publishIn lists a state twice");
        }
        for (const state of p.publishIn) {
          if (!states.has(state)) {
            contract(
              `${path}.publishIn`,
              `"${state}" is not a state of ${name} (${object.states.field})`,
            );
          }
        }
      }
    }
    if (object.public) {
      // Without a slug the public's records are listed only (ADR 0810): content.list, never
      // content.get. The public reads the published version (ADR 0442): its content, its address and when it
      // went live, and fields the host keeps on the working copy that are not computed from it.
      for (const fieldName of object.public.read) {
        const field = object.fields[fieldName];
        if (field?.type === "formula") {
          contract(
            `objects.${name}.public.read`,
            `public.read lists "${fieldName}", a formula: on a publishable object a formula reads the working copy`,
          );
        }
      }
    }
    // An author (ADR 0810): the customer reads and writes the working copy; anyone else outside
    // reads only the published version, never by an address and never whose it is.
    if (object.customerVia) {
      contract(
        path,
        "A publishable object declares no customerVia: what outsiders read of it is its published version",
      );
    }
    if (object.customer) {
      if (p.slug !== undefined) {
        contract(
          `${path}.slug`,
          "A publishable object with an author (customer) has no slug: its records are listed, not addressed",
        );
      }
      if (object.public?.read.includes(object.customer.field)) {
        contract(
          `objects.${name}.public.read`,
          `public.read lists "${object.customer.field}", the author: the public never reads whose it is`,
        );
      }
      // The public reads a field that is not content from the working copy, as it is now: one
      // the author writes would reach the website unapproved (the review of #367).
      const content = new Set(p.content);
      for (const field of object.public?.read ?? []) {
        if (object.customer.write.includes(field) && !content.has(field)) {
          contract(
            `objects.${name}.public.read`,
            `public.read lists "${field}", which the author writes: list it in publishable.content, so the public reads it only as a person published it`,
          );
        }
      }
      // The day it goes live is filled by the publish, which the author's fields refuse.
      if (p.date !== undefined && object.customer.write.includes(p.date)) {
        contract(
          `${path}.date`,
          `publishable.date "${p.date}" is filled when it is published: the author does not write it`,
        );
      }
    }
    for (const taken of PUBLISHED_FIELD_NAMES) {
      const clash =
        Object.hasOwn(object.fields, taken) ||
        Object.values(object.fields).some((f) => f.paths && taken in f.paths);
      if (clash) {
        contract(
          `objects.${name}.fields.${taken}`,
          `"${taken}" is the host's on a publishable object`,
        );
      }
    }
    // Read and understood (stage 38, ADR 0702): who must read is a "must read" document of the
    // object's own, outside the content; who manages it is a restricted, grantable permission;
    // and nobody outside the org reads the object.
    if (p.acknowledge) {
      const { who, manage } = p.acknowledge;
      const field = object.fields[who];
      if (
        field?.type !== "document" ||
        JSON.stringify(field.schema) !== JSON.stringify(MUST_READ_SCHEMA)
      ) {
        contract(
          `${path}.acknowledge.who`,
          `acknowledge.who must name a document field of ${name} whose schema is MUST_READ_SCHEMA`,
        );
      } else if (p.content.includes(who)) {
        contract(
          `${path}.acknowledge.who`,
          "Who must read is not content: it changes at once, not with a publish. Leave it out of content",
        );
      }
      if (!(m.restricted ?? []).includes(manage) || !(m.grantable ?? []).includes(manage)) {
        contract(
          `${path}.acknowledge.manage`,
          `acknowledge.manage must be a restricted and grantable permission of this extension (restricted and grantable list "${manage}")`,
        );
      }
      if (object.public || object.signedIn) {
        contract(
          `${path}.acknowledge`,
          "An acknowledged object is for staff: it declares no public or signedIn",
        );
      }
      // ADR 0706: fields guarded as who must read is are the object's own, outside the content;
      // the owner told each week is a user field of its own.
      const managed = p.acknowledge.managed ?? [];
      managed.forEach((fieldName, i) => {
        const at = `${path}.acknowledge.managed.${i}`;
        const f = object.fields[fieldName];
        if (!f || f.type === "formula" || f.readOnly) {
          contract(at, `"${fieldName}" is not a field of ${name} a person writes`);
        } else if (p.content.includes(fieldName) || fieldName === who) {
          contract(
            at,
            fieldName === who
              ? "Who must read is guarded already: leave it out of managed"
              : "A managed field is not content: it changes at once, not with a publish",
          );
        } else if (managed.indexOf(fieldName) !== i) {
          contract(at, `"${fieldName}" is listed twice`);
        }
      });
      const owner = p.acknowledge.owner;
      if (owner !== undefined && object.fields[owner]?.type !== "user") {
        contract(
          `${path}.acknowledge.owner`,
          `acknowledge.owner must name a user field of ${name}: who is told who has not confirmed`,
        );
      }
      if (p.acknowledge.notices?.outstanding && owner === undefined) {
        contract(
          `${path}.acknowledge.notices.outstanding`,
          "The weekly notice goes to the record's owner: name its user field in acknowledge.owner",
        );
      }
    }
  }

  // What a customer reads of a record their own record points to (ADR 0439): fields of this
  // object, through a relation of another of this extension's objects that declares a customer.
  for (const [name, object] of Object.entries(m.objects)) {
    const v = object.customerVia;
    if (!v) continue;
    const path = `objects.${name}.customerVia`;
    if (object.customer) {
      contract(path, "An object that declares a customer cannot also declare customerVia");
    }
    if (new Set(v.read).size !== v.read.length) {
      contract(`${path}.read`, "customerVia.read lists a field twice");
    }
    for (const fieldName of v.read) {
      if (!object.fields[fieldName]) {
        contract(
          `${path}.read`,
          `customerVia.read lists "${fieldName}", which is not a field of ${name}`,
        );
      }
    }
    const local = v.from.startsWith(`${m.id}.`) ? v.from.slice(m.id.length + 1) : null;
    const from = local ? m.objects[local] : undefined;
    if (!from || local === name) {
      contract(
        `${path}.from`,
        `customerVia.from must name another of this extension's objects, as ${m.id}.<object>`,
      );
      continue;
    }
    if (!from.customer) {
      contract(`${path}.from`, "customerVia.from must name an object that declares a customer");
      continue;
    }
    const pointer = from.fields[v.field];
    if (pointer?.type !== "relation" || pointer.many || pointer.to !== `${m.id}.${name}`) {
      contract(
        `${path}.field`,
        `customerVia.field must name a relation of ${local} to one ${name}`,
      );
    } else if (!from.customer.read.includes(v.field)) {
      contract(
        `${path}.field`,
        `customerVia.field "${v.field}" must be one ${local}'s customer may read (customer.read)`,
      );
    }
  }

  // The extensions this one needs installed first (stage 42): never itself, each once.
  for (const [i, required] of (m.requires ?? []).entries()) {
    if (required === m.id) contract(`requires.${i}`, "An extension does not require itself");
    if ((m.requires ?? []).indexOf(required) !== i) {
      contract(`requires.${i}`, `"${required}" is listed twice`);
    }
  }

  // Restricted fields (ADR 0811): an author's words only a named grant reads.
  checkRestrictedFields(m, contract);
  checkFileFields(m, contract);

  // Fields a customer sets only when they make the record (ADR 0507): each one of its write list.
  for (const [name, object] of Object.entries(m.objects)) {
    for (const fieldName of object.customer?.createOnly ?? []) {
      if (!object.customer?.write.includes(fieldName)) {
        contract(
          `objects.${name}.customer.createOnly`,
          `"${fieldName}" must be one the customer writes (customer.write)`,
        );
      }
    }
  }

  // The family link (ADR 0540): who made a record is a relation to one person the host sets, never
  // one the customer writes.
  for (const [name, object] of Object.entries(m.objects)) {
    const madeBy = object.customer?.guardians?.madeBy;
    if (madeBy === undefined) continue;
    const path = `objects.${name}.customer.guardians.madeBy`;
    const field = object.fields[madeBy];
    if (field?.type !== "relation" || field.to !== "person" || field.many) {
      contract(path, `"${madeBy}" must be a relation of ${name} to one person`);
    } else if (!field.readOnly) {
      contract(path, `"${madeBy}" must be readOnly: the host sets it, nobody edits it`);
    } else if (madeBy === object.customer?.field) {
      contract(path, "madeBy cannot be the customer field");
    } else if (object.customer?.write.includes(madeBy)) {
      contract(path, `"${madeBy}" is set by the host: customer.write may not list it`);
    }
  }

  // A customer's write that needs access to what it points to (stage 42, ADR 0478): relations of
  // the object to one record of another of this extension's objects that declares `access`.
  for (const [name, object] of Object.entries(m.objects)) {
    for (const fieldName of object.customer?.requireAccess ?? []) {
      const path = `objects.${name}.customer.requireAccess`;
      const field = object.fields[fieldName];
      const local = field?.to?.startsWith(`${m.id}.`) ? field.to.slice(m.id.length + 1) : null;
      const target = local ? m.objects[local] : undefined;
      if (field?.type !== "relation" || field.many || !target) {
        contract(
          path,
          `"${fieldName}" must be a relation of ${name} to one of this extension's objects`,
        );
      } else if (!target.access) {
        contract(path, `"${fieldName}" points to ${local}, which declares no access`);
      } else if (!object.customer?.read.includes(fieldName)) {
        contract(path, `"${fieldName}" must be one the customer reads (customer.read)`);
      }
    }
  }

  // Who holds access to a record (ADR 0477): sources of this extension's own records. A kind the
  // host provides is checked by the host, which knows its kinds; the subscription kind's options
  // (stage 32a, ADR 0488) are checked here too, as they name this extension's own plan object.
  for (const [name, object] of Object.entries(m.objects)) {
    const a = object.access;
    if (!a) continue;
    a.sources.forEach((given, i) => {
      const path = `objects.${name}.access.sources.${i}`;
      if ("kind" in given && given.kind === "subscription") {
        const options = (given.options ?? {}) as Record<string, unknown>;
        for (const key of Object.keys(options)) {
          if (key !== "plans" && key !== "covers" && key !== "where") {
            contract(`${path}.options.${key}`, `a subscription source has no option "${key}"`);
          }
        }
        if (options.covers !== "all") {
          contract(`${path}.options.covers`, 'covers must be "all": every live record');
        }
        if (options.where !== undefined && (typeof options.where !== "string" || !options.where)) {
          contract(`${path}.options.where`, "where must name a yes-or-no field of the plan");
        }
        const plans = typeof options.plans === "string" ? options.plans : "";
        // Another extension's plan object (ADR 1280): the host checks it once that one is
        // installed, and it gives nothing until then.
        if (/^[a-z][a-z0-9-]*\.[a-z][a-zA-Z0-9]*$/.test(plans) && !plans.startsWith(`${m.id}.`)) {
          return;
        }
        const planLocal = plans.startsWith(`${m.id}.`) ? plans.slice(m.id.length + 1) : null;
        const plan = planLocal && planLocal !== name ? m.objects[planLocal] : undefined;
        if (!plan) {
          contract(
            `${path}.options.plans`,
            `plans must name another of this extension's objects, as ${m.id}.<object>`,
          );
        } else if (!plan.sellable?.recurring) {
          contract(
            `${path}.options.plans`,
            "plans must name a plan: its sellable declares recurring",
          );
        } else if (
          typeof options.where === "string" &&
          (plan.fields as Record<string, { type?: string }>)[options.where]?.type !== "boolean"
        ) {
          contract(`${path}.options.where`, `where must name a yes-or-no field of ${plans}`);
        }
        return;
      }
      if (!("via" in given)) return;
      const source = given;
      const local = source.via.startsWith(`${m.id}.`) ? source.via.slice(m.id.length + 1) : null;
      const via = local ? m.objects[local] : undefined;
      if (!via || local === name) {
        contract(
          `${path}.via`,
          `via must name another of this extension's objects, as ${m.id}.<object>`,
        );
        return;
      }
      if (!via.customer) {
        contract(`${path}.via`, "via must name an object that declares a customer");
        return;
      }
      const pointer = via.fields[source.field];
      if (pointer?.type !== "relation" || pointer.many || !pointer.to) {
        contract(`${path}.field`, `field must name a relation of ${local} to one record`);
        return;
      }
      if (source.through === undefined) {
        if (pointer.to !== `${m.id}.${name}`) {
          contract(`${path}.field`, `field must be a relation of ${local} to one ${name}`);
        }
      } else {
        const targetLocal = pointer.to.startsWith(`${m.id}.`)
          ? pointer.to.slice(m.id.length + 1)
          : null;
        const target = targetLocal ? m.objects[targetLocal] : undefined;
        const list = target?.fields[source.through];
        const lists =
          (list?.type === "relation" && list.many && list.to === `${m.id}.${name}`) ||
          list?.type === "document";
        if (!target || !lists) {
          contract(
            `${path}.through`,
            `through must name a many relation to ${name}, or a document whose refs name it, on the object field points to`,
          );
        }
      }
      if (via.states) {
        const stateField = via.fields[via.states.field];
        const known = new Set((stateField?.options ?? []).map((o) => o.value));
        // What a refund moves a grant of `via` to: never a state that gives access.
        const voids = new Set(
          Object.values(m.objects).flatMap((o) => {
            const g = o.sellable?.grants;
            return g && (g.object === local || g.object === source.via) ? [g.void] : [];
          }),
        );
        if (!source.states?.length) {
          contract(`${path}.states`, `${local} has states: name the ones that give access`);
        } else {
          for (const st of source.states) {
            if (!known.has(st)) contract(`${path}.states`, `"${st}" is not a state of ${local}`);
            if (voids.has(st)) {
              contract(
                `${path}.states`,
                `"${st}" is where a refund moves ${local}: it gives no access`,
              );
            }
          }
        }
      } else if (source.states !== undefined) {
        contract(`${path}.states`, `${local} has no states`);
      }
      if (source.until !== undefined) {
        const until = via.fields[source.until];
        if (until?.type !== "date" && until?.type !== "datetime") {
          contract(`${path}.until`, `until must name a date or datetime field of ${local}`);
        }
      }
    });
  }

  // A field of one's own object is read with the object's own declarations: readWith is for a
  // field added to another extension's object.
  for (const [name, object] of Object.entries(m.objects)) {
    for (const [fieldName, field] of Object.entries(object.fields)) {
      if (field.readWith) {
        contract(
          `objects.${name}.fields.${fieldName}.readWith`,
          "Only a field added to another extension's object takes readWith: name your own object's fields in its declarations",
        );
      }
    }
  }

  for (const [target, fields] of Object.entries(m.fields)) {
    const path = `fields.${target}`;
    if (!known.has(target)) {
      contract(path, `Unknown object "${target}". Use a core object or <extension>.<object>`);
      continue;
    }
    if (target.startsWith(`${m.id}.`)) {
      contract(path, "Declare fields of your own objects in objects.<name>.fields");
      continue;
    }
    for (const [fieldName, field] of Object.entries(fields)) {
      if (field.default !== undefined || field.defaultSetting !== undefined) {
        contract(`${path}.${fieldName}`, "Only fields of your own objects take a default");
      }
      if (field.type === "slug") {
        // A slug is unique in its object's own table (ADR 0442): an object's address is its own.
        contract(`${path}.${fieldName}`, "Only fields of your own objects can be a slug");
      }
      if (field.readWith && new Set(field.readWith).size !== field.readWith.length) {
        contract(`${path}.${fieldName}.readWith`, "readWith lists a declaration twice");
      }
    }
    const base = options.baseFields?.(target) ?? coreFormulaRefs(target);
    const env = { ...base, ...formulaFields(fields) };
    checkFields(path, target, fields, env);
  }

  for (const [name, tool] of Object.entries(m.tools)) {
    if (!TOOL_NAME_RE.test(name)) {
      contract(`tools.${name}`, `Tool name "${name}" must be camelCase letters and digits`);
    }
    if (tool.inputSchema.type !== "object") {
      contract(`tools.${name}.input`, "A tool's input must be a z.object(...)");
    }
    const open = (tool.audiences ?? []).filter((audience) => audience !== "staff");
    if (tool.audiences && new Set(tool.audiences).size !== tool.audiences.length) {
      contract(`tools.${name}.audiences`, "audiences lists one twice");
    }
    if (tool.humanOnly && open.length) {
      contract(
        `tools.${name}.humanOnly`,
        `A tool only a person on the staff may call cannot be open to ${open.join(" and ")} callers`,
      );
    }
    // Open to every staff account, pack roles too (ADR 0652): a person's own, the host's rule
    // deciding who may do what, so it names no permission a role or a grant would hold.
    if (
      tool.anyStaff &&
      (!tool.humanOnly || open.length || tool.permission || tool.corePermission)
    ) {
      contract(
        `tools.${name}.anyStaff`,
        "A tool every staff account may call is a person's own (humanOnly), for staff only, and names no permission or corePermission",
      );
    }
    // A core permission instead of records:read or records:write (ADR 0652): staff only, and not
    // beside a pack permission (a pack role never holds a core one).
    if (tool.corePermission !== undefined) {
      const ns = EXTENSION_PERMISSION_RE.exec(tool.corePermission)?.[1];
      if (!ns || ns === m.id || open.length || tool.permission) {
        contract(
          `tools.${name}.corePermission`,
          "corePermission names a core permission (<area>:<word>, not this extension's own), for a staff-only tool with no permission",
        );
      }
    }
    if (tool.live && tool.risk !== "read") {
      contract(`tools.${name}.live`, "A live tool is a read (risk read): it names what it read");
    }
    if (tool.personApproves && (open.length || tool.risk === "read")) {
      contract(
        `tools.${name}.personApproves`,
        "A tool a person approves is a staff tool that changes something: not open to customers or the public, and not a read",
      );
    }
    if (open.length && tool.risk !== "read" && tool.risk !== "write") {
      contract(
        `tools.${name}.risk`,
        `A tool open to ${open.join(" and ")} callers must have risk read or write, not ${tool.risk}`,
      );
    }
    if (tool.customerFields) {
      if (!tool.audiences?.includes("customer")) {
        contract(
          `tools.${name}.customerFields`,
          "customerFields is only for a tool open to customer",
        );
      }
      for (const [objectName, fieldNames] of Object.entries(tool.customerFields)) {
        const local = objectName.startsWith(`${m.id}.`) ? objectName.slice(m.id.length + 1) : null;
        const own = local ? m.objects[local] : undefined;
        if (!own) {
          contract(
            `tools.${name}.customerFields.${objectName}`,
            `customerFields names "${objectName}", which is not an object of this extension`,
          );
          continue;
        }
        if (!own.customer) {
          contract(
            `tools.${name}.customerFields.${objectName}`,
            `${objectName} declares no customer, so a customer has no record of it to change`,
          );
          continue;
        }
        for (const fieldName of fieldNames) {
          if (fieldName === "id" || fieldName === own.customer.field) {
            contract(
              `tools.${name}.customerFields.${objectName}`,
              `A tool may never set "${fieldName}": whose record it is, and its id, are the host's`,
            );
          } else if (!own.fields[fieldName]) {
            contract(
              `tools.${name}.customerFields.${objectName}`,
              `"${fieldName}" is not a field of ${objectName}`,
            );
          }
        }
      }
    }
    if (tool.permission !== undefined) {
      const permissions = toolPermissions(tool);
      for (const permission of permissions) {
        const match = EXTENSION_PERMISSION_RE.exec(permission);
        if (!match || match[1] !== m.id) {
          contract(
            `tools.${name}.permission`,
            `A tool's permission is named ${m.id}:<word> (camelCase), not "${permission}"`,
          );
        }
      }
      if (new Set(permissions).size !== permissions.length) {
        contract(`tools.${name}.permission`, "A tool names each permission once");
      }
      // A device's tool names the permission its device role holds (ADR 0781).
      const deviceOnly = tool.audiences?.length === 1 && tool.audiences[0] === "device";
      if (tool.audiences && !tool.audiences.includes("staff") && !deviceOnly) {
        contract(
          `tools.${name}.permission`,
          "A permission is for staff callers; this tool is not open to staff",
        );
      }
    }
    // Input fields the audit log never keeps (ADR 0626): each a field of the tool's input, at any
    // depth (the audit's redaction is deep).
    const inputKeys = schemaKeys(tool.inputSchema);
    for (const field of tool.redact ?? []) {
      if (!inputKeys.has(field)) {
        contract(`tools.${name}.redact`, `"${field}" is not a field of the tool's input`);
      }
    }
    // A tool that takes a restricted field's value by its name, at any depth of its input, keeps it
    // out of the audit (ADR 0811): it lists it in `redact`.
    for (const field of inputKeys) {
      const restrictedField = Object.values(m.objects).some((object) =>
        Object.entries(object.fields).some(([n, f]) => n === field && isRestrictedField(f)),
      );
      if (restrictedField && !(tool.redact ?? []).includes(field)) {
        contract(
          `tools.${name}.redact`,
          `"${field}" is a restricted field's name: list it in redact, so no audit row keeps it`,
        );
      }
    }
    // A read audited on every call (ADR 0756): every write is audited already.
    if (tool.auditReads && tool.risk !== "read") {
      contract(
        `tools.${name}.auditReads`,
        "auditReads is for a read tool: every call of a tool that writes is audited already",
      );
    }
    // A read the host waits on (ADR 1332): a read, its `until` a key of its answer, and an input
    // that takes the caller's `waitSeconds`.
    if (tool.waits) {
      const out = (tool.outputSchema.properties ?? {}) as Record<string, unknown>;
      const inp = (tool.inputSchema.properties ?? {}) as Record<string, unknown>;
      if (tool.risk !== "read") {
        contract(`tools.${name}.waits`, "waits is for a read tool: the host runs it again");
      }
      if (!Object.hasOwn(out, tool.waits.until)) {
        contract(
          `tools.${name}.waits.until`,
          `"${tool.waits.until}" is not a key of the tool's answer`,
        );
      }
      if (!Object.hasOwn(inp, "waitSeconds")) {
        contract(
          `tools.${name}.waits`,
          "A tool the host waits on takes the input key waitSeconds (an optional number), so a caller may shorten the wait",
        );
      }
      if (tool.waits.everySeconds > tool.waits.maxSeconds) {
        contract(`tools.${name}.waits.everySeconds`, "everySeconds is longer than maxSeconds");
      }
    }
    // Answer keys the host never keeps (ADR 0628): each a key of the tool's answer.
    for (const field of tool.redactResult ?? []) {
      const properties = (tool.outputSchema.properties ?? {}) as Record<string, unknown>;
      if (!Object.hasOwn(properties, field)) {
        contract(`tools.${name}.redactResult`, `"${field}" is not a key of the tool's answer`);
      } else if (["id", "count", "records"].includes(field)) {
        // What the audit log keeps of every write (its record id, a count, the records changed).
        contract(
          `tools.${name}.redactResult`,
          `"${field}" is what the audit log keeps of every call: it cannot be redacted`,
        );
      }
    }
    if (tool.recordAction) {
      const action = tool.recordAction;
      if (!known.has(action.object)) {
        contract(`tools.${name}.recordAction.object`, `Unknown object "${action.object}"`);
      }
      const properties = (tool.inputSchema.properties ?? {}) as Record<string, { type?: unknown }>;
      if (properties[action.idInput]?.type !== "string") {
        contract(
          `tools.${name}.recordAction.idInput`,
          `idInput "${action.idInput}" must be a string field of the tool's input`,
        );
      }
      if (action.ask && !properties[action.ask.input]) {
        contract(
          `tools.${name}.recordAction.ask`,
          `"${action.ask.input}" is not a field of the tool's input`,
        );
      }
    }
  }

  // Grantable permissions (ADR 0449): permissions this extension's tools declare, for staff.
  // A permission one of its roles holds is not grantable (ADR 0600): a role's limits (today's
  // records only) bind what the role gives, and a grant of the same name would lift them.
  const roleHeld = new Set(Object.values(m.roles).flatMap((role) => role.permissions));
  (m.grantable ?? []).forEach((permission, i) => {
    const tool = Object.values(m.tools).find((t) => toolPermissions(t).includes(permission));
    if (!tool) {
      contract(
        `grantable.${i}`,
        `"${permission}" is not the permission of any of this extension's tools (tools.<name>.permission)`,
      );
    }
    if (roleHeld.has(permission)) {
      contract(
        `grantable.${i}`,
        `"${permission}" is held by a role of this extension, so it cannot be granted one by one: name a permission of its own on the tools a grant opens`,
      );
    }
  });
  // A tool a role reaches and a grant opens too is the grant's without the role's limits (ADR
  // 0600): only where the tool says so, so a grantable permission added to a role's own tool is
  // refused rather than silently lifting the role's today off it.
  for (const [name, tool] of Object.entries(m.tools)) {
    const permissions = toolPermissions(tool);
    const both =
      permissions.some((p) => roleHeld.has(p)) &&
      permissions.some((p) => (m.grantable ?? []).includes(p));
    if (both && !tool.grantLiftsRoleLimits) {
      contract(
        `tools.${name}.permission`,
        "This tool names a permission a role holds and a grantable one, so a grant would open it without the role's limits: set grantLiftsRoleLimits if that is meant, or give the grant a tool of its own",
      );
    }
    if (tool.grantLiftsRoleLimits && !both) {
      contract(
        `tools.${name}.grantLiftsRoleLimits`,
        "grantLiftsRoleLimits is for a tool naming both a permission a role holds and a grantable one",
      );
    }
  }
  for (const permission of Object.keys(m.grantableLabels ?? {})) {
    if (!(m.grantable ?? []).includes(permission)) {
      contract(`grantableLabels.${permission}`, `"${permission}" is not in grantable`);
    }
  }
  // Restricted permissions (ADR 0625): held by admins and by grant only. Each is a permission of
  // this extension's tools that no role holds; a tool naming one names only restricted ones (or a
  // member would hold it through the other); and such a tool is staff-only (no audiences opening
  // it, which its staff-only callers would not survive anyway).
  const restricted = new Set(m.restricted ?? []);
  (m.restricted ?? []).forEach((permission, i) => {
    if (!Object.values(m.tools).some((t) => toolPermissions(t).includes(permission))) {
      contract(
        `restricted.${i}`,
        `"${permission}" is not the permission of any of this extension's tools (tools.<name>.permission)`,
      );
    }
    if (roleHeld.has(permission)) {
      contract(
        `restricted.${i}`,
        `"${permission}" is held by a role of this extension: a restricted permission is held by admins and by grant only`,
      );
    }
  });
  if (restricted.size !== (m.restricted ?? []).length) {
    contract("restricted", "A restricted permission is named once");
  }
  for (const [name, tool] of Object.entries(m.tools)) {
    const permissions = toolPermissions(tool);
    const some = permissions.filter((p) => restricted.has(p));
    if (some.length && some.length !== permissions.length) {
      contract(
        `tools.${name}.permission`,
        "A tool naming a restricted permission names only restricted ones: any other would open it to everyone holding the tool's own permission",
      );
    }
    if (some.length && (tool.audiences ?? []).some((a) => a !== "staff")) {
      contract(`tools.${name}.audiences`, "A tool with a restricted permission is for staff only");
    }
  }
  // The roster's rules (ADR 0626): who rosters is a restricted permission of this extension, and
  // the numbers the host reads are its number settings.
  if (m.staffing) {
    if (!restricted.has(m.staffing.rosters)) {
      contract(
        "staffing.rosters",
        `"${m.staffing.rosters}" must be one of this extension's restricted permissions: who rosters is held by admins and by grant only`,
      );
    }
    if (m.staffing.pays !== undefined) {
      if (!restricted.has(m.staffing.pays) || !(m.grantable ?? []).includes(m.staffing.pays)) {
        contract(
          "staffing.pays",
          `"${m.staffing.pays}" must be one of this extension's restricted, grantable permissions: pay is held by admins and by grant only`,
        );
      } else if (m.staffing.pays === m.staffing.rosters) {
        contract("staffing.pays", "Pay and rostering are two permissions");
      }
    }
    // The pay period (ADR 0627): a select of weekly, fortnightly and monthly; the date one period
    // starts (text, YYYY-MM-DD); the day of the month (a number). The roster's numbers are numbers.
    const PERIODS = new Set(["weekly", "fortnightly", "monthly"]);
    const types: Record<string, "boolean" | "number" | "select" | "text"> = {
      recordsTime: "boolean",
      offerCutoffMinutes: "number",
      uncoveredDays: "number",
      payPeriod: "select",
      payPeriodStart: "text",
      payPeriodDay: "number",
      recordedFrom: "text",
    };
    const pay = ["payPeriod", "payPeriodStart", "payPeriodDay"];
    const settings = m.staffing.settings ?? {};
    if (pay.some((k) => (settings as Record<string, unknown>)[k] !== undefined)) {
      if (m.staffing.pays === undefined) {
        contract("staffing.settings", "The pay period's settings need staffing.pays");
      }
      for (const k of pay) {
        if ((settings as Record<string, unknown>)[k] === undefined) {
          contract(`staffing.settings.${k}`, "Declare the pay period's three settings together");
        }
      }
    }
    // Where pay counts recorded hours from (ADR 0852) is the pay holder's.
    if (settings.recordedFrom !== undefined && m.staffing.pays === undefined) {
      contract("staffing.settings.recordedFrom", "Paying from recorded hours needs staffing.pays");
    }
    for (const [key, setting] of Object.entries(settings)) {
      if (setting === undefined) continue;
      const declared = Object.hasOwn(m.settings, setting) ? m.settings[setting] : undefined;
      const type = types[key] ?? "number";
      if (declared?.type !== type) {
        contract(
          `staffing.settings.${key}`,
          `"${setting}" must be a ${type} setting of this extension`,
        );
      } else if (declared.personApproves !== true) {
        // The roster's numbers decide when offers close and who is warned, and the pay period what
        // is totalled: a person's to change.
        contract(
          `staffing.settings.${key}`,
          `"${setting}" must be a setting a person approves (personApproves): the roster's numbers are never an AI's to change`,
        );
      } else if (type === "select" && (declared.options ?? []).some((o) => !PERIODS.has(o.value))) {
        contract(
          `staffing.settings.${key}`,
          `"${setting}" offers only weekly, fortnightly and monthly`,
        );
      }
    }
  }

  // Roles (ADR 0436): each holds permissions this extension's tools declare and reads objects
  // of its own, and nothing else, so a role can never reach past the extension that declares it.
  const declaredPermissions = new Set(
    Object.values(m.tools).flatMap((tool) => toolPermissions(tool)),
  );
  for (const [name, role] of Object.entries(m.roles)) {
    const path = `roles.${name}`;
    if (!FIELD_NAME_RE.test(name)) contract(path, `Role name "${name}" must be camelCase`);
    if (!role.permissions.length && !role.read.length) {
      contract(path, "A role holds at least one permission or reads at least one object");
    }
    for (const permission of role.permissions) {
      if (!declaredPermissions.has(permission)) {
        contract(
          `${path}.permissions`,
          `"${permission}" is not the permission of any of this extension's tools (tools.<name>.permission)`,
        );
      }
    }
    for (const object of role.read) {
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      if (!local || !m.objects[local]) {
        contract(
          `${path}.read`,
          `"${object}" is not an object of this extension: a role reads ${m.id}.<object> only`,
        );
      }
    }
    // A role limited to today (ADR 0553): each object its own, each path a datetime on it (or
    // one relation away, through another of its objects).
    for (const [object, limit] of Object.entries(role.today ?? {})) {
      const tp = `${path}.today.${object}`;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const target = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!target) {
        contract(tp, `"${object}" is not an object of this extension`);
        continue;
      }
      const spec = typeof limit === "string" ? { at: limit } : limit;
      const prefix = (p: string) => (p.includes(".") ? p.split(".")[0] : null);
      const paths: [string | undefined, string][] = [
        [spec.at, "datetime"],
        [spec.until, "datetime"],
        [spec.zone, "timezone"],
      ];
      for (const [p, type] of paths) {
        if (p === undefined) continue;
        const field = p.split(".").length <= 2 ? resolveFieldPath(m, target, p) : undefined;
        if (field?.type !== type || field.many) {
          contract(tp, `"${p}" must be a ${type} field of ${object}, or one relation away`);
        }
        if (prefix(p) !== prefix(spec.at)) {
          contract(tp, `"${p}" must be read through the same relation as "${spec.at}"`);
        }
      }
    }
    // A role limited to the People its holder looks after (ADR 0889): each object its own, each
    // path its relation to person, and a team of this extension's to say who looks after whom.
    const looksAfter = Object.entries(role.looksAfter ?? {});
    if (looksAfter.length && !Object.values(m.objects).some((o) => o.team)) {
      contract(
        `${path}.looksAfter`,
        "No object of this extension declares a team: nothing says whom its holder looks after",
      );
    }
    for (const [object, relation] of looksAfter) {
      const lp = `${path}.looksAfter.${object}`;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const target = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!target) {
        contract(lp, `"${object}" is not an object of this extension`);
        continue;
      }
      const field = Object.hasOwn(target.fields, relation) ? target.fields[relation] : undefined;
      if (field?.type !== "relation" || field.to !== "person" || field.many) {
        contract(lp, `"${relation}" must be a relation field (one record) of ${object} to person`);
      }
      if (role.today && Object.hasOwn(role.today, object)) {
        contract(lp, `${object} is limited to today already: one limit an object`);
      }
    }
    // A role reaching records only through a live record naming its holder (ADR 0755).
    checkRoleMine(m, name, role, contract);
    // Objects the role makes or changes itself (ADR 1001): each its own; `where` names select
    // fields and their values; `through` a relation of an object the role's looksAfter limits.
    for (const [object, write] of Object.entries(role.writes ?? {})) {
      const wp = `${path}.writes.${object}`;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const target = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!target) {
        contract(wp, `"${object}" is not an object of this extension`);
        continue;
      }
      if (!write.create && !write.change?.any && !write.change?.made && !write.change?.through) {
        contract(
          wp,
          "It neither creates nor changes anything: name create, change.any, change.made or change.through",
        );
      }
      for (const [field, values] of Object.entries(write.where ?? {})) {
        const def = Object.hasOwn(target.fields, field) ? target.fields[field] : undefined;
        const options = def?.type === "select" ? (def.options ?? []).map((o) => o.value) : null;
        if (!options) {
          contract(`${wp}.where.${field}`, `"${field}" must be a select field of ${object}`);
          continue;
        }
        for (const value of values) {
          if (!options.includes(value)) {
            contract(`${wp}.where.${field}`, `"${value}" is not one of ${field}'s values`);
          }
        }
      }
      const through = write.change?.through;
      if (through) {
        const tl = through.object.startsWith(`${m.id}.`)
          ? through.object.slice(m.id.length + 1)
          : null;
        const by = tl && Object.hasOwn(m.objects, tl) ? m.objects[tl] : undefined;
        const field =
          by && Object.hasOwn(by.fields, through.field) ? by.fields[through.field] : undefined;
        if (!by || field?.type !== "relation" || field.to !== object || field.many) {
          contract(
            `${wp}.change.through`,
            `"${through.object}.${through.field}" must be a relation (one record) to ${object}`,
          );
        }
        if (!Object.hasOwn(role.looksAfter ?? {}, through.object)) {
          contract(
            `${wp}.change.through`,
            `${through.object} must be in the role's looksAfter: it says which People its holder looks after`,
          );
        }
      }
    }
  }

  for (const issue of deviceRoleIssues(m)) contract(issue.path, issue.message);
  for (const issue of screenViewIssues(m)) contract(issue.path, issue.message);

  for (const issue of screenIssues(m)) contract(issue.path, issue.message);
  for (const issue of portalIssues(m)) contract(issue.path, issue.message);
  for (const issue of todayItemIssues(m)) contract(issue.path, issue.message);

  checkLayouts(m, contract);
  for (const [name, view] of Object.entries(m.views)) {
    if (!FIELD_NAME_RE.test(name)) contract(`views.${name}`, "View names must be camelCase");
    if (!known.has(view.object))
      contract(`views.${name}.object`, `Unknown object "${view.object}"`);
    if (view.type === "board" && !view.groupBy) {
      contract(`views.${name}.groupBy`, "board views need groupBy");
    }
    if (view.type === "calendar" && !view.dateField) {
      contract(`views.${name}.dateField`, "calendar views need dateField");
    }
  }

  const homes = Object.entries(m.dashboards).filter(([, d]) => d.home);
  for (const [name] of Object.entries(m.dashboards)) {
    if (!FIELD_NAME_RE.test(name))
      contract(`dashboards.${name}`, "Dashboard names must be camelCase");
  }
  if (homes.length > 1) contract("dashboards", "At most one dashboard can be the default Home");

  for (const [kind, entries] of [
    ["recordTabs", m.recordTabs],
    ["recordPanels", m.recordPanels],
  ] as const) {
    for (const [name, entry] of Object.entries(entries)) {
      const path = `${kind}.${name}`;
      if (!FIELD_NAME_RE.test(name)) contract(path, `${kind} names must be camelCase`);
      if (!known.has(entry.on)) contract(`${path}.on`, `Unknown object "${entry.on}"`);
      if (kind === "recordTabs" && entry.tab === undefined) {
        contract(`${path}.tab`, missingTabMessage(entry.on));
      }
      if (!known.has(entry.view.object)) {
        contract(`${path}.view.object`, `Unknown object "${entry.view.object}"`);
        continue;
      }
      // The extension's own objects can be checked here; the host checks the rest.
      const own = entry.view.object.startsWith(`${m.id}.`)
        ? m.objects[entry.view.object.slice(m.id.length + 1)]
        : undefined;
      if (own) {
        const relation = own.fields[entry.view.relation];
        if (!relation) {
          contract(
            `${path}.view.relation`,
            `${entry.view.object} has no field "${entry.view.relation}"`,
          );
        } else if (relation.type !== "relation" || relation.to !== entry.on) {
          contract(
            `${path}.view.relation`,
            `${entry.view.object}.${entry.view.relation} must be a relation to ${entry.on}`,
          );
        } else if (entry.link && (relation.many || relation.readOnly)) {
          contract(
            `${path}.link`,
            `link sets ${entry.view.object}.${entry.view.relation}: it must be a single relation a person may set`,
          );
        }
        for (const key of ["groupBy", "sumField", "dateField", "imageField"] as const) {
          const field = entry.view[key];
          if (field && !own.fields[field]) {
            contract(`${path}.view.${key}`, `${entry.view.object} has no field "${field}"`);
          }
        }
      }
      if (entry.link && entry.view.type !== "table") {
        contract(`${path}.link`, "link is offered on a table view only");
      }
      if (entry.link && !own) {
        contract(`${path}.link`, "link sets a relation of one of this extension's own objects");
      }
      if (entry.view.type === "board" && !entry.view.groupBy) {
        contract(`${path}.view.groupBy`, "board views need groupBy");
      }
      if (entry.view.type === "calendar" && !entry.view.dateField) {
        contract(`${path}.view.dateField`, "calendar views need dateField");
      }
    }
  }

  // Places (ADR 1000). An object that is reached by links only names no place, and the place of
  // an extension's settings needs settings to be about.
  for (const [name, object] of Object.entries(m.objects)) {
    if (object.place && object.navigation === "none") {
      contract(
        `objects.${name}.place`,
        'An object with `navigation: "none"` is in no menu: leave out `navigation` to suggest a place',
      );
    }
  }
  if (m.settingsPlace !== undefined && !Object.keys(m.settings).length) {
    contract(
      "settingsPlace",
      "settingsPlace names the place of this extension's settings: it declares none",
    );
  }

  for (const [name, setting] of Object.entries(m.settings)) {
    const path = `settings.${name}`;
    if (!FIELD_NAME_RE.test(name)) contract(path, "Setting names must be camelCase");
    if (setting.type === "select") {
      if (!setting.options?.length) contract(`${path}.options`, "select settings need options");
      if (
        setting.default !== undefined &&
        !setting.options?.some((o) => o.value === setting.default)
      ) {
        contract(`${path}.default`, "The default must be one of the options");
      }
    } else if (setting.options) {
      contract(`${path}.options`, "Only select settings take options");
    }
    const expected = { text: "string", select: "string", number: "number", boolean: "boolean" };
    if (setting.default !== undefined && typeof setting.default !== expected[setting.type]) {
      contract(`${path}.default`, `The default must be a ${expected[setting.type]}`);
    }
  }

  for (const [name, automation] of Object.entries(m.automations)) {
    checkAutomation(
      { manifest: m, known, objectFields: options.objectFields, contract },
      name,
      automation,
    );
  }

  const perms = m.permissions;
  // What an automation running only with another extension reads and writes of it (ADR 0812) is
  // checked when that extension is installed.
  const later = [...new Set(Object.values(m.automations).flatMap((a) => a.onlyWith ?? []))];
  for (const [key, list] of [
    ["read", perms.read],
    ["write", perms.write],
  ] as const) {
    list.forEach((object, i) => {
      if (!known.has(object) && !laterObject(later, known, object)) {
        contract(`permissions.${key}.${i}`, `Unknown object "${object}"`);
      }
    });
  }
  perms.operations.forEach((operation, i) => {
    if (!OPERATION_RE.test(operation)) {
      contract(`permissions.operations.${i}`, `"${operation}" is not an operation name`);
    } else if (FORBIDDEN_OPERATION_PREFIXES.some((prefix) => operation.startsWith(prefix))) {
      contract(`permissions.operations.${i}`, `Extensions cannot be granted ${operation}`);
    }
  });
  for (const issue of routineMailIssues(m)) contract(issue.path, issue.message);
  for (const issue of journeySignalIssues(m)) contract(issue.path, issue.message);
  for (const issue of measureIssues(m)) contract(issue.path, issue.message);
  for (const issue of messageBlankIssues(m)) contract(issue.path, issue.message);
  if (perms.modules.includes("routine-mail") && !Object.keys(m.routineMail ?? {}).length) {
    contract("permissions.modules", 'The "routine-mail" module sends routine mail it declares');
  }

  const usesOps = perms.read.length > 0 || perms.write.length > 0 || perms.operations.length > 0;
  if (usesOps && !perms.modules.includes("ops")) {
    contract("permissions.modules", 'Object or operation permissions need the "ops" module');
  }

  // A word that depends on the kind of business is a term of the product's glossary (stage 78
  // step 10, ADR 1400): a label may refer to one, and only to one the platform names.
  for (const { path, names } of unknownTermsIn(m)) {
    for (const name of names) {
      contract(
        path,
        `"{term:${name}}" names no term of the glossary (the terms are ${TERM_KEYS.join(", ")}, each also in its plural)`,
      );
    }
  }

  return { manifest: m, issues };
}

export function declaredModules(manifest: ExtensionManifest): HostModuleName[] {
  return manifest.permissions.modules;
}
