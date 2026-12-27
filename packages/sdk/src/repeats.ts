// The same booking every week (stage 166, ADR 2260). A record of an object that declares `repeats`
// says that one Person wants a place at one weekday and local time every week ("Every Tuesday at
// 5:30 pm"). The host makes each week's record (a booking) as booking opens for that Person, before
// anyone can press Book, in the order the repeats were set, by the rules their own press would meet.
import { z } from "zod";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";

/**
 * Repeats of a capacity claimant (a booking of a class).
 *
 * - `makes`: the object made each week, one of this extension with `claims`; `link` is its
 *   read-only relation back to the repeat.
 * - `person`: the relation to the Person (named the same on `makes`), and `madeBy` the one who set
 *   it for them (a parent), carried to each record made.
 * - `of`, `weekday`, `minute`: what is repeated: a relation (a class type), the ISO weekday (1 is
 *   Monday) and the local start in minutes after midnight.
 * - `on`: where the record a place is taken on (the class) keeps the same: its `starts` and `zone`,
 *   its relation `of` to the same object, and `series`, the one it was made by.
 * - `from`, `until`: date fields, the first and last local day (both may be empty).
 * - `skips`: a long text field, the local days to leave out, separated by spaces.
 * - `waits`: a boolean field: join the waitlist when it is full.
 * - `gear`: a document field (`gearChoiceFields().gear`), how they have each thing it needs (ADR
 *   2390): asked once, when it is set, and kept for each one made. Needs `bringOf` on `makes`.
 * - `setAt`: a datetime field, when it was set: the order the host books them in.
 * - `series`: a relation field, the series (weekly class) it was set on. When that series no longer
 *   has a class at this time the repeat enters `asks` and books nothing until someone answers;
 *   `suggests` are two number fields the host fills with the time it thinks it moved to.
 * - `state`: the state it books in; `asks`: the state it waits for an answer in.
 * - `through`: a datetime field, the start of the last one dealt with. `nextAt`: when the host
 *   looks again.
 * - `last`: what came of the last one, for a message: the class (`on`), why it was not booked
 *   (`reason`; `waiting` when it joined the waitlist, empty when it was booked) and when (`at`).
 * - `copies`: fields of the same name on both, given to every record made (who comes with a child).
 * - `kept`: a number setting, the most places of one class repeats may take; empty is all of them.
 * - `allowed`: a select setting with the options `everyone`, `plans` and `nobody`, who may set one
 *   themselves; with `plans`, those whose plan gives the term `held` (`allowance.holds.windows`).
 *
 * An object also `located` by a field of its own is for the classes at that location only (ADR
 * 2281): the host copies it from the class, and says in its suggestion where the class moved to.
 */
export interface RepeatsSpec {
  makes: string;
  link: string;
  person: string;
  madeBy?: string;
  of: string;
  weekday: string;
  minute: string;
  on: { starts: string; zone: string; of: string; series: string };
  from?: string;
  until?: string;
  skips?: string;
  waits?: string;
  gear?: string;
  setAt: string;
  series: string;
  suggests: { weekday: string; minute: string };
  state: string;
  asks: string;
  through: string;
  nextAt: string;
  last: { on: string; reason: string; at: string };
  copies?: readonly string[];
  kept?: string;
  allowed?: { setting: string; held: string };
}

/** The options of the setting `allowed` names. */
export const REPEAT_ALLOWED = ["everyone", "plans", "nobody"] as const;
export type RepeatAllowed = (typeof REPEAT_ALLOWED)[number];

const name = z.string().min(1).max(40);

export const repeatsManifestSchema = z
  .object({
    makes: name,
    link: name,
    person: name,
    madeBy: name.optional(),
    of: name,
    weekday: name,
    minute: name,
    on: z.object({ starts: name, zone: name, of: name, series: name }).strict(),
    from: name.optional(),
    until: name.optional(),
    skips: name.optional(),
    waits: name.optional(),
    gear: name.optional(),
    setAt: name,
    series: name,
    suggests: z.object({ weekday: name, minute: name }).strict(),
    state: z.string().min(1).max(100),
    asks: z.string().min(1).max(100),
    through: name,
    nextAt: name,
    last: z.object({ on: name, reason: name, at: name }).strict(),
    copies: z.array(name).max(10).optional(),
    kept: name.optional(),
    allowed: z.object({ setting: name, held: name }).strict().optional(),
  })
  .strict();
export type RepeatsManifest = z.infer<typeof repeatsManifestSchema>;

