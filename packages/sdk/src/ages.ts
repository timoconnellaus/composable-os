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
export type AgeUnit = (typeof AGE_UNITS)[number];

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
  anyway?: string;
}

/** The rules a person on the staff may let someone past, and what a record says of each. */
export const AGES_ANYWAY = [
  { value: "ages", label: "Outside the ages" },
  { value: "birth_date_needed", label: "No date of birth" },
] as const;

const path = z.string().min(1).max(121);

export const agesManifestSchema = z
  .object({ from: z.string().max(40), to: z.string().max(40), in: z.string().max(40) })
  .strict();
export type AgesManifest = z.infer<typeof agesManifestSchema>;

export const agesOfManifestSchema = z
  .object({
    person: z.string().max(40),
    of: path,
    on: path.optional(),
    zone: path.optional(),
    enter: z.array(z.string().max(40)).min(1).max(20),
    anyway: z.string().max(40).optional(),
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
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with `ageFields`. */
export const AGES: AgesSpec = { from: "agesFrom", to: "agesTo", in: "agesIn" };

/** Ages as they are read from a record. */
export interface AgeRange {
  from: number | null;
  to: number | null;
  in: AgeUnit;
}

/** A record's ages from its three values, or null when it is for everyone. */
export function ageRange(from: unknown, to: unknown, unit: unknown): AgeRange | null {
  const whole = (value: unknown) => {
    const n = typeof value === "string" && value.trim() ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };
  const range = { from: whole(from), to: whole(to), in: unit === "months" ? "months" : "years" };
  return range.from === null && range.to === null ? null : (range as AgeRange);
}

/** Ages in words, as they stand on their own: "Ages 6 to 12", "16 and over", "12 and under". */
export function ageWords(range: AgeRange | null): string | null {
  if (!range) return null;
  const words = agePhrase(range);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Ages in words inside a sentence, after "for": "ages 6 to 12", "18 and over". */
export function agePhrase(range: AgeRange): string {
  const { from, to } = range;
  const unit = range.in === "months" ? " months" : "";
  if (from !== null && to !== null) {
    if (from === to) return unit ? `${from}${unit}` : `age ${from}`;
    return unit ? `${from} to ${to}${unit}` : `ages ${from} to ${to}`;
  }
  return from !== null ? `${from}${unit} and over` : `${to}${unit} and under`;
}

/** Whether an age (in the range's own unit) is within it. */
export function withinAges(range: AgeRange, age: number): boolean {
  return (range.from === null || age >= range.from) && (range.to === null || age <= range.to);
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
  if (!target?.ages) {
    contract(
      `${at}.of`,
      `"${declared.of}" must reach one of this extension's objects that declares ages, at most two relations away`,
    );
  }
  if (declared.on !== undefined) {
    const type = reach(m, object, declared.on)?.field.type;
    if (type !== "datetime" && type !== "date") {
      contract(`${at}.on`, `"${declared.on}" must reach a date or a time`);
    }
  }
  if (declared.zone !== undefined && reach(m, object, declared.zone)?.field.type !== "text") {
    contract(`${at}.zone`, `"${declared.zone}" must reach a text field holding a time zone`);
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
  if (declared.anyway !== undefined) {
    const field = own(object, declared.anyway);
    const values = field?.type === "multiSelect" ? (field.options ?? []).map((o) => o.value) : [];
    if (!field?.readOnly || !AGES_ANYWAY.every((rule) => values.includes(rule.value))) {
      contract(
        `${at}.anyway`,
        `"${declared.anyway}" must be a read-only multi-select with ${AGES_ANYWAY.map((r) => r.value).join(" and ")}`,
      );
    }
  }
}
