// Ages (stage 144, ADR 2041): who something is for by their age. An object declares `ages` (a class
// type, a one to one, a plan, a pass type) and gets a youngest and an oldest age; a record someone
// is on declares `agesOf` (a booking, an appointment, a pass) and is checked by the host, for every
// caller, against the date of birth of the person it is for. Nothing is limited until a business
// fills an age in. Its declarations, manifest schemas and contract checks live here; the host's
// side is packages/core/src/ages/.
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { moveOrigins } from "./states.ts";

/** Ages are whole years, or whole months for little ones. */
export const AGE_UNITS = ["years", "months"] as const;

/** The oldest age in years, and in months (three years: after that, years). */
export const AGE_MAX_YEARS = 120;
export const AGE_MAX_MONTHS = 36;

/**
 * The ages a record is for (ADR 2041): three of the object's own fields. `ageFields` gives them.
 *
 * - `from`: the youngest, a whole number; empty: no youngest.
 * - `to`: the oldest, included (6 to 12 takes someone who is 12); empty: no oldest.
 * - `in`: a select of `years` and `months`, what both numbers are in. Empty: years.
 */
export interface AgesSpec {
  from: string;
  to: string;
  in: string;
  /** An adult with a child (stage 167, ADR 2270): `ADULT_WITH` goes with `adultFields`. */
  adult?: AdultWithSpec;
  /** The business's own words someone ticks as they book it ("Toilet trained"); empty: none. */
  tick?: string;
}

/**
 * When a child needs an adult with them (ADR 2270), as fields of what is booked. Each left empty is
 * the business's own (Settings, Ages and families).
 *
 * - `under`: the age in whole years under which an adult must be with them; 0: nobody.
 * - `most`: how many children one adult can bring.
 * - `place`: a select of `stays` (they take no place) and `place` (they need one of their own).
 */
export interface AdultWithSpec {
  under: string;
  most: string;
  place: string;
}

/**
 * Who comes with the child a record is for (ADR 2270).
 *
 * - `with`: the relation to the Person who comes; `name`: the text field for one not on file.
 * - `states`: the states in which the record counts: the child is with the adult, or the adult has
 *   a place. A record waiting for a place counts towards how many children an adult brings, and is
 *   no place.
 * - `waits`: the state of `states` that is only waiting, when there is one.
 * - `same`: the relation that says two records are of one thing (a booking's class).
 * - `starts`, `ends`: with them, two records are together only when their times overlap (a room).
 * - `people`: the number of people a record is for: the adult takes one of them, instead of a
 *   record of their own (a room). Without it, an adult who needs a place is given a record.
 * - `as`: a read-only boolean the host sets on that record: there with a child, so not held to the
 *   ages. `copies`: the record's own fields given to it as well. `release`: the state, or the
 *   request, that gives that record's place back once no child is with them. `gear`: the document
 *   field (`adultGearField`) saying how the adult has what it needs (ADR 2390), for that record.
 */
export interface AdultOfSpec {
  with: string;
  name: string;
  states: readonly string[];
  waits?: string;
  same: string;
  starts?: string;
  ends?: string;
  people?: string;
  as?: string;
  copies?: readonly string[];
  release?: string;
  gear?: string;
}

/**
 * A record checked against the ages of what it is for (ADR 2041).
 *
 * - `person`: the relation to the Person whose age counts (who comes, never who pays).
 * - `of`: the path to the record that declares `ages`: a relation of this object (`passtype`), or
 *   one through it (`class.classType`), within this extension.
 * - `on`: the path to the moment whose day the age is counted on (`class.startsAt`). Left out: today.
 * - `zone`: the path to the time zone that day is read in. Left out or empty: the organisation's.
 * - `enter`: the states whose entry is checked. A held or waiting entry counts too: a person is told
 *   before they pay or wait.
 * - `who`: true: who it is for (`whoCan`, ADR 2300) is asked at the same moments. For a record someone
 *   may have without an order (a free place in a challenge): an order asks by itself.
 * - `anyway`: a read-only multi-select of this object, which the pack's own staff tool writes: the
 *   rules a person on the staff let them past, `ages` (outside the ages) or `birth_date_needed`
 *   (no date of birth held).
 */
export interface AgesOfSpec {
  person: string;
  of: string;
  on?: string;
  zone?: string;
  enter: readonly string[];
  who?: boolean;
  anyway?: string;
  adult?: AdultOfSpec;
  /** The text field keeping the words they ticked (`ages.tick`). */
  tick?: string;
}

