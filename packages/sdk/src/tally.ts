// Counting towards something (stage 184, ADR 2440): "30 classes in 8 weeks". Two declarations that
// never name each other's extension, joined by the host:
//
// - `counted`, on a record that says a person did something: an attended booking is a class, a done
//   session is a workout, a test's result is a number.
// - `tally`, on a record that puts a person in something with a start, an end and a target (a place
//   in a challenge): which of those kinds count towards it, and whether people see each other's.
//
// The host works a count out each time it is asked for and keeps it nowhere, so a class ticked late,
// or unticked, changes it at once. Who may be shown to whom is the host's alone
// (packages/core/src/visibility/tally.ts). The manifest schemas and contract checks live here.
import { z } from "zod";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { fieldInPart } from "./who-can.ts";

/** Records counted while a select field of theirs holds one of `in`. */
interface TallyWhen {
  field: string;
  in: readonly string[];
}

/**
 * A record of this object is something its person did, which a `tally` may count (ADR 2440). Its
 * person is the object's `customer.field`.
 *
 * - `as`: what one is, in one word a `tally` names: `class`, `workout`, `result`.
 * - `when`: counted only while this holds (an attended booking). Left out: every live record.
 * - `at`: the path to the date or moment it happened, on this object or one relation away.
 * - `once`: a relation of this object: two records with the same value are one (one class).
 * - `kind`: a relation of this object saying which sort it is (its class type), for a tally that
 *   takes only some.
 * - `title`: the path to what it is called, on this object or one relation away.
 * - `amount`: a number field, for records that are a measurement rather than one of something.
 *   With `better`, the path to a select of `higher` and `lower` saying which is the better one.
 */
export interface CountedSpec {
  as: string;
  when?: TallyWhen;
  at: string;
  once?: string;
  kind?: string;
  title?: string;
  amount?: string;
  better?: string;
}

/**
 * What one choice of `tally.by` counts:
 *
 * - `counted`: the records whose object declares `counted.as` with this word. `among` names a
 *   relation of the target: only records whose `kind` is one of them; empty, all of them, unless
 *   `must` (a test's results: one test's, never every test's together).
 * - `visits`: the times the person came in (`core_visit`, ADR 2290).
 * - `added`: nothing but the records of `tally.added`: a number people put in themselves.
 */
export type TallyWay =
  | { counted: string; among?: string; must?: boolean }
  | { visits: true }
  | { added: true };

/**
 * A record of this object puts its person (`customer.field`) in something with a start and an end,
 * and the host counts what they did in between (ADR 2440).
 *
 * - `of`: the relation to what they are in, an object of this extension: the target.
 * - `in`: the states in which they are in it.
 * - `from`, `until`: date fields of the target. Counted from the first midnight to the one after
 *   the last day, in the business's time zone.
 * - `by`: a select field of the target: what counts, one of `ways`.
 * - `target`: a number field of the target: how many make it. Empty: as many as they can.
 * - `added`: records of this extension that add to a count, or take from it: a number a person put
 *   in, a correction by staff. Not used for a best result.
 * - `board`: people who are in it see how the others are doing, while the boolean field `on` of the
 *   target is true: only those who said yes to boards (the circle's `shows.boards`, ADR 2160),
 *   never a child, never someone either blocked. `bands`: while this holds, nobody's place or
 *   number is told, only "20 or more".
 */
export interface TallySpec {
  of: string;
  in: TallyWhen;
  from: string;
  until: string;
  by: string;
  ways: Readonly<Record<string, TallyWay>>;
  target?: string;
  added?: { object: string; of: string; amount: string; date: string };
  board?: { on: string; bands?: TallyWhen };
}

const name = z.string().min(1).max(40);
const path = z.string().min(1).max(81);
const when = z
  .object({ field: name, in: z.array(z.string().min(1).max(100)).min(1).max(20) })
  .strict();
const word = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);

