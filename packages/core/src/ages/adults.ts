// An adult with a child (stage 167, ADRs 2270 to 2272), checked wherever someone books, right after
// their age (enforce.ts):
//
// - under the age set on what is booked (`ages.adult`), or else the business's own, somebody goes
//   with them: a person on file or a name (`agesOf.adult`). Who a customer may name on file is
//   themselves, or another adult linked to that child; anyone else is not found;
// - one adult brings so many children to one thing, counted over every booking of it;
// - where the adult needs a place, the child has theirs only while the adult has one. Whoever books
//   for a child and names themselves is given a record in the same batch (`as`), so the two places
//   are taken together or not at all, and it is given back with the last child's;
// - the business's own words are ticked before anyone books (`ages.tick`).
//
// The age counts on the day of the class, as every age does, so from the birthday on nobody is
// asked. What the reads here find is held at commit by a guard row (`core_limit_guard`, migration
// 2330): batches run one at a time, so another booking made meanwhile is counted, and the
// operation is run again for its words.
import type { CoreDatabase } from "@composable-os/db";
import type { AdultOfSpec, AgesSpec } from "@composable-os/sdk";
import { childFirstName } from "@composable-os/sdk/display";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { ConflictError, NotFoundError, OperationError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import { epochSeconds } from "../staffing/sql.ts";
import { instantSeconds } from "../time/local.ts";
import { GUARDIAN_LINK, isLiveDependant } from "../visibility/guardians.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { type AgeSettings, loadAgeSettings } from "./settings.ts";

type Db = Kysely<CoreDatabase>;
type Values = Record<string, unknown>;

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const whole = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

// --- The rule --------------------------------------------------------------------------------------

/** What holds for one thing: its own, and where it leaves one empty, the business's. */
export interface AdultRule {
  /** Under this age an adult is with them; null: at no age. */
  under: number | null;
  /** How many children one adult brings. */
  most: number;
  /** Whether the adult needs a place of their own. */
  place: boolean;
  /** The business's words, ticked before anyone books; null: none. */
  tick: string | null;
}

/** `own`: the thing's values by the names its declaration gives. */
export function adultRule(
  own: { under: unknown; most: unknown; place: unknown; tick: unknown },
  settings: Pick<AgeSettings, "adultUnder" | "adultMost" | "adultPlace">,
): AdultRule {
  const under = whole(own.under) ?? settings.adultUnder;
  const most = whole(own.most);
  return {
    under: under !== null && under > 0 ? under : null,
    most: most !== null && most > 0 ? most : settings.adultMost,
    place: (text(own.place) ?? settings.adultPlace) === "place",
    tick: text(own.tick),
  };
}

/** The rule of what a record is for, read a field at a time. */
export async function readAdultRule(
  db: Db,
  ages: AgesSpec,
  read: (field: string) => Promise<unknown>,
): Promise<AdultRule> {
  const { adult, tick } = ages;
  const [under, most, place, words] = await Promise.all([
    adult ? read(adult.under) : 0,
    adult ? read(adult.most) : null,
    adult ? read(adult.place) : null,
    tick ? read(tick) : null,
  ]);
  return adultRule({ under, most, place, tick: words }, await loadAgeSettings(db));
}

/** The rule of each of some records, read as the host: what they say is what the business published. */
export async function adultRulesOf(
  db: Db,
  object: ObjectDefinition,
  ids: readonly string[],
): Promise<Map<string, AdultRule>> {
  const { ages } = object;
  if (!ages || !ids.length) return new Map();
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where("id", "in", [...new Set(ids)])
    .execute()) as Values[];
  const settings = await loadAgeSettings(db);
  const value = (row: Values, name: string | undefined) => {
    const column = object.fields.find((f) => f.name === name)?.column;
    return column ? row[column] : null;
  };
  return new Map(
    rows.map((row) => [
      String(row.id),
      adultRule(
        {
          under: ages.adult ? value(row, ages.adult.under) : 0,
          most: value(row, ages.adult?.most),
          place: value(row, ages.adult?.place),
          tick: value(row, ages.tick),
        },
        settings,
      ),
    ]),
  );
}

// --- Who may be named ------------------------------------------------------------------------------

/** An adult who can be named for a child, as a screen offers them. */
export interface AdultChoice {
  personId: string;
  name: string;
  self: boolean;
}

