// An object in a manifest: who reads it, its stages, places and tabs, and its schema. Part of the extension manifest (`../manifest.ts`).

import { z } from "zod";
import {
  ACKNOWLEDGE_NOTICE_BODY_MAX,
  ACKNOWLEDGE_NOTICE_TITLE_MAX,
  ACKNOWLEDGE_REMINDER_MAX_DAYS,
} from "../acknowledge.ts";
import { agesManifestSchema, agesOfManifestSchema } from "../ages.ts";
import { agreementsManifestSchema, healthNotesManifestSchema } from "../agreements.ts";
import { allowanceManifestSchema } from "../allowance.ts";
import { billableManifestSchema } from "../billable.ts";
import { bringManifestSchema, bringOfManifestSchema, gearManifestSchema } from "../bring.ts";
import { worksAtManifestSchema } from "../by-location.ts";
import { calendarEntryManifestSchema } from "../calendar-entry.ts";
import { cancelRuleManifestSchema } from "../cancel-rule.ts";
import { capacityManifestSchema, claimsManifestSchema } from "../capacity.ts";
import { certificateManifestSchema } from "../certificate.ts";
import { checklistsManifestSchema } from "../checklists.ts";
import { circleManifestSchema } from "../circle.ts";
import { STAGE_TYPES } from "../contract.ts";
import { discountManifestSchema } from "../discount.ts";
import { freeFirstManifestSchema } from "../free-first.ts";
import { givesManifestSchema } from "../gives.ts";
import { guestsManifestSchema } from "../guests.ts";
import { intakeManifestSchema } from "../intake.ts";
import { keepsHoursManifestSchema } from "../keeps-hours.ts";
import { lendsManifestSchema } from "../lends.ts";
import { limitsManifestSchema } from "../limits.ts";
import { agreeManifestSchema, locatedManifestSchema } from "../located.ts";
import { neededManifestSchema, needsManifestSchema } from "../needs.ts";
import { occupiesManifestSchema } from "../occupies.ts";
import { partiesManifestSchema } from "../parties.ts";
import { personRulesManifestSchema } from "../person-rules.ts";
import { quotedManifestSchema } from "../quoted.ts";
import { recurringManifestSchema } from "../recurring.ts";
import { repeatsManifestSchema } from "../repeats.ts";
import { sellableManifestSchema } from "../sellable.ts";
import { staffedManifestSchema } from "../staffed.ts";
import { statesManifestSchema } from "../states.ts";
import { stockManifestSchema, stockMovesManifestSchema } from "../stock.ts";
import { countedManifestSchema, tallyManifestSchema } from "../tally.ts";
import { teamManifestSchema } from "../team.ts";
import { uniqueManifestSchema } from "../unique.ts";
import { joinedManifestSchema, whoCanManifestSchema } from "../who-can.ts";
import { workedOnManifestSchema } from "../worked-on.ts";
import { fieldManifestSchema } from "./fields.ts";

// One condition of `when` (ADRs 0438 and 0689): a state of the record, or of the one `via` points
// to; or `via` alone, that the record it points to is public; or a tick box of the record with
// `is` (false: not ticked, empty included). Which shapes hold is checked below.
const readConditionSchema = z
  .object({
    via: z.string().max(40).optional(),
    field: z.string().max(40).optional(),
    in: z.array(z.string().max(100)).min(1).max(20).optional(),
    is: z.boolean().optional(),
    setting: z.string().max(64).optional(),
    visitorsOnly: z.literal(true).optional(),
  })
  .strict();

// One condition, or up to three that must all hold (ADR 0689).
const whenSchema = z.union([readConditionSchema, z.array(readConditionSchema).min(1).max(3)]);