/** Reports problems with `objects.<name>.repeats` through `contract`. */
export function checkObjectRepeats(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const r = object.repeats;
  if (!r) return;
  const rp = `objects.${name}.repeats`;
  const objectNamed = (local: string) =>
    Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  /** A relation's target as this extension writes its own objects: `class`, or `person`. */
  const targetOf = (to: string | undefined) =>
    to?.startsWith(`${m.id}.`) ? to.slice(m.id.length + 1) : to;
  const check = (
    on: { name: string; object: ObjectManifest },
    path: string,
    field: string | undefined,
    type: string,
    options: { to?: string | undefined; hostKept?: boolean } = {},
  ) => {
    if (field === undefined) return;
    const declared = Object.hasOwn(on.object.fields, field) ? on.object.fields[field] : undefined;
    const right =
      declared?.type === type &&
      !declared.many &&
      (options.to === undefined || targetOf(declared.to) === options.to);
    if (!right) {
      const what = options.to === undefined ? type : `relation (one record) to ${options.to}`;
      contract(`${rp}.${path}`, `"${field}" must be a ${what} field of ${on.name}`);
    } else if (options.hostKept && !declared.readOnly) {
      contract(`${rp}.${path}`, `"${field}" is the host's to write: make it readOnly`);
    }
  };
  const makes = objectNamed(r.makes);
  if (!makes?.claims || !makes.states) {
    contract(`${rp}.makes`, `"${r.makes}" must be an object of ${m.id} with claims and states`);
    return;
  }
  const claimed = targetOf(makes.fields[makes.claims.on]?.to);
  const on = claimed ? objectNamed(claimed) : undefined;
  if (!claimed || !on) {
    contract(`${rp}.makes`, `${r.makes} must take places on an object of ${m.id}`);
    return;
  }
  const own = { name, object };
  const made = { name: r.makes, object: makes };
  const at = { name: claimed, object: on };
  const of = targetOf(object.fields[r.of]?.to);
  const series = targetOf(object.fields[r.series]?.to);
  const kept = { hostKept: true };
  check(own, "person", r.person, "relation", { to: "person" });
  check(made, "person", r.person, "relation", { to: "person" });
  check(own, "madeBy", r.madeBy, "relation", { to: "person" });
  check(made, "link", r.link, "relation", { to: name, hostKept: true });
  check(own, "of", r.of, "relation");
  check(own, "weekday", r.weekday, "number");
  check(own, "minute", r.minute, "number");
  check(at, "on.starts", r.on.starts, "datetime");
  check(at, "on.zone", r.on.zone, "timezone");
  check(at, "on.of", r.on.of, "relation", { to: of });
  check(at, "on.series", r.on.series, "relation", { to: series });
  check(own, "from", r.from, "date");
  check(own, "until", r.until, "date");
  check(own, "skips", r.skips, "longText");
  check(own, "waits", r.waits, "boolean");
  check(own, "gear", r.gear, "document");
  if (r.gear !== undefined && !makes.bringOf) {
    contract(`${rp}.gear`, `${r.makes} must say what it asks for (bringOf)`);
  }
  check(own, "setAt", r.setAt, "datetime", kept);
  check(own, "series", r.series, "relation", kept);
  check(own, "suggests.weekday", r.suggests.weekday, "number", kept);
  check(own, "suggests.minute", r.suggests.minute, "number", kept);
  check(own, "through", r.through, "datetime", kept);
  check(own, "nextAt", r.nextAt, "datetime", kept);
  check(own, "last.on", r.last.on, "relation", { to: claimed, ...kept });
  check(own, "last.reason", r.last.reason, "text", kept);
  check(own, "last.at", r.last.at, "datetime", kept);
  for (const field of r.copies ?? []) {
    const mine = Object.hasOwn(object.fields, field) ? object.fields[field] : undefined;
    const theirs = Object.hasOwn(makes.fields, field) ? makes.fields[field] : undefined;
    if (!mine || mine.type !== theirs?.type || mine.to !== theirs?.to) {
      contract(`${rp}.copies`, `"${field}" must be the same field of ${name} and ${r.makes}`);
    }
  }
  if (series && !objectNamed(series)?.recurring) {
    contract(`${rp}.series`, `"${series}" must be recurring: a repeat follows a weekly one`);
  }
  const states = object.states;
  if (!states) {
    contract(rp, `${name} has no states: a repeat is on, asking or ended`);
  } else {
    const values = new Set((object.fields[states.field]?.options ?? []).map((o) => o.value));
    for (const key of ["state", "asks"] as const) {
      if (!values.has(r[key])) contract(`${rp}.${key}`, `"${r[key]}" is not a state of ${name}`);
    }
    if (states.initial !== r.state) {
      contract(`${rp}.state`, `"${r.state}" must be the state a ${name} is made in`);
    }
    if (!states.moves.some((move) => move.to === r.asks && move.by.includes("host"))) {
      contract(`${rp}.asks`, `The host must be able to move a ${name} to "${r.asks}"`);
    }
  }
  const setting = (key: string) =>
    m.settings && Object.hasOwn(m.settings, key) ? m.settings[key] : undefined;
  if (r.kept !== undefined && setting(r.kept)?.type !== "number") {
    contract(`${rp}.kept`, `"${r.kept}" must be a number setting of ${m.id}`);
  }
  if (r.allowed) {
    const declared = setting(r.allowed.setting);
    const options = new Set((declared?.options ?? []).map((o) => o.value));
    if (declared?.type !== "select" || REPEAT_ALLOWED.some((value) => !options.has(value))) {
      contract(
        `${rp}.allowed.setting`,
        `"${r.allowed.setting}" must be a select setting of ${m.id} with the options ${REPEAT_ALLOWED.join(", ")}`,
      );
    }
  }
}