/** What someone is called in a sentence: their given name, else the first word of their name. */
export async function firstNames(
  db: Db,
  personIds: readonly string[],
): Promise<Map<string, string>> {
  if (!personIds.length) return new Map();
  const rows = await db
    .selectFrom("core_person")
    .select(["id", "given_name", "display_name"])
    .where("id", "in", [...new Set(personIds)])
    .execute();
  return new Map(
    rows.map((row) => [
      row.id,
      childFirstName(row.given_name) ||
        childFirstName(row.display_name).split(" ")[0] ||
        "This person",
    ]),
  );
}

/** The adults linked to a child now: `caller` first. */
export async function adultsOf(
  db: Db,
  childId: string,
  caller: string | null,
): Promise<AdultChoice[]> {
  const { rows } = await sql<{
    id: string;
  }>`SELECT g.id AS id FROM core_person_link l JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL WHERE l.dependant_id = ${childId} AND l.kind = ${GUARDIAN_LINK} AND l.ended_at IS NULL AND core_person_link_open(l.dependant_id, l.kept_at, now()) ORDER BY g.display_name, g.id`.execute(
    db,
  );
  const names = await firstNames(
    db,
    rows.map((row) => row.id),
  );
  return rows
    .map((row) => ({
      personId: row.id,
      name: names.get(row.id) ?? "",
      self: row.id === caller,
    }))
    .sort((a, b) => Number(b.self) - Number(a.self));
}

/**
 * Refuses a customer's write that names somebody they may not: an adult is themselves or one linked
 * to that child. The seam leaves this one relation to the host (visibility/writes.ts), so it is
 * asked on every write that names one, whatever becomes of it.
 */
export async function assertAdultNamed(
  ctx: HandlerContext,
  object: ObjectDefinition,
  written: Values,
  after: Values,
): Promise<void> {
  const field = adultField(object);
  const caller = callerOf(ctx);
  if (!field || caller.kind === "staff") return;
  const named = text(written[field.adult]);
  if (!named) return;
  const child = text(after[field.person]);
  const own = caller.kind === "customer" && named === caller.personId;
  if (own || (child && (await isLiveDependant(ctx.db, named, child)))) return;
  // A booking moved to another time keeps who staff put on it.
  const moved =
    object.allowance?.kind === "spender" ? object.allowance.movedFrom?.field : undefined;
  const from = moved ? text(written[moved]) : null;
  if (from) {
    const { loadRecord } = await import("../operations/record-shape.ts");
    const old = await loadRecord(ctx, object, from);
    if (old && old.values[field.person] === child && old.values[field.adult] === named) return;
  }
  throw new NotFoundError("person", named);
}

/** An object's relation to the adult and to the child: its own (`agesOf.adult`), or a repeat's. */
export function adultField(object: ObjectDefinition): { adult: string; person: string } | null {
  if (object.agesOf?.adult) {
    return { adult: object.agesOf.adult.with, person: object.agesOf.person };
  }
  const { repeats } = object;
  const makes = repeats && object.extension && getObject(`${object.extension}.${repeats.makes}`);
  const adult = makes ? makes.agesOf?.adult?.with : undefined;
  return adult && repeats?.copies?.includes(adult) ? { adult, person: repeats.person } : null;
}

// --- The other records of one thing ----------------------------------------------------------------

interface Beside {
  from: string;
  where: string;
  values: unknown[];
  column: (field: string) => string;
}

/** The records in a counted state of the same thing (a class; a room at that time), in SQL. */
function beside(
  object: ObjectDefinition,
  spec: AdultOfSpec,
  of: Values,
  states: readonly string[],
  except: readonly string[],
): Beside | null {
  const table = objectTableOf(object.name);
  const column = (name: string) => {
    const field = object.fields.find((f) => f.name === name);
    const at = field && viewColumnOf(field);
    if (!at) throw new Error(`${object.name}.${name} has no column`);
    return `b.${at}`;
  };
  const same = text(of[spec.same]);
  const state = object.states?.field;
  if (!table || !same || !state || !states.length) return null;
  const where = [
    "b.deleted_at IS NULL",
    `${column(spec.same)} = ?`,
    `${column(state)} IN (${states.map(() => "?").join(", ")})`,
    `b.id NOT IN (${["", ...except].map(() => "?").join(", ")})`,
  ];
  const values: unknown[] = [same, ...states, "", ...except];
  if (spec.starts && spec.ends) {
    const starts = instantSeconds(of[spec.starts]);
    const ends = instantSeconds(of[spec.ends]);
    if (starts === null || ends === null) return null;
    where.push(
      `${epochSeconds(column(spec.starts))} < ? AND ${epochSeconds(column(spec.ends))} > ?`,
    );
    values.push(ends, starts);
  }
  return { from: `${table} b`, where: where.join(" AND "), values, column };
}

