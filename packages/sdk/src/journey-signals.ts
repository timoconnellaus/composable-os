// Journey signals (stage 53, ADR 0802): the moments about a Person a shipped pack names, that a
// journey can start or stop on ("membership started", "class attended"). A signal is a record of
// one of the pack's objects being created, or entering one of its declared states, and the field
// that names its Person. The host records, in the write's own batch, the last time each Person had
// each signal (`core_person_signal`); no pack code runs for it, and a pack cannot hook a write.
//
// This module is the contract's part: the declaration's shape and checks, and the pure rule the
// host uses to decide whether a write is the signal.
import { z } from "zod";

/** Most signals one extension declares. */
export const JOURNEY_SIGNALS_MAX = 12;

export interface JourneySignalSpec {
  /** For admins choosing a journey's entry or exit: "Membership started". */
  label: string;
  /** For admins: when it happens, in plain words. */
  description?: string;
  /** An object of this extension (`membership`). */
  object: string;
  /**
   * The relation field naming the Person it is about. Default: the object's customer field. A
   * record with it empty (a guest's held booking) is nobody's signal.
   */
  person?: string;
  /**
   * The states that are the signal: the record entering one of them. Left out, only creating a
   * record is (a membership started, whatever its first state).
   */
  enters?: readonly string[];
  /** Only a move out of one of these states counts (a trial ending: `from: ["trialing"]`). */
  from?: readonly string[];
  /** Whether a record created straight into a state in `enters` counts. Default true. */
  created?: boolean;
  /**
   * Counted as well (stage 82, ADR 1020): each time it happens adds one to the Person's tally for
   * the business's day (`core_person_tally`), in the same batch, which `countIn` and `usualRate`
   * measures read ("visits in the last 2 weeks").
   */
  counted?: boolean;
  /**
   * States whose entry from one of `enters` takes one off the tally (a coach unticking
   * `attended`, back to `booked`). Needs `counted` and `enters`.
   */
  leaves?: readonly string[];
  /**
   * The date a counted signal is about, so it is tallied on that day of the business's and taken
   * off that same day: a date or datetime field of the object, or `relation.field` through one
   * relation to this pack's own object (`class.startsAt`: a visit on its class's day, whenever the
   * coach ticks it). Left out, the day of the write's clock.
   */
  day?: string;
  /**
   * A text field of the object that says what happened, in this record's own words ("Hot water
   * service due"): what a card's history shows in place of `label`. Empty on a record, the label.
   */
  says?: string;
  /**
   * Each record is a matter of its own (a gutter clean due after a hot water service): a person's
   * card already on the step that waits for this starts that step again, and its follow-ups with
   * it. Left out, a card already there stays as it is.
   */
  startsOver?: boolean;
  /**
   * It is only about its own record (the hot water service booked): a person's card that another
   * record of the same object brought there (the gutter clean) is not moved by it. Left out, it
   * moves the person's card whatever brought it.
   */
  sameRecord?: boolean;
  /**
   * It counts only while this field of the object holds one of these (stage 187, ADR 2472): an
   * answer to an enquiry form, and not to a survey.
   */
  only?: { field: string; in: readonly string[] };
  /** A true or false field of the object: while it is true, this is no signal (a pass taken free). */
  unless?: string;
}

const NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;
const state = z.string().min(1).max(64);

export const journeySignalSchema = z
  .object({
    label: z.string().min(1).max(80),
    description: z.string().max(300).optional(),
    object: z.string().min(1).max(30),
    person: z.string().min(1).max(40).optional(),
    enters: z.array(state).min(1).max(20).optional(),
    from: z.array(state).min(1).max(20).optional(),
    created: z.boolean().optional(),
    counted: z.boolean().optional(),
    leaves: z.array(state).min(1).max(20).optional(),
    day: z.string().min(1).max(81).optional(),
    says: z.string().min(1).max(40).optional(),
    startsOver: z.boolean().optional(),
    sameRecord: z.boolean().optional(),
    only: z
      .object({ field: z.string().min(1).max(40), in: z.array(state).min(1).max(20) })
      .strict()
      .optional(),
    unless: z.string().min(1).max(40).optional(),
  })
  .strict();
export type JourneySignalManifest = z.infer<typeof journeySignalSchema>;

export const journeySignalsManifestSchema = z.record(
  z.string().regex(NAME, "camelCase letters and digits, starting lowercase"),
  journeySignalSchema,
);