export const countedManifestSchema = z
  .object({
    as: word,
    when: when.optional(),
    at: path,
    once: name.optional(),
    kind: name.optional(),
    title: path.optional(),
    amount: name.optional(),
    better: path.optional(),
  })
  .strict();
export type CountedManifest = z.infer<typeof countedManifestSchema>;

export const tallyManifestSchema = z
  .object({
    of: name,
    in: when,
    from: name,
    until: name,
    by: name,
    ways: z.record(
      z.string().min(1).max(100),
      z.union([
        z.object({ counted: word, among: name.optional(), must: z.boolean().optional() }).strict(),
        z.object({ visits: z.literal(true) }).strict(),
        z.object({ added: z.literal(true) }).strict(),
      ]),
    ),
    target: name.optional(),
    added: z.object({ object: name, of: name, amount: name, date: name }).strict().optional(),
    board: z.object({ on: name, bands: when.optional() }).strict().optional(),
  })
  .strict();
export type TallyManifest = z.infer<typeof tallyManifestSchema>;

type Contract = (path: string, message: string) => void;

const own = (o: ObjectManifest, local: string): FieldManifest | undefined =>
  Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;

function checkWhen(
  of: string,
  object: ObjectManifest,
  w: { field: string; in: readonly string[] },
  at: string,
  contract: Contract,
): void {
  const field = own(object, w.field);
  if (field?.type !== "select") {
    contract(`${at}.field`, `"${w.field}" must be a select field of ${of}`);
    return;
  }
  const values = new Set((field.options ?? []).map((o) => o.value));
  for (const value of w.in) {
    if (!values.has(value)) contract(`${at}.in`, `"${value}" is not one of ${w.field}`);
  }
}

/** The person a record is about: one relation to a person, as `customer.field` names it. */
function checkPerson(name: string, object: ObjectManifest, at: string, contract: Contract): void {
  if (!object.customer) contract(at, `${name} must declare a customer: the person counted for`);
}

/** Reports problems with `objects.<name>.counted` and `objects.<name>.tally` through `contract`. */
export function checkObjectTally(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: Contract,
): void {
  if (object.counted) checkCounted(m, name, object, object.counted, contract);
  if (object.tally) checkTally(m, name, object, object.tally, contract);
}

function checkCounted(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  spec: CountedManifest,
  contract: Contract,
): void {
  const at = `objects.${name}.counted`;
  checkPerson(name, object, at, contract);
  /** The type a path ends at, on this object or one relation away, within this extension. */
  const typeAt = (key: string, declared: string): FieldManifest | undefined => {
    const [first = "", second, more] = declared.split(".");
    const field = own(object, first);
    if (second === undefined) return field;
    const local = field?.to?.startsWith(`${m.id}.`) ? field.to.slice(m.id.length + 1) : "";
    const next = Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
    if (more !== undefined || field?.type !== "relation" || field.many || !next) {
      contract(`${at}.${key}`, `"${declared}" must be at most one relation of ${name} away`);
      return undefined;
    }
    return own(next, second);
  };
  if (spec.when) checkWhen(name, object, spec.when, `${at}.when`, contract);
  const when = typeAt("at", spec.at)?.type;
  if (when !== "date" && when !== "datetime") {
    contract(`${at}.at`, `"${spec.at}" must reach a date or a time`);
  }
  for (const key of ["once", "kind"] as const) {
    const field = spec[key] === undefined ? undefined : own(object, spec[key]);
    if (spec[key] !== undefined && (field?.type !== "relation" || field.many)) {
      contract(`${at}.${key}`, `"${spec[key]}" must be a relation field (one record) of ${name}`);
    }
  }
  if (spec.title !== undefined && typeAt("title", spec.title)?.type !== "text") {
    contract(`${at}.title`, `"${spec.title}" must reach a text field`);
  }
  if (spec.amount !== undefined && own(object, spec.amount)?.type !== "number") {
    contract(`${at}.amount`, `"${spec.amount}" must be a number field of ${name}`);
  }
  if (spec.better !== undefined) {
    const values = (typeAt("better", spec.better)?.options ?? []).map((o) => o.value);
    if (
      !spec.amount ||
      values.length !== 2 ||
      !["higher", "lower"].every((v) => values.includes(v))
    )
      contract(`${at}.better`, "better goes with amount, and reaches a select of higher and lower");
  }
}