/** A record beside this one that an adult is with, or has a place by. */
interface BesideRow {
  id: string;
  person: string | null;
  state: string;
  as: boolean;
}

async function rowsBeside(
  ctx: HandlerContext,
  object: ObjectDefinition,
  spec: AdultOfSpec,
  b: Beside,
  more: string,
  values: readonly unknown[],
): Promise<BesideRow[]> {
  const person = b.column(object.agesOf?.person as string);
  const state = b.column(object.states?.field as string);
  const { rows } = await ctx.db.executeQuery<{
    id: string;
    person: string | null;
    state: string;
    as_adult: unknown;
  }>(
    CompiledQuery.raw(
      `SELECT b.id AS id, ${person} AS person, ${state} AS state, ${spec.as ? b.column(spec.as) : "NULL"} AS as_adult ` +
        `FROM ${b.from} WHERE ${b.where} AND ${more} ORDER BY b.created_at, b.id LIMIT 200`,
      [...b.values, ...values],
    ),
  );
  return rows.map((row) => ({
    id: row.id,
    person: row.person,
    state: row.state,
    as: row.as_adult === true || row.as_adult === 1,
  }));
}

/** A guard row: the batch fails when `others` (an SQL number) is `most` or more once it runs. */
const guard = (
  object: ObjectDefinition,
  id: string,
  most: number,
  others: string,
  values: readonly unknown[],
) =>
  CompiledQuery.raw(
    `INSERT INTO core_limit_guard (object_type, record_id, rule, most, others) SELECT ?, ?, ?, ?, ${others}`,
    [object.name, id, "with_adult", most, ...values],
  );

/** Which of the records `rows` are with this adult: the person, or the same name by one booker. */
function withAdult(object: ObjectDefinition, spec: AdultOfSpec, b: Beside, after: Values) {
  const adult = text(after[spec.with]);
  if (adult) return { where: `${b.column(spec.with)} = ?`, values: [adult] };
  const name = (text(after[spec.name]) ?? "").toLowerCase();
  const by = object.customer?.guardians?.madeBy;
  const maker = by ? text(after[by]) : null;
  return {
    where:
      `${b.column(spec.with)} IS NULL AND lower(${b.column(spec.name)}) = ?` +
      (by ? ` AND coalesce(${b.column(by)}, '') = ?` : ""),
    values: [name, ...(by ? [maker ?? ""] : [])],
  };
}

// --- What one batch does ---------------------------------------------------------------------------

/** Records giving their place up in the batch being planned, which a read still finds. */
const leavingNow = new WeakMap<object, Set<string>>();

function leaving(ctx: { write: object }): Set<string> {
  let ids = leavingNow.get(ctx.write);
  if (!ids) {
    ids = new Set();
    leavingNow.set(ctx.write, ids);
  }
  return ids;
}

const placeStates = (spec: AdultOfSpec) => spec.states.filter((state) => state !== spec.waits);

// --- The check -------------------------------------------------------------------------------------

/** One booking being judged, once its age has been. */
export interface AdultAsked {
  object: ObjectDefinition;
  id: string;
  /** The record as the write leaves it. */
  after: Values;
  by: Mover;
  rule: AdultRule;
  /** What is booked, as people know it. */
  title: string;
  /** How old they are that day and today, in years; null with no date of birth. */
  age: { thatDay: number; today: number } | null;
  /** The person asking is the one it is for. */
  self: boolean;
  name: string;
  /** The rules a person on the staff let them past. */
  past: ReadonlySet<string>;
  /** The next on a waitlist, moved in by the host: nobody is there to answer. */
  promoted: boolean;
  /** Ticks are asked: they are booking it, not only changing who comes. */
  ticks: boolean;
}

/** What the host sets on the record, and the adult it makes a place for in the same batch. */
export interface AdultOutcome {
  values: Values;
  place: string | null;
}