type Origins = string | readonly string[];

interface CheckObject {
  fields: Record<string, { type: string; to?: string | undefined; many?: boolean | undefined }>;
  states?:
    | {
        field: string;
        initial: string;
        moves: readonly { from: Origins; to: string }[];
        create?: { in?: Record<string, unknown> | undefined } | undefined;
        follows?: { from: readonly string[]; when: Record<string, string> } | undefined;
        after?: readonly { from: Origins; to: string }[] | undefined;
      }
    | undefined;
  customer?: { field: string } | undefined;
}

interface CheckManifest {
  id?: string;
  objects: Record<string, CheckObject>;
  journeySignals?: Record<string, JourneySignalManifest> | undefined;
}

/** The values a states field can hold: its select's options. */
function stateValues(object: CheckObject): Set<string> | null {
  return optionValues(object.states ? object.fields[object.states.field] : undefined);
}

/** The values a select can hold; null for a field that is none. */
function optionValues(field: { type: string } | undefined): Set<string> | null {
  const options = (field as { options?: readonly unknown[] } | undefined)?.options;
  if (!options) return null;
  return new Set(
    options.map((o) =>
      typeof o === "string" ? o : String((o as { value?: unknown }).value ?? ""),
    ),
  );
}

/**
 * Every way a record of `object` changes state: its moves, its timed moves (`after`) and the
 * moves it follows from a related record (`follows`), each as where from and where to.
 */
function movesOf(object: CheckObject): { from: readonly string[]; to: string }[] {
  const states = object.states;
  if (!states) return [];
  const list = (from: Origins) => (typeof from === "string" ? [from] : from);
  return [
    ...states.moves.map((m) => ({ from: list(m.from), to: m.to })),
    ...(states.after ?? []).map((m) => ({ from: list(m.from), to: m.to })),
    ...Object.values(states.follows?.when ?? {}).map((to) => ({
      from: states.follows?.from ?? [],
      to,
    })),
  ];
}

/** The type of the field `path` names on `object`: its own, or `relation.field` one hop on. */
function dayFieldType(manifest: CheckManifest, object: CheckObject, path: string): string | null {
  const [first, second, more] = path.split(".");
  const field = object.fields[first ?? ""];
  if (more !== undefined || !field) return null;
  if (second === undefined) return field.type;
  if (field.type !== "relation" || field.many || !field.to) return null;
  const local =
    manifest.id && field.to.startsWith(`${manifest.id}.`)
      ? field.to.slice(manifest.id.length + 1)
      : field.to;
  return manifest.objects[local]?.fields[second]?.type ?? null;
}

