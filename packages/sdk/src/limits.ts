// Limits on how much one Person books (stage 153, ADR 2131): the most they hold at once, the most
// in a day, two at the same time, two in a row. An object declares where its times are and which
// of the extension's settings hold the numbers; the host refuses a customer's record past one, in
// the database, however many write at once. Staff and the host are not bound.
import { z } from "zod";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { resolveFieldPath } from "./states.ts";

/**
 * Limits on the records one Person has in some states (a member's bookings).
 *
 * - `person`: the relation to the Person they are counted for.
 * - `states`: the states that count (booked, waiting and held while paying).
 * - `starts`, `ends`: when it is, datetime fields of the record or, both through one relation, of
 *   the record it points to (`class.startsAt`, `class.endsAt`).
 * - `zone`: a timezone field named the same way, for `inDay`; the organisation's when left out.
 *
 * Each limit names a setting of this extension; an empty setting is no limit:
 *
 * - `atOnce`: a number setting, the most that have not ended yet.
 * - `inDay`: a number setting, the most that start on one local day.
 * - `inRow`: a number setting, minutes: one may not start within that long after another ends.
 * - `overlap`: a boolean setting: while it is false, two may not be at the same time.
 *
 * A customer's create in a counted state, or a move into one from a state not counted, is judged;
 * a move between two counted states is not (a waiter who gets a place held one already).
 */
export interface LimitsSpec {
  person: string;
  states: readonly string[];
  starts: string;
  ends: string;
  zone?: string;
  atOnce?: string;
  inDay?: string;
  inRow?: string;
  overlap?: string;
}

/** The limits, as a refusal names them, in the order they are judged. */
export const LIMIT_RULES = ["overlap", "in_row", "in_day", "at_once"] as const;
export type LimitRule = (typeof LIMIT_RULES)[number];

const path = z.string().min(1).max(81);
const settingName = z.string().min(1).max(40);

export const limitsManifestSchema = z
  .object({
    person: z.string().max(40),
    states: z.array(z.string().min(1).max(100)).min(1).max(20),
    starts: path,
    ends: path,
    zone: path.optional(),
    atOnce: settingName.optional(),
    inDay: settingName.optional(),
    inRow: settingName.optional(),
    overlap: settingName.optional(),
  })
  .strict();
export type LimitsManifest = z.infer<typeof limitsManifestSchema>;

/** Reports problems with `objects.<name>.limits` through `contract`. */
export function checkObjectLimits(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const limits = object.limits;
  if (!limits) return;
  const lp = `objects.${name}.limits`;
  const own = (local: string) =>
    Object.hasOwn(object.fields, local) ? object.fields[local] : undefined;
  const person = own(limits.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${lp}.person`, `"${limits.person}" must be a relation field (one record) to person`);
  }
  const states = object.states;
  if (!states) {
    contract(lp, `${name} has no states: a limit counts records in some of them`);
  } else {
    const values = new Set((own(states.field)?.options ?? []).map((o) => o.value));
    for (const state of limits.states) {
      if (!values.has(state)) contract(`${lp}.states`, `"${state}" is not a state of ${name}`);
    }
  }
  const relationOf = (p: string) => (p.includes(".") ? p.split(".")[0] : null);
  for (const [key, type] of [
    ["starts", "datetime"],
    ["ends", "datetime"],
    ["zone", "timezone"],
  ] as const) {
    const at = limits[key];
    if (at === undefined) continue;
    const field = at.split(".").length <= 2 ? resolveFieldPath(m, object, at) : undefined;
    if (field?.type !== type || field.many) {
      contract(
        `${lp}.${key}`,
        `"${at}" must be a ${type} field of ${name}, or <relation>.<field> one relation away, declared by this extension`,
      );
    } else if (relationOf(at) !== relationOf(limits.starts)) {
      contract(`${lp}.${key}`, "starts, ends and zone are read from the same record");
    }
  }
  for (const [key, type] of [
    ["atOnce", "number"],
    ["inDay", "number"],
    ["inRow", "number"],
    ["overlap", "boolean"],
  ] as const) {
    const setting = limits[key];
    if (setting === undefined) continue;
    const settings = m.settings ?? {};
    const declared = Object.hasOwn(settings, setting) ? settings[setting] : undefined;
    if (declared?.type !== type) {
      contract(`${lp}.${key}`, `"${setting}" must be a ${type} setting of ${m.id}`);
    }
  }
}