/** The record with nobody named, where nobody is needed. */
function unnamed(spec: AdultOfSpec | undefined, after: Values): Values {
  if (!spec) return {};
  return Object.fromEntries(
    [spec.with, spec.name].filter((f) => (after[f] ?? null) !== null).map((f) => [f, null]),
  );
}

export async function enforceAdult(ctx: HandlerContext, asked: AdultAsked): Promise<AdultOutcome> {
  const { object, after, rule, past, name, self } = asked;
  const { agesOf } = object;
  const spec = agesOf?.adult;
  const about = { personId: text(after[agesOf?.person ?? ""]), name, self, title: asked.title };
  if (agesOf?.tick && rule.tick && asked.ticks && !past.has("tick_needed")) {
    if (text(after[agesOf.tick]) !== rule.tick) {
      throw new ValidationError(`Tick “${rule.tick}” to carry on.`, {
        rule: "tick_needed",
        ...about,
        tick: rule.tick,
      });
    }
  }
  const { age } = asked;
  if (!spec || rule.under === null || age === null || age.thatDay >= rule.under) {
    return { values: age === null && rule.under !== null ? {} : unnamed(spec, after), place: null };
  }
  const caller = callerOf(ctx);
  const me = caller.kind === "customer" ? caller.personId : null;
  const child = about.personId as string;
  const details = {
    ...about,
    age: age.thatDay,
    today: age.today,
    under: rule.under,
    most: rule.most,
    place: rule.place,
  };
  const refuse = async (code: string, message: string, more: Values = {}): Promise<never> => {
    throw new ValidationError(message, {
      rule: code,
      ...details,
      adults: await adultsOf(ctx.db, child, me),
      ...more,
    });
  };
  const adult = text(after[spec.with]);
  const named = adult ? null : text(after[spec.name]);
  if (!adult && !named) {
    if (past.has("adult_needed")) return { values: {}, place: null };
    const same = age.thatDay === age.today;
    const old = self
      ? same
        ? `You are ${age.thatDay}.`
        : `You will be ${age.thatDay} that day.`
      : same
        ? `${name} is ${age.thatDay}.`
        : `${name} will be ${age.thatDay} that day.`;
    return refuse("adult_needed", `${old} An adult must be with ${self ? "you" : name}.`);
  }
  if (adult === child || (adult && isMinor(await personFacts(ctx.db, adult)))) {
    return refuse("adult_is_child", "The adult must be 18 or over. Choose someone else.");
  }
  const adultName = adult ? ((await firstNames(ctx.db, [adult])).get(adult) ?? "") : (named ?? "");
  const values: Values = adult ? { [spec.name]: adultName } : {};
  // One moved to another time gives its own place up in this batch.
  const moved =
    object.allowance?.kind === "spender" ? object.allowance.movedFrom?.field : undefined;
  const except = [
    asked.id,
    ...leaving(ctx),
    ...(moved && text(after[moved]) ? [text(after[moved]) as string] : []),
  ];
  const others = beside(object, spec, after, spec.states, except);
  if (!others) return { values, place: null };
  if (!past.has("adult_full")) {
    const theirs = withAdult(object, spec, others, after);
    const rows = await rowsBeside(ctx, object, spec, others, theirs.where, theirs.values);
    if (rows.length >= rule.most) {
      const mine = adult !== null && adult === me;
      return refuse(
        "adult_full",
        `One adult can bring ${rule.most}. ${mine ? "You've booked" : `${adultName} already has`} ${rows.length}.`,
        { adult: adultName, count: rows.length },
      );
    }
    if (!ctx.simulation) {
      ctx.write(
        guard(
          object,
          asked.id,
          rule.most,
          `count(*) FROM ${others.from} WHERE ${others.where} AND ${theirs.where}`,
          [...others.values, ...theirs.values],
        ),
      );
    }
  }
  if (!rule.place || past.has("adult_place")) return { values, place: null };
  if (spec.people) {
    if ((whole(after[spec.people]) ?? 1) >= 2) return { values, place: null };
    return refuse("adult_place", `${adultName} needs a place too. Book it for 2 people or more.`, {
      adult: adultName,
      together: false,
    });
  }
  if (!adult) {
    return refuse(
      "adult_place",
      "The adult needs a place too. Choose someone who can have one, or ask us.",
      { adult: adultName, together: false },
    );
  }
  const places = beside(object, spec, after, placeStates(spec), except) as Beside;
  const has = `${places.column(agesOf?.person as string)} = ?`;
  if ((await rowsBeside(ctx, object, spec, places, has, [adult])).length) {
    if (!ctx.simulation) {
      ctx.write(
        guard(
          object,
          asked.id,
          1,
          `CASE WHEN EXISTS (SELECT 1 FROM ${places.from} WHERE ${places.where} AND ${has}) THEN 0 ELSE 1 END`,
          [...places.values, adult],
        ),
      );
    }
    return { values, place: null };
  }
  const state = text(after[object.states?.field as string]);
  if (state === spec.waits || asked.promoted) {
    return refuse(
      "adult_place",
      `There isn't room for both ${name} and ${adultName}. Neither is booked.`,
      { adult: adultName, together: true },
    );
  }
  // Whose place the host may take with this one: the caller's own, whoever staff say, and for a
  // place every week, whoever set it.
  const by = object.customer?.guardians?.madeBy;
  const maker = by ? text(after[by]) : null;
  const may =
    caller.kind === "staff"
      ? asked.by !== "host" || maker === null || maker === adult
      : adult === me;
  if (!may) {
    return refuse(
      "adult_place",
      `${adultName} needs a place too, and books it first. Or choose yourself.`,
      { adult: adultName, together: false },
    );
  }
  return { values, place: adult };
}