/** The contract's issues with a manifest's `journeySignals`. */
export function journeySignalIssues(manifest: CheckManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const contract = (path: string, message: string) => issues.push({ path, message });
  const signals = manifest.journeySignals ?? {};
  if (Object.keys(signals).length > JOURNEY_SIGNALS_MAX) {
    contract("journeySignals", `At most ${JOURNEY_SIGNALS_MAX} journey signals`);
  }
  for (const [name, signal] of Object.entries(signals)) {
    const base = `journeySignals.${name}`;
    const object = manifest.objects[signal.object];
    if (!object) {
      contract(`${base}.object`, `"${signal.object}" is not an object of this extension`);
      continue;
    }
    const person = signal.person ?? object.customer?.field;
    if (!person) {
      contract(`${base}.person`, "Name the relation field that holds the Person it is about");
    } else {
      const field = object.fields[person];
      if (!field) contract(`${base}.person`, `"${person}" is not a field of ${signal.object}`);
      else if (field.type !== "relation" || field.to !== "person" || field.many) {
        contract(`${base}.person`, `"${person}" must be a relation to one person`);
      }
    }
    if (signal.says && object.fields[signal.says]?.type !== "text") {
      contract(`${base}.says`, `"${signal.says}" must be a text field of ${signal.object}`);
    }
    if (signal.only) {
      const values = optionValues(object.fields[signal.only.field]);
      const unknown = signal.only.in.find((value) => !values?.has(value));
      if (!values) {
        contract(
          `${base}.only.field`,
          `"${signal.only.field}" must be a select of ${signal.object}`,
        );
      } else if (unknown !== undefined) {
        contract(`${base}.only.in`, `"${unknown}" is not a choice of "${signal.only.field}"`);
      }
    }
    if (signal.unless && object.fields[signal.unless]?.type !== "boolean") {
      contract(`${base}.unless`, `"${signal.unless}" must be a true or false field`);
    }
    if (signal.leaves && !signal.counted) {
      contract(`${base}.leaves`, "leaves takes one off a tally: it needs counted");
    }
    if (signal.day) {
      if (!signal.counted)
        contract(`${base}.day`, "day says when a tally counts: it needs counted");
      const type = dayFieldType(manifest, object, signal.day);
      if (type !== "date" && type !== "datetime") {
        contract(`${base}.day`, "A date or datetime of the object, or through one relation");
      }
    }
    if (!signal.enters) {
      if (signal.from) contract(`${base}.from`, "from needs enters: the states it moves into");
      if (signal.leaves) contract(`${base}.leaves`, "leaves needs enters: the states it leaves");
      if (signal.created === false) {
        contract(`${base}.created`, "A signal that is not a create needs enters");
      }
      continue;
    }
    const values = stateValues(object);
    if (!values) {
      contract(`${base}.enters`, `${signal.object} declares no states`);
      continue;
    }
    let known = true;
    for (const [key, list] of [
      ["enters", signal.enters],
      ["from", signal.from ?? []],
      ["leaves", signal.leaves ?? []],
    ] as const) {
      list.forEach((value, i) => {
        if (!values.has(value)) {
          known = false;
          contract(`${base}.${key}.${i}`, `"${value}" is not a state of ${signal.object}`);
        }
      });
    }
    if (!known) continue;
    // A signal that can happen: a declared move into one of its states (from one it names), or a
    // create straight into one. A `from` no move leaves for them names nothing.
    const enters = new Set(signal.enters);
    const into = movesOf(object).filter((m) => enters.has(m.to));
    const createdIn = new Set([
      object.states?.initial ?? "",
      ...Object.keys(object.states?.create?.in ?? {}),
    ]);
    const byCreate = signal.created !== false && signal.enters.some((e) => createdIn.has(e));
    const fromOk = (m: { from: readonly string[]; to: string }) =>
      m.from.some((f) => f !== m.to && (!signal.from || signal.from.includes(f)));
    if (!byCreate && !into.some(fromOk)) {
      contract(
        `${base}.enters`,
        `No declared move or create of ${signal.object} makes this signal: it can never happen`,
      );
      continue;
    }
    signal.from?.forEach((value, i) => {
      if (!into.some((m) => m.to !== value && m.from.includes(value))) {
        contract(
          `${base}.from.${i}`,
          `No declared move of ${signal.object} leaves "${value}" for ${[...enters].join(" or ")}`,
        );
      }
    });
    // A tally taken off by a move out of the signal's states that can happen.
    const moves = movesOf(object);
    signal.leaves?.forEach((value, i) => {
      if (
        enters.has(value) ||
        !moves.some((m) => m.to === value && m.from.some((f) => enters.has(f)))
      ) {
        contract(
          `${base}.leaves.${i}`,
          `No declared move of ${signal.object} goes from ${[...enters].join(" or ")} to "${value}"`,
        );
      }
    });
  }
  return issues;
}

/**
 * Whether a write takes one off a counted signal's tally: a move from one of its `enters` states
 * into one of its `leaves` (a coach unticking a name).
 */
export function journeySignalLeaves(
  signal: Pick<JourneySignalSpec, "enters" | "leaves">,
  stateField: string | undefined,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): boolean {
  if (!before || !signal.leaves || !signal.enters || !stateField) return false;
  const was = stateOf(before[stateField]);
  const now = stateOf(after[stateField]);
  return was !== null && now !== null && signal.enters.includes(was) && signal.leaves.includes(now);
}

/** A position value as a record holds it (a select's value). */
function stateOf(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

/**
 * Whether a write is the signal. `before` is the record's values before (null on create), `after`
 * as the write leaves it; `stateField` the object's states field, when it has one.
 */
export function journeySignalFires(
  signal: Pick<JourneySignalSpec, "enters" | "from" | "created">,
  stateField: string | undefined,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): boolean {
  const now = stateField ? stateOf(after[stateField]) : null;
  if (before === null) {
    if (signal.created === false) return false;
    if (!signal.enters) return true;
    return now !== null && signal.enters.includes(now);
  }
  if (!signal.enters || !stateField || now === null) return false;
  const was = stateOf(before[stateField]);
  if (was === now || !signal.enters.includes(now)) return false;
  return !signal.from || (was !== null && signal.from.includes(was));
}