function checkTally(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  spec: TallyManifest,
  contract: Contract,
): void {
  const at = `objects.${name}.tally`;
  checkPerson(name, object, at, contract);
  checkWhen(name, object, spec.in, `${at}.in`, contract);
  const relation = own(object, spec.of);
  const local = relation?.to?.startsWith(`${m.id}.`) ? relation.to.slice(m.id.length + 1) : "";
  const target = Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (relation?.type !== "relation" || relation.many || !target) {
    contract(`${at}.of`, `"${spec.of}" must be a relation to one of this extension's objects`);
    return;
  }
  const typed = (key: string, field: string, type: FieldManifest["type"]) => {
    if (own(target, field)?.type !== type) {
      contract(`${at}.${key}`, `"${field}" must be a ${type} field of ${local}`);
    }
  };
  typed("from", spec.from, "date");
  typed("until", spec.until, "date");
  if (spec.target) typed("target", spec.target, "number");
  typed("by", spec.by, "select");
  const choices = new Set((own(target, spec.by)?.options ?? []).map((o) => o.value));
  for (const choice of choices) {
    if (!Object.hasOwn(spec.ways, choice)) {
      contract(`${at}.ways`, `ways says nothing about "${choice}", which ${spec.by} may hold`);
    }
  }
  for (const [choice, way] of Object.entries(spec.ways)) {
    if (!choices.has(choice)) {
      contract(`${at}.ways.${choice}`, `"${choice}" is not one of ${spec.by}`);
    }
    if ("added" in way && !spec.added) {
      contract(`${at}.ways.${choice}`, "What people add themselves needs tally.added");
    }
    if (!("counted" in way)) continue;
    if (way.must && !way.among) {
      contract(`${at}.ways.${choice}.must`, "must goes with among: the one it has to name");
    }
    const among = way.among
      ? (own(target, way.among) ?? fieldInPart(m, local, way.among))
      : undefined;
    if (way.among && among?.type !== "relation") {
      contract(`${at}.ways.${choice}.among`, `"${way.among}" must be a relation of ${local}`);
    }
  }
  if (spec.board) {
    typed("board.on", spec.board.on, "boolean");
    if (spec.board.bands) checkWhen(local, target, spec.board.bands, `${at}.board.bands`, contract);
    const asks = Object.values(m.objects).some(
      (o) => o.circle?.role === "pause" && o.circle.shows?.boards !== undefined,
    );
    if (!asks) {
      contract(`${at}.board`, "A board shows only who said yes: the circle needs shows.boards");
    }
  }
  const { added } = spec;
  if (!added) return;
  const rows = Object.hasOwn(m.objects, added.object) ? m.objects[added.object] : undefined;
  if (!rows) {
    contract(`${at}.added.object`, `"${added.object}" is not an object of this extension`);
    return;
  }
  checkPerson(added.object, rows, `${at}.added.object`, contract);
  const of = own(rows, added.of);
  if (of?.type !== "relation" || of.many || of.to !== relation.to) {
    contract(`${at}.added.of`, `"${added.of}" must be a relation to ${relation.to}`);
  }
  if (own(rows, added.amount)?.type !== "number") {
    contract(`${at}.added.amount`, `"${added.amount}" must be a number field of ${added.object}`);
  }
  if (own(rows, added.date)?.type !== "date") {
    contract(`${at}.added.date`, `"${added.date}" must be a date field of ${added.object}`);
  }
}