// --- The adult's own record ------------------------------------------------------------------------

/** The record code, given by it: this module makes and moves records of the same object. */
interface RecordCode {
  create(values: Values, seamSet: ReadonlySet<string>): Promise<string>;
  update(id: string, values: Values): Promise<unknown>;
}

/**
 * Takes the adult's place with the child's, in its batch. A child moved to another time brings the
 * adult's record with them.
 */
export async function placeForAdult(
  ctx: HandlerContext,
  object: ObjectDefinition,
  after: Values,
  adult: string,
  code: RecordCode,
  /** What the host sets on it besides: its price and gear, on a paid class. */
  paid: Values = {},
): Promise<string> {
  const spec = object.agesOf?.adult as AdultOfSpec;
  const person = object.agesOf?.person as string;
  const state = object.states?.field as string;
  const by = object.customer?.guardians?.madeBy;
  const moved =
    object.allowance?.kind === "spender" ? object.allowance.movedFrom?.field : undefined;
  const gear = object.bringOf?.choices;
  const source = moved ? text(after[moved]) : null;
  const old = source ? await loneAdult(ctx, object, source) : null;
  const values: Values = {
    [person]: adult,
    [spec.same]: after[spec.same],
    [state]: after[state],
    [spec.as as string]: true,
    ...Object.fromEntries(
      (spec.copies ?? [])
        .filter((name) => (after[name] ?? null) !== null)
        .map((name) => [name, after[name]]),
    ),
    ...(by && text(after[by]) ? { [by]: after[by] } : {}),
    // Their own gear (ADR 2390): what their old place had when it moves with them, at the price agreed
    // and as it was paid for; else what was said with the child's.
    ...(moved && old?.person === adult
      ? { [moved]: old.id }
      : gear && spec.gear && after[spec.gear]
        ? { [gear]: after[spec.gear] }
        : {}),
    ...paid,
  };
  try {
    return await code.create(
      values,
      new Set([
        person,
        spec.as as string,
        ...(by ? [by] : []),
        ...(moved ? [moved] : []),
        ...(spec.copies ?? []),
        ...Object.keys(paid),
      ]),
    );
  } catch (error) {
    throw await aboutAdult(ctx, adult, error);
  }
}

/** An error of the adult's place: neither is booked, and it says whose place could not be had. */
export async function aboutAdult(
  ctx: HandlerContext,
  adult: string,
  error: unknown,
): Promise<unknown> {
  if (error instanceof OperationError && error.details && typeof error.details === "object") {
    const name = (await firstNames(ctx.db, [adult])).get(adult) ?? "";
    const details = { ...error.details, forAdult: { personId: adult, name } };
    const { rule, documents } = details as { rule?: unknown; documents?: { title: string }[] };
    // Whose signature is missing: theirs, not the child's.
    if (rule === "agreements_due" && documents) {
      const titles = documents.map((one) => one.title).join(", ");
      return new ValidationError(
        `${name} has something to agree to first: ${titles}. Neither is booked.`,
        details,
      );
    }
    Object.assign(error.details, details);
  }
  return error;
}