/** The two rules the host refuses with: outside the ages, or no date of birth held. */
export const AGE_RULES = ["ages", "birth_date_needed"] as const;
export type AgeRule = (typeof AGE_RULES)[number];

/**
 * What the host refuses with about the adult with a child (ADR 2270), and the business's own tick:
 * no adult named; the one named is not an adult; they bring as many as one adult can; they need a
 * place and have none; the words were not ticked.
 */
export const ADULT_RULES = [
  "adult_needed",
  "adult_is_child",
  "adult_full",
  "adult_place",
  "tick_needed",
] as const;
export type AdultRuleCode = (typeof ADULT_RULES)[number];

/** Those staff may let someone past: everything but a child minding a child. */
export const ADULT_RULES_PASSED = [
  "adult_needed",
  "adult_full",
  "adult_place",
  "tick_needed",
] as const;

/** Whether the adult takes a place of their own. */
export const ADULT_PLACES = ["stays", "place"] as const;
export type AdultPlace = (typeof ADULT_PLACES)[number];

/** The oldest age an adult can be asked for, and the most children one can bring. */
export const ADULT_UNDER_MAX = 18;
export const ADULT_MOST_MAX = 20;

const path = z.string().min(1).max(121);

export const agesManifestSchema = z
  .object({
    from: z.string().max(40),
    to: z.string().max(40),
    in: z.string().max(40),
    adult: z
      .object({
        under: z.string().max(40),
        most: z.string().max(40),
        place: z.string().max(40),
      })
      .strict()
      .optional(),
    tick: z.string().max(40).optional(),
  })
  .strict();
export type AgesManifest = z.infer<typeof agesManifestSchema>;

export const agesOfManifestSchema = z
  .object({
    person: z.string().max(40),
    of: path,
    on: path.optional(),
    zone: path.optional(),
    enter: z.array(z.string().max(40)).min(1).max(20),
    who: z.boolean().optional(),
    anyway: z.string().max(40).optional(),
    adult: z
      .object({
        with: z.string().max(40),
        name: z.string().max(40),
        states: z.array(z.string().max(40)).min(1).max(20),
        waits: z.string().max(40).optional(),
        same: z.string().max(40),
        starts: z.string().max(40).optional(),
        ends: z.string().max(40).optional(),
        people: z.string().max(40).optional(),
        as: z.string().max(40).optional(),
        copies: z.array(z.string().max(40)).max(10).optional(),
        release: z.string().max(40).optional(),
        gear: z.string().max(40).optional(),
      })
      .strict()
      .optional(),
    tick: z.string().max(40).optional(),
  })
  .strict();
export type AgesOfManifest = z.infer<typeof agesOfManifestSchema>;