const readDeclarationSchema = z
  .object({
    read: z.array(z.string().max(40)).min(1).max(100),
    when: whenSchema.optional(),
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
export const PLACE_KEY_MESSAGE =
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
export const TAB_KEY_MESSAGE =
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

export const objectManifestSchema = z.object({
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
  ages: agesManifestSchema.optional(),
  agesOf: agesOfManifestSchema.optional(),
  gear: gearManifestSchema.optional(),
  bring: bringManifestSchema.optional(),
  bringOf: bringOfManifestSchema.optional(),
  guests: guestsManifestSchema.optional(),
  whoCan: whoCanManifestSchema.optional(),
  joined: joinedManifestSchema.optional(),
  certificate: certificateManifestSchema.optional(),
  freeFirst: freeFirstManifestSchema.optional(),
  counted: countedManifestSchema.optional(),
  tally: tallyManifestSchema.optional(),
  needs: needsManifestSchema.optional(),
  needed: neededManifestSchema.optional(),
  healthNotes: healthNotesManifestSchema.optional(),
  personRules: personRulesManifestSchema.optional(),
  houseRules: z.literal(true).optional(),
  states: statesManifestSchema.optional(),
  claims: claimsManifestSchema.optional(),
  unique: uniqueManifestSchema.optional(),
  limits: limitsManifestSchema.optional(),
  cancelRule: cancelRuleManifestSchema.optional(),
  repeats: repeatsManifestSchema.optional(),
  recurring: recurringManifestSchema.optional(),
  staffed: staffedManifestSchema.optional(),
  workedOn: workedOnManifestSchema.optional(),
  billable: billableManifestSchema.optional(),
  quoted: quotedManifestSchema.optional(),
  team: teamManifestSchema.optional(),
  occupies: occupiesManifestSchema.optional(),
  /** A record that lends something brought back (stage 185, ADR 2453). */
  lends: lendsManifestSchema.optional(),
  keepsHours: keepsHoursManifestSchema.optional(),
  located: locatedManifestSchema.optional(),
  worksAt: worksAtManifestSchema.optional(),
  agree: agreeManifestSchema.optional(),
  calendarEntry: calendarEntryManifestSchema.optional(),
  circle: circleManifestSchema.optional(),
  gives: givesManifestSchema.optional(),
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
      delete: z.union([z.boolean(), z.literal("private")]).optional(),
      guardians: z
        .object({
          write: z.boolean().optional(),
          madeBy: z.string().max(40).optional(),
          // Which of a dependant's records their guardian reads (ADR 2072).
          when: whenSchema.optional(),
        })
        .strict()
        .optional(),
      private: z
        .union([
          z.literal(true),
          z.literal("alone"),
          z
            .object({
              field: z.string().max(40),
              in: z.array(z.string().min(1).max(100)).min(1).max(20),
            })
            .strict(),
        ])
        .optional(),
      teamWrites: z.boolean().optional(),
      adults: z.boolean().optional(),
      // What the staff who look after them may do with a private record (ADR 2360).
      carers: z
        .object({
          named: z.array(z.string().max(40)).min(1).max(4).optional(),
          write: z.array(z.string().max(40)).min(1).max(20).optional(),
        })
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
  // How its record page is laid out (ADR 1880).
  recordPage: z
    .object({
      tabs: z
        .array(
          z
            .object({
              key: z.string().regex(TAB_KEY_RE, TAB_KEY_MESSAGE),
              label: z.string().trim().min(1).max(60).optional(),
              holds: z
                .object({
                  fields: z.string().trim().min(1).max(60).optional(),
                  timeline: z.string().trim().min(1).max(60).optional(),
                  history: z.string().trim().min(1).max(60).optional(),
                })
                .strict()
                .optional(),
            })
            .strict(),
        )
        .min(1)
        .max(20),
      badge: z.string().max(40).optional(),
      list: z.string().max(60).optional(),
    })
    .strict()
    .optional(),
  // What a line or two about one of its records says besides its title (`record.brief`, ADR 1870).
  brief: z
    .object({
      number: z.string().max(40).optional(),
      next: z
        .object({
          object: z.string().max(81),
          by: z.string().max(40),
          starts: z.string().max(40),
          ends: z.string().max(40).optional(),
          zone: z.string().max(40).optional(),
          states: z.array(z.string().max(60)).min(1).max(20).optional(),
          who: z
            .object({
              object: z.string().max(81),
              by: z.string().max(40),
              user: z.string().max(40),
              lead: z.string().max(40).optional(),
              states: z.array(z.string().max(60)).min(1).max(20).optional(),
            })
            .strict()
            .optional(),
        })
        .strict()
        .optional(),
      about: z.array(z.string().max(40)).min(1).max(4).optional(),
    })
    .strict()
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