/** The adult's record made for the child's record `id`, when no other child is with them there. */
async function loneAdult(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<BesideRow | null> {
  const { loadRecord } = await import("../operations/record-shape.ts");
  const stored = await loadRecord(ctx, object, id);
  return stored ? loneAdultOf(ctx, object, id, stored.values) : null;
}

async function loneAdultOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  of: Values,
): Promise<BesideRow | null> {
  const spec = object.agesOf?.adult;
  const adult = spec ? text(of[spec.with]) : null;
  if (!spec?.as || !adult) return null;
  const except = [id, ...leaving(ctx)];
  const places = beside(object, spec, of, placeStates(spec), except);
  const children = beside(object, spec, of, spec.states, except);
  if (!places || !children) return null;
  const [own] = await rowsBeside(
    ctx,
    object,
    spec,
    places,
    `${places.column(object.agesOf?.person as string)} = ? AND ${places.column(spec.as)}`,
    [adult],
  );
  if (!own) return null;
  const left = await rowsBeside(ctx, object, spec, children, `${children.column(spec.with)} = ?`, [
    adult,
  ]);
  return left.length ? null : own;
}

/**
 * A child's place given up, or their adult changed: the place the host took for that adult goes
 * back too, once no other child is with them. `of` is the child's record as it was.
 */
export async function releaseAdult(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  of: Values,
  code: Pick<RecordCode, "update">,
): Promise<void> {
  const spec = object.agesOf?.adult;
  if (!spec?.as || !spec.release) return;
  const own = await loneAdultOf(ctx, object, id, of);
  // The child is with them no more, whatever a read still finds.
  leaving(ctx).add(id);
  if (own) await code.update(own.id, { [object.states?.field as string]: spec.release });
}

/**
 * A child's place given away by the clock (ADR 2331): the place the host took for their adult goes
 * the same way, once no other child is with them there. One already ticked in keeps it.
 */
export async function adultGoesWith(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  of: Values,
  moved: { from: string | null; to: string },
  code: Pick<RecordCode, "update">,
): Promise<void> {
  const own = await loneAdultOf(ctx, object, id, of);
  leaving(ctx).add(id);
  if (own && own.state === moved.from) {
    await code.update(own.id, { [object.states?.field as string]: moved.to });
  }
}

/** The adult whose own place goes back when this record leaves, by first name; null for nobody. */
export async function adultGoesToo(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  of: Values,
): Promise<{ id: string; personId: string; name: string } | null> {
  const own = await loneAdultOf(ctx, object, id, of);
  const personId = own?.person;
  if (!personId) return null;
  return { id: own.id, personId, name: (await firstNames(ctx.db, [personId])).get(personId) ?? "" };
}

/**
 * A record leaving the states that hold a place: noted for the rest of the batch, and refused while
 * a child is there with that adult, who needs the place. The host's own moves (a class called off)
 * are not refused.
 */
export async function adultLeaves(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Values,
  by: Mover,
  rule: () => Promise<AdultRule>,
): Promise<void> {
  const spec = object.agesOf?.adult;
  if (!spec) return;
  leaving(ctx).add(id);
  const person = text(before[object.agesOf?.person as string]);
  if (by === "host" || spec.people || !person) return;
  const children = beside(object, spec, before, spec.states, [...leaving(ctx)]);
  if (!children) return;
  const theirs = `${children.column(spec.with)} = ?`;
  const rows = await rowsBeside(ctx, object, spec, children, theirs, [person]);
  if (!rows.length) {
    // A child booked in with them a moment before is found when the batch runs.
    if (ctx.simulation || !(await rule()).place) return;
    ctx.write(
      guard(object, id, 1, `count(*) FROM ${children.from} WHERE ${children.where} AND ${theirs}`, [
        ...children.values,
        person,
      ]),
    );
    return;
  }
  if (!(await rule()).place) return;
  const names = await firstNames(
    ctx.db,
    rows.flatMap((row) => (row.person ? [row.person] : [])),
  );
  const with_ = rows.map((row) => ({
    id: row.id,
    personId: row.person,
    name: (row.person && names.get(row.person)) || "This person",
  }));
  const list = with_.map((c) => c.name).join(" and ");
  throw new ConflictError(
    `${list} ${with_.length === 1 ? "needs" : "need"} an adult there. Cancel ${list} too, or choose another adult first.`,
    { rule: "adult_has_children", children: with_ },
  );
}