/** The three fields an object with `ages` has, spread into its `fields`. */
export function ageFields() {
  const age = (label: string, description: string) =>
    ({
      type: "number",
      label,
      description,
      min: 0,
      max: AGE_MAX_YEARS,
      step: 1,
      personApproves: true,
      // One location's ages may differ (stage 168, ADR 2280).
      byLocation: true,
    }) as const;
  return {
    agesFrom: age("Ages from", "The youngest it is for. Empty: no youngest."),
    agesTo: age("Ages to", "The oldest it is for, included. Empty: no oldest."),
    agesIn: {
      type: "select",
      label: "Ages in",
      description: "Years, or months for little ones. Empty: years.",
      options: [
        { value: "years", label: "Years" },
        { value: "months", label: "Months" },
      ] as { value: string; label: string }[],
      personApproves: true,
      byLocation: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with `ageFields`. */
export const AGES: AgesSpec = { from: "agesFrom", to: "agesTo", in: "agesIn" };

/** The fields that go with `ADULT_WITH` and `ages.tick`, spread into an object's `fields`. */
export function adultFields() {
  return {
    adultUnder: {
      type: "number",
      label: "An adult with them under",
      description:
        "Under this age an adult must be with them. 0: nobody needs one. Empty: the " +
        "organisation's setting (Settings, Ages and families).",
      min: 0,
      max: ADULT_UNDER_MAX,
      step: 1,
      personApproves: true,
    },
    adultMost: {
      type: "number",
      label: "Children for each adult",
      description: "The most children one adult can bring. Empty: the organisation's setting.",
      min: 1,
      max: ADULT_MOST_MAX,
      step: 1,
      personApproves: true,
    },
    adultPlace: {
      type: "select",
      label: "The adult",
      description:
        "Whether the adult takes a place of their own. Empty: the organisation's setting.",
      options: [
        { value: "stays", label: "Just stays" },
        { value: "place", label: "Needs a place" },
      ] as { value: string; label: string }[],
      personApproves: true,
    },
    bookingTick: {
      type: "text",
      label: "A tick when booking",
      description:
        "Your own words someone ticks before they book (Toilet trained). Empty: nothing to tick.",
      personApproves: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with `ageFields` and `adultFields`. */
export const AGES_ADULT = {
  ...AGES,
  adult: { under: "adultUnder", most: "adultMost", place: "adultPlace" },
  tick: "bookingTick",
} as const satisfies AgesSpec;

/** The names of `ageFields` and `adultFields`, for what anyone reads before they book. */
export const AGES_ADULT_READS = [
  AGES.from,
  AGES.to,
  AGES.in,
  AGES_ADULT.adult.under,
  AGES_ADULT.adult.most,
  AGES_ADULT.adult.place,
  AGES_ADULT.tick,
] as const;

/** A record's own fields for who comes with the child, and what was ticked. */
export function adultWithFields() {
  return {
    adult: {
      type: "relation",
      label: "Adult with them",
      to: "person",
      description: "Who is with the child it is for.",
    },
    adultName: {
      type: "text",
      label: "Adult with them (name)",
      description: "The adult's name, when they are not on file.",
    },
    ticked: {
      type: "text",
      label: "Ticked when booking",
      description: "The words that were ticked, as they were then.",
    },
  } as const satisfies Record<string, FieldSpec>;
}

const own = (o: ObjectManifest, local: string): FieldManifest | undefined =>
  Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;

/** What a path from `object` ends at: the field, and the object it is on. */
function reach(
  m: ExtensionManifest,
  object: ObjectManifest,
  declared: string,
): { field: FieldManifest; on: ObjectManifest } | null {
  const parts = declared.split(".");
  if (parts.length > 3) return null;
  let on = object;
  for (const [i, part] of parts.entries()) {
    const field = own(on, part);
    if (!field) return null;
    if (i === parts.length - 1) return { field, on };
    if (field.type !== "relation" || field.many || !field.to?.startsWith(`${m.id}.`)) return null;
    const next = m.objects[field.to.slice(m.id.length + 1)];
    if (!next) return null;
    on = next;
  }
  return null;
}

/** Reports problems with `objects.<name>.ages` and `objects.<name>.agesOf` through `contract`. */
export function checkObjectAges(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  if (object.ages) {
    const at = `objects.${name}.ages`;
    for (const key of ["from", "to"] as const) {
      const field = own(object, object.ages[key]);
      if (field?.type !== "number" || field.step !== 1) {
        contract(`${at}.${key}`, `"${object.ages[key]}" must be a number field in whole steps`);
      }
    }
    const unit = own(object, object.ages.in);
    const values = unit?.type === "select" ? (unit.options ?? []).map((o) => o.value) : [];
    if (values.length !== 2 || !AGE_UNITS.every((u) => values.includes(u))) {
      contract(`${at}.in`, `"${object.ages.in}" must be a select of years and months`);
    }
    const { adult, tick } = object.ages;
    if (adult) {
      for (const key of ["under", "most"] as const) {
        const field = own(object, adult[key]);
        if (field?.type !== "number" || field.step !== 1) {
          contract(`${at}.adult.${key}`, `"${adult[key]}" must be a number field in whole steps`);
        }
      }
      const place = own(object, adult.place);
      const choices = place?.type === "select" ? (place.options ?? []).map((o) => o.value) : [];
      if (choices.length !== 2 || !ADULT_PLACES.every((p) => choices.includes(p))) {
        contract(`${at}.adult.place`, `"${adult.place}" must be a select of stays and place`);
      }
    }
    if (tick !== undefined && own(object, tick)?.type !== "text") {
      contract(`${at}.tick`, `"${tick}" must be a text field`);
    }
  }
  const declared = object.agesOf;
  if (!declared) return;
  const at = `objects.${name}.agesOf`;
  const person = own(object, declared.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${at}.person`, "person must be a relation field (one record) to person");
  }
  const of = reach(m, object, declared.of);
  const target =
    of?.field.type === "relation" && !of.field.many && of.field.to?.startsWith(`${m.id}.`)
      ? m.objects[of.field.to.slice(m.id.length + 1)]
      : undefined;
  if (!target?.ages && !target?.needs) {
    contract(
      `${at}.of`,
      `"${declared.of}" must reach one of this extension's objects that declares ages or needs, at most two relations away`,
    );
  }
  if (declared.who && !target?.whoCan) {
    contract(`${at}.who`, `"${declared.of}" must reach an object that declares whoCan`);
  }
  if (declared.on !== undefined) {
    const type = reach(m, object, declared.on)?.field.type;
    if (type !== "datetime" && type !== "date") {
      contract(`${at}.on`, `"${declared.on}" must reach a date or a time`);
    }
  }
  if (declared.zone !== undefined && reach(m, object, declared.zone)?.field.type !== "timezone") {
    contract(`${at}.zone`, `"${declared.zone}" must reach a time zone field`);
  }
  const states = object.states
    ? new Set([
        object.states.initial,
        ...object.states.moves.flatMap((move) => [...moveOrigins(move), move.to]),
      ])
    : null;
  if (!states) contract(`${at}.enter`, `enter names states, and ${name} declares none`);
  for (const [i, state] of declared.enter.entries()) {
    if (states && !states.has(state)) {
      contract(`${at}.enter.${i}`, `"${state}" is not a state of ${name}`);
    }
  }
  const { adult, tick } = declared;
  if (adult) checkAdultOf(object, adult, `${at}.adult`, states, contract);
  if (adult && target?.ages && !target.ages.adult) {
    contract(`${at}.adult`, `"${declared.of}" declares ages with no adult`);
  }
  if (tick !== undefined && (own(object, tick)?.type !== "text" || !target?.ages?.tick)) {
    contract(`${at}.tick`, `"${tick}" must be a text field, and "${declared.of}" declare a tick`);
  }
  if (declared.anyway !== undefined) {
    const passed = [...AGE_RULES, ...(adult ? ADULT_RULES_PASSED : [])];
    const field = own(object, declared.anyway);
    const values = field?.type === "multiSelect" ? (field.options ?? []).map((o) => o.value) : [];
    if (!field?.readOnly || !passed.every((rule) => values.includes(rule))) {
      contract(
        `${at}.anyway`,
        `"${declared.anyway}" must be a read-only multi-select with ${passed.join(" and ")}`,
      );
    }
  }
}

/** Problems with `agesOf.adult`: every field it names is there and is what it is read as. */
function checkAdultOf(
  object: ObjectManifest,
  adult: NonNullable<AgesOfManifest["adult"]>,
  at: string,
  states: ReadonlySet<string> | null,
  contract: (path: string, message: string) => void,
): void {
  const person = own(object, adult.with);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${at}.with`, "with must be a relation field (one record) to person");
  }
  if (own(object, adult.name)?.type !== "text") {
    contract(`${at}.name`, `"${adult.name}" must be a text field`);
  }
  const same = own(object, adult.same);
  if (same?.type !== "relation" || same.many) {
    contract(`${at}.same`, `"${adult.same}" must be a relation field (one record)`);
  }
  for (const state of [...adult.states, ...(adult.waits ? [adult.waits] : [])]) {
    if (states && !states.has(state)) contract(`${at}.states`, `"${state}" is not a state`);
  }
  if ((adult.starts === undefined) !== (adult.ends === undefined)) {
    contract(`${at}.starts`, "starts and ends go together");
  }
  for (const key of ["starts", "ends"] as const) {
    const name = adult[key];
    if (name !== undefined && own(object, name)?.type !== "datetime") {
      contract(`${at}.${key}`, `"${name}" must be a time field`);
    }
  }
  if (adult.people !== undefined && own(object, adult.people)?.type !== "number") {
    contract(`${at}.people`, `"${adult.people}" must be a number field`);
  }
  if ((adult.people === undefined) !== (adult.as !== undefined)) {
    contract(`${at}.as`, "an adult has a place in the record (people) or a record of theirs (as)");
  }
  if (adult.as !== undefined) {
    const field = own(object, adult.as);
    if (field?.type !== "boolean" || !field.readOnly) {
      contract(`${at}.as`, `"${adult.as}" must be a read-only boolean`);
    }
  }
  if ((adult.as !== undefined) !== (adult.release !== undefined)) {
    contract(`${at}.release`, "as and release go together");
  }
  if (
    adult.release !== undefined &&
    !states?.has(adult.release) &&
    !Object.hasOwn(object.states?.requests ?? {}, adult.release)
  ) {
    contract(`${at}.release`, `"${adult.release}" is not a state or a request`);
  }
  if (adult.gear !== undefined) {
    if (own(object, adult.gear)?.type !== "document") {
      contract(`${at}.gear`, `"${adult.gear}" must be a document field (adultGearField)`);
    }
    if (adult.as === undefined || !object.bringOf) {
      contract(`${at}.gear`, "gear goes with as, on an object that keeps gear (bringOf)");
    }
  }
  for (const name of adult.copies ?? []) {
    if (!own(object, name)) contract(`${at}.copies`, `"${name}" is not a field`);
  }
}
