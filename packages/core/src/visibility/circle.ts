// The circle scope (stage 149, ADR 2090): records people make for each other to read, at the
// visibility seam. One extension's objects make a circle, each with its part (`circle.role`, the
// SDK's circle.ts): the posts, the replies to them (comments, likes), the reports, the blocks, the
// pauses, the groups and who is in each. This file is the only place that decides who reads whose.
//
// A customer reads, beside their own records:
//   - a post that was not removed, made for everyone or in a group they are in, unless they
//     reported it, either of the two blocked the other, or the business's number of open reports
//     was reached;
//   - a reply to a post they read, by the same rules;
//   - a group they are in, or can join.
// And only while they take part: the business has the circle on (the business's own posts are read
// whatever that says), they hold a live plan or pass where it asks for one, and they are not a
// child (`isMinor`, the host's one answer). Nothing says who made a record: the maker's column is
// null on every row but the caller's own.
//
// Taking part needs reads (settings, plans, the child mark), and a scope is worked out without
// any. So the reads run first (`readyCircle`) and are kept against the reader; a source built for a
// reader that was not made ready shows the caller's own records and nobody else's. Whatever asks
// the seam in a new way is closed until it is made ready, never open by accident.
import type { CoreDatabase } from "@composable-os/db";
import type { CircleManifest } from "@composable-os/sdk";
import { type Kysely, type RawBuilder, type SqlBool, sql } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import type { Principal } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { extensionSettingValues } from "../records/windows.ts";
import { localParts } from "../time/local.ts";

type Role = CircleManifest["role"];
type Part<R extends Role> = Extract<CircleManifest, { role: R }>;
type When = { readonly field: string; readonly in: readonly string[] };

/** One object of a circle, with its declared part. */
interface Member<R extends Role> {
  readonly object: ObjectDefinition;
  readonly part: Part<R>;
}

/** An extension's circle, from the registry. */
export interface Circle {
  readonly extension: string;
  readonly post: Member<"post">;
  readonly replies: readonly Member<"reply">[];
  readonly report?: Member<"report"> | undefined;
  readonly block?: Member<"block"> | undefined;
  readonly pause?: Member<"pause"> | undefined;
  readonly group?: Member<"group"> | undefined;
  readonly member?: Member<"member"> | undefined;
}

/** Why a person does not take part. */
export type CircleRefusal = "age" | "no_plan";

/** Whether one person takes part in one circle now, and the settings its rules read. */
export interface CircleStanding {
  readonly circle: Circle;
  readonly personId: string;
  /** The business has it on. */
  readonly on: boolean;
  /** Null: they take part. */
  readonly refusal: CircleRefusal | null;
  /** Whether they hold a live plan or pass, whatever the business asks for. */
  readonly holdsPlan: boolean;
  /** Until then they read, and make nothing but reports and blocks. */
  readonly pausedUntil: string | null;
  readonly hideAfter: number;
  /** A boolean setting of the extension. */
  setting(name: string): boolean;
  /** The settings `rules.tell` names, for the extension's own tools. */
  readonly told: Readonly<Record<string, unknown>>;
}

/** The circle `object` is part of, or null. Throws when the registry holds half of one. */
export function circleOf(given: ObjectDefinition): Circle | null {
  const object = getObject(given.name) ?? given;
  const extension = object.extension;
  if (!object.circle || !extension) return null;
  const parts = listObjects().filter((o) => o.extension === extension && o.circle);
  const find = <R extends Role>(role: R): Member<R> | undefined => {
    const found = parts.find((o) => o.circle?.role === role);
    return found ? { object: found, part: found.circle as Part<R> } : undefined;
  };
  const post = find("post");
  if (!post) throw new Error(`${object.name}: a circle needs an object with the role post`);
  return {
    extension,
    post,
    replies: parts
      .filter((o) => o.circle?.role === "reply")
      .map((o) => ({ object: o, part: o.circle as Part<"reply"> })),
    report: find("report"),
    block: find("block"),
    pause: find("pause"),
    group: find("group"),
    member: find("member"),
  };
}

// --- Standing ------------------------------------------------------------------------------------

type Db = Kysely<CoreDatabase>;
interface CircleReader {
  readonly db: Db;
  readonly principal: Principal;
}

/** Kept against the reader of one call, so it is read once and never outlives the call. */
const ready = new WeakMap<object, Map<string, Promise<CircleStanding>>>();
const settled = new WeakMap<object, Map<string, CircleStanding>>();

/**
 * Reads whether the caller takes part in the circle `object` belongs to, once per reader. Until it
 * is called, a source for that reader holds the caller's own records alone. Null: no circle, or the
 * caller is not a customer (staff read every record; the public none).
 */
export async function readyCircle(
  reader: CircleReader,
  object: ObjectDefinition,
): Promise<CircleStanding | null> {
  const principal = reader.principal;
  if (principal.kind !== "customer") return null;
  const circle = circleOf(object);
  if (!circle) return null;
  const mine = ready.get(reader) ?? new Map<string, Promise<CircleStanding>>();
  ready.set(reader, mine);
  let standing = mine.get(circle.extension);
  if (!standing) {
    standing = loadStanding(reader.db, circle, principal.personId);
    mine.set(circle.extension, standing);
  }
  const loaded = await standing;
  const done = settled.get(reader) ?? new Map<string, CircleStanding>();
  done.set(circle.extension, loaded);
  settled.set(reader, done);
  return loaded;
}

/** The standing `readyCircle` read for this reader, or null when it was not asked. */
export function standingOf(reader: object, object: ObjectDefinition): CircleStanding | null {
  const extension = object.extension;
  return (extension && settled.get(reader)?.get(extension)) || null;
}

async function loadStanding(db: Db, circle: Circle, personId: string): Promise<CircleStanding> {
  const { rules } = circle.post.part;
  const [settings, facts, pausedUntil, plan] = await Promise.all([
    extensionSettingValues(db, circle.extension),
    personFacts(db, personId),
    pausedUntilOf(db, circle, personId),
    holdsPlan(db, personId),
  ]);
  const setting = (name: string) => settings[name] === true;
  let refusal: CircleRefusal | null = null;
  if (isMinor(facts)) refusal = "age";
  else if (!facts.exists || facts.inTrash) refusal = "no_plan";
  // Anything but a plain "no" asks for a plan: an unreadable setting never opens it to more people.
  else if (settings[rules.holders] !== false && !plan) refusal = "no_plan";
  const count = Number(settings[rules.hideAfter]);
  return {
    circle,
    personId,
    on: setting(rules.on),
    refusal,
    holdsPlan: plan,
    pausedUntil,
    hideAfter: Number.isFinite(count) && count >= 1 ? Math.floor(count) : 1,
    setting,
    told: Object.fromEntries((rules.tell ?? []).map((name) => [name, settings[name] ?? null])),
  };
}

/** Whether the person holds a live allowance now: a membership or a pass (ADR 0493), whoever sells it. */
export async function holdsPlan(db: Db, personId: string): Promise<boolean> {
  const rows = await db
    .selectFrom("core_allowance")
    .select(["valid_from", "valid_until", "from_date", "until_date", "zone"])
    .where("person_id", "=", personId)
    .where(sql<SqlBool>`live AND NOT trashed`)
    .execute();
  const now = new Date().toISOString();
  return rows.some((row) => {
    const today = localParts(now, row.zone).date;
    return (
      (!row.valid_from || row.valid_from <= now) &&
      (!row.from_date || row.from_date <= today) &&
      (!row.valid_until || row.valid_until > now) &&
      (!row.until_date || row.until_date >= today)
    );
  });
}

async function pausedUntilOf(db: Db, circle: Circle, personId: string): Promise<string | null> {
  const { pause } = circle;
  if (!pause) return null;
  const { rows } = await sql<{
    until: string | Date | null;
  }>`SELECT ${col(pause.object, pause.part.until)} AS until FROM ${table(pause.object)} WHERE ${mine(pause.object, personId)}`.execute(
    db,
  );
  const now = Date.now();
  const ends = rows
    .map((row) => (row.until ? new Date(row.until) : null))
    .filter((until): until is Date => until !== null && until.getTime() > now)
    .sort((a, b) => b.getTime() - a.getTime());
  return ends[0]?.toISOString() ?? null;
}

// --- What others' records a caller reads ----------------------------------------------------------

export const table = (object: ObjectDefinition) => sql.table(object.source);

/** A field's column, named with its object's own view: these predicates are nested. */
export function col(object: ObjectDefinition, field: string): RawBuilder<unknown> {
  const definition = object.fields.find((f) => f.name === field);
  const column = definition ? viewColumnOf(definition) : null;
  if (!column) throw new Error(`${object.name}: circle names "${field}", which has no column`);
  return sql`${sql.ref(`${object.source}.${column}`)}`;
}

export const idOf = (object: ObjectDefinition) => sql`${sql.ref(`${object.source}.id`)}`;
export const ownerOf = (object: ObjectDefinition) => col(object, object.customer?.field as string);
export const mine = (object: ObjectDefinition, personId: string) =>
  sql`${ownerOf(object)} = ${personId}`;

function holds(object: ObjectDefinition, when: When): RawBuilder<unknown> {
  return sql`${col(object, when.field)} IN (${sql.join(when.in.map((value) => sql`${value}`))})`;
}

const NOTHING = sql`1 = 0`;

/** Of a report's or a block's relations, the one that points at `target`. */
function pointsAt(object: ObjectDefinition, of: readonly string[], target: ObjectDefinition) {
  return of.find((name) => object.fields.find((f) => f.name === name)?.options?.to === target.name);
}

/**
 * Not blocked either way: neither the caller blocked the maker of the row, nor the maker the
 * caller. The business's own post has no maker, and nobody blocks it.
 */
function notBlocked(s: CircleStanding, on: ObjectDefinition): RawBuilder<unknown> | null {
  const { block } = s.circle;
  if (!block) return null;
  const who = col(block.object, block.part.who);
  const by = ownerOf(block.object);
  return sql`NOT EXISTS (SELECT 1 FROM ${table(block.object)} WHERE (${by} = ${s.personId} AND ${who} = ${ownerOf(on)}) OR (${who} = ${s.personId} AND ${by} = ${ownerOf(on)}))`;
}

/**
 * Not reported by the caller, ever, and with fewer open reports than the business's number.
 * `counted` false leaves the number out (the business's own posts).
 */
function notReported(
  s: CircleStanding,
  on: ObjectDefinition,
  always?: RawBuilder<unknown>,
): RawBuilder<unknown> | null {
  const { report } = s.circle;
  const field = report ? pointsAt(report.object, report.part.of, on) : undefined;
  if (!report || !field) return null;
  const about = sql`${col(report.object, field)} = ${idOf(on)}`;
  const byMe = sql`NOT EXISTS (SELECT 1 FROM ${table(report.object)} WHERE ${about} AND ${mine(report.object, s.personId)})`;
  const few = sql`(SELECT count(*) FROM ${table(report.object)} WHERE ${about} AND ${holds(report.object, report.part.open)}) < ${s.hideAfter}`;
  return always ? sql`${byMe} AND (${always} OR ${few})` : sql`${byMe} AND ${few}`;
}

const all = (parts: readonly (RawBuilder<unknown> | null)[]) => {
  const said = parts.filter((p): p is RawBuilder<unknown> => p !== null);
  return said.length ? sql`(${sql.join(said, sql` AND `)})` : sql`1 = 1`;
};

/** The groups the caller is in: everyone's, and those they are a live member of. */
function inGroup(s: CircleStanding): RawBuilder<unknown> {
  const { group, member } = s.circle;
  if (!group) return NOTHING;
  const everyone = holds(group.object, group.part.everyone);
  const joined = member
    ? sql`${idOf(group.object)} IN (SELECT ${col(member.object, member.part.of)} FROM ${table(member.object)} WHERE ${mine(member.object, s.personId)} AND ${holds(member.object, member.part.in)})`
    : NOTHING;
  return sql`${holds(group.object, group.part.when)} AND (${everyone} OR ${joined})`;
}

/** The posts of others the caller reads, as a predicate on the posts' own view. */
function postsWhere(s: CircleStanding): RawBuilder<unknown> {
  const { object, part } = s.circle.post;
  const always = part.rules.always ? holds(object, part.rules.always) : undefined;
  // Off, the business's own posts stay and nobody else's do.
  const on = s.on ? null : (always ?? NOTHING);
  // A post the business wrote for later is nobody else's until then.
  const begun = part.from
    ? sql`(${col(object, part.from)} IS NULL OR ${col(object, part.from)} <= now())`
    : null;
  const { group } = s.circle;
  const placed =
    part.group && group
      ? sql`(${col(object, part.group.field)} IS NULL OR ${col(object, part.group.field)} IN (SELECT ${idOf(group.object)} FROM ${table(group.object)} WHERE ${inGroup(s)}))`
      : null;
  return all([
    holds(object, part.when),
    begun,
    on,
    placed,
    notReported(s, object, always),
    notBlocked(s, object),
  ]);
}

/**
 * The replies of others that count and, where the object lists what others read, are read: on a
 * post the caller reads or made.
 */
function repliesWhere(s: CircleStanding, reply: Member<"reply">): RawBuilder<unknown> {
  const { object, part } = reply;
  if (!s.on || (part.on && !s.setting(part.on))) return NOTHING;
  const post = s.circle.post.object;
  return all([
    part.when ? holds(object, part.when) : null,
    sql`${col(object, part.to)} IN (SELECT ${idOf(post)} FROM ${table(post)} WHERE ${mine(post, s.personId)} OR ${postsWhere(s)})`,
    notReported(s, object),
    notBlocked(s, object),
  ]);
}

/**
 * The records of `object` that are not the caller's and that they read all the same, as a
 * predicate on its view. `standing` null (nobody asked `readyCircle` first), a person who does not
 * take part, or a part nobody reads of another's: none.
 */
export function circleWhere(
  given: ObjectDefinition,
  standing: CircleStanding | null,
): RawBuilder<unknown> {
  // The registry's own: what a caller may see of it (visibleObject) carries no circle.
  const object = getObject(given.name) ?? given;
  const part = object.circle;
  if (!standing || standing.refusal || !part) return NOTHING;
  switch (part.role) {
    case "post":
      return postsWhere(standing);
    case "reply":
      return part.read ? repliesWhere(standing, { object, part }) : NOTHING;
    case "group":
      return sql`(${sql`${holds(object, part.when)} AND ${holds(object, part.open)}`} OR (${inGroup(standing)}))`;
    default:
      return NOTHING;
  }
}

/** The view columns others read of a circle's record: `id` and its declared `read`. */
export function circleColumns(object: ObjectDefinition): ReadonlySet<string> {
  return new Set(circleFields(object).map((f) => viewColumnOf(f) as string));
}

export function circleFields(given: ObjectDefinition): readonly FieldDefinition[] {
  const object = getObject(given.name) ?? given;
  const part = object.circle;
  const read = part && "read" in part && part.read ? part.read : null;
  if (!read) return [];
  const names = new Set(["id", ...read]);
  return object.fields.filter((f) => names.has(f.name) && viewColumnOf(f));
}

// --- Counts --------------------------------------------------------------------------------------

export interface ReplyCount {
  /** How many the caller would read, or that count on a post they read. */
  count: number;
  /** Whether one of them is the caller's. */
  mine: boolean;
}

/**
 * For each of `ids` (posts the caller reads, or their own), how many of each kind of reply it has
 * and whether one is the caller's; staff count every live reply. A post they do not read is left
 * out, as a record that is not there.
 */
export async function countReplies(
  reader: CircleReader,
  object: ObjectDefinition,
  ids: readonly string[],
): Promise<Map<string, Record<string, ReplyCount>>> {
  const circle = circleOf(object);
  const out = new Map<string, Record<string, ReplyCount>>();
  if (!circle || object.name !== circle.post.object.name || !ids.length) return out;
  const standing = await readyCircle(reader, object);
  const staff = reader.principal.kind === "staff";
  if (!staff && !standing) return out;
  const me = standing?.personId ?? "";
  const post = circle.post.object;
  const reads = staff ? sql`1 = 1` : sql`(${mine(post, me)} OR ${circleWhere(post, standing)})`;
  const seen = await sql<{
    id: string;
  }>`SELECT ${idOf(post)} AS id FROM ${table(post)} WHERE ${idOf(post)} IN ${jsonList([...new Set(ids)])} AND ${reads}`.execute(
    reader.db,
  );
  const visible = seen.rows.map((row) => row.id);
  for (const id of visible) {
    out.set(
      id,
      Object.fromEntries(circle.replies.map((r) => [r.object.name, { count: 0, mine: false }])),
    );
  }
  if (!visible.length) return out;
  for (const reply of circle.replies) {
    const to = col(reply.object, reply.part.to);
    const own = staff ? sql`false` : mine(reply.object, me);
    // A child or someone whose plan ended still sees their own posts, never how others answered.
    const counted = staff
      ? sql`1 = 1`
      : standing && !standing.refusal
        ? repliesWhere(standing, reply)
        : NOTHING;
    const { rows } = await sql<{
      id: string;
      n: number | string;
      mine: boolean | null;
    }>`SELECT ${to} AS id, count(*) AS n, bool_or(${own}) AS mine FROM ${table(reply.object)} WHERE ${to} IN ${jsonList(visible)} AND ${counted} GROUP BY ${to}`.execute(
      reader.db,
    );
    for (const row of rows) {
      const counts = out.get(row.id);
      if (counts) counts[reply.object.name] = { count: Number(row.n), mine: row.mine === true };
    }
  }
  return out;
}

// --- Writes --------------------------------------------------------------------------------------

/** Fields of a circle's record the host writes: no caller's, no tool's. */
export function circleHostFields(object: ObjectDefinition): ReadonlySet<string> {
  const part = object.circle;
  const out = new Set<string>();
  if (!part) return out;
  if ("name" in part && part.name) out.add(part.name);
  if ("who" in part) out.add(part.who);
  return out;
}

const REFUSED: Record<CircleRefusal, string> = {
  age: "This isn't open to you yet",
  no_plan: "This is for people with a current plan or pass",
};

function refused(object: ObjectDefinition, message: string, reason: string): ForbiddenError {
  return new ForbiddenError(message, { object: object.name, reason });
}

/** Refuses anyone who does not take part, has it switched off, or was paused. */
function assertTakesPart(s: CircleStanding, object: ObjectDefinition, whilePaused: boolean): void {
  if (s.refusal) throw refused(object, REFUSED[s.refusal], s.refusal);
  if (!s.on) throw refused(object, "This is switched off", "off");
  if (s.pausedUntil && !whilePaused) {
    throw new ForbiddenError("You can't post or comment for now", {
      object: object.name,
      reason: "paused",
      until: s.pausedUntil,
    });
  }
}

/**
 * Judges a customer's new record of a circle, and gives what the host writes on it beside their
 * own values. The records it points to were already read as the caller (writes.ts), so a post they
 * cannot see is one they cannot answer, report or like.
 */
export async function circleCreate(
  reader: CircleReader,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const part = object.circle;
  const s = await readyCircle(reader, object);
  if (!part || !s) return {};
  switch (part.role) {
    case "post": {
      assertTakesPart(s, object, false);
      const group = part.group ? values[part.group.field] : undefined;
      if (group) await assertPostsIn(reader, s, String(group));
      else if (part.group?.everyone && !s.setting(part.group.everyone)) {
        throw refused(object, "Choose a group to post in", "everyone_off");
      }
      if (part.photos && !s.setting(part.photos.on) && part.photos.fields.some((f) => values[f])) {
        throw refused(object, "Photos are switched off here", "photos_off");
      }
      return { [part.name]: await shownName(reader.db, s.personId) };
    }
    case "reply":
      assertTakesPart(s, object, false);
      if (part.on && !s.setting(part.on)) throw refused(object, "This is switched off", "off");
      return part.name ? { [part.name]: await shownName(reader.db, s.personId) } : {};
    case "member":
      assertTakesPart(s, object, true);
      await assertJoins(reader, s, String(values[part.of] ?? ""));
      return {};
    case "report":
    case "block": {
      if (s.refusal) throw refused(object, REFUSED[s.refusal], s.refusal);
      const named = part.of.filter((name) => values[name] !== null && values[name] !== undefined);
      const field = named[0];
      if (named.length !== 1 || !field) {
        throw new ValidationError(`Name one of ${part.of.join(", ")}`, { field: part.of[0] });
      }
      const to = object.fields.find((f) => f.name === field)?.options?.to;
      const target = to ? getObject(to) : undefined;
      const id = String(values[field]);
      if (!target) throw new NotFoundError(to ?? field, id);
      const maker = await makerOf(reader.db, target, id);
      if (part.role === "report") return { [part.who]: maker };
      // The business's own posts have no maker: staff are never blocked.
      if (!maker) throw refused(object, "You can't block the business", "business");
      if (maker === s.personId) throw refused(object, "You can't block yourself", "self");
      return { [part.who]: maker, [part.name]: await shownName(reader.db, maker) };
    }
    case "pause":
      assertShown(s, object, part, values);
      return {};
    default:
      return {};
  }
}

/** A child is never shown to others (ADR 2160), so nobody turns that on for one. */
function assertShown(
  s: CircleStanding,
  object: ObjectDefinition,
  part: Part<"pause">,
  values: Record<string, unknown>,
): void {
  const on = Object.values(part.shows ?? {}).some((field) => values[field] === true);
  if (on && s.refusal === "age") throw refused(object, REFUSED.age, "age");
}

/**
 * A change to what others read of a record needs what making it does: a person who was paused, or
 * whose plan ended, does not change the words others see. What it answers, or the group it is in,
 * never changes. Going back into a group is joining it again. Anything else on their own record
 * (asking again about one that was removed) is theirs.
 */
export async function circleUpdate(
  reader: CircleReader,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  const part = object.circle;
  if (!part) return;
  const fixed =
    part.role === "post"
      ? part.group && [part.group.field]
      : part.role === "reply"
        ? [part.to]
        : part.role === "report" || part.role === "block" || part.role === "member"
          ? [part.of].flat()
          : undefined;
  const moved = fixed?.find((name) => Object.hasOwn(values, name));
  if (moved) {
    throw new ValidationError(`${object.name}.${moved} is set only when it is made`, {
      field: moved,
    });
  }
  if (part.role === "member" && part.in.in.includes(String(values[part.in.field] ?? ""))) {
    const s = await readyCircle(reader, object);
    if (!s) return;
    assertTakesPart(s, object, true);
    const { rows } = await sql<{
      to: string;
    }>`SELECT ${col(object, part.of)} AS to FROM ${table(object)} WHERE ${idOf(object)} = ${id}`.execute(
      reader.db,
    );
    return assertJoins(reader, s, rows[0]?.to ?? "");
  }
  if (part.role === "pause") {
    const s = await readyCircle(reader, object);
    if (s) assertShown(s, object, part, values);
    return;
  }
  if (!("read" in part) || !part.read) return;
  const read = new Set<string>(part.read);
  if (!Object.keys(values).some((name) => read.has(name))) return;
  const s = await readyCircle(reader, object);
  if (!s) return;
  assertTakesPart(s, object, false);
  if (part.role === "post" && part.photos && !s.setting(part.photos.on)) {
    if (part.photos.fields.some((f) => values[f])) {
      throw refused(object, "Photos are switched off here", "photos_off");
    }
  }
}

async function assertPostsIn(reader: CircleReader, s: CircleStanding, id: string): Promise<void> {
  const { group } = s.circle;
  if (!group) throw new NotFoundError("group", id);
  const { rows } = await sql<{
    posting: boolean | null;
  }>`SELECT ${col(group.object, group.part.posting)} AS posting FROM ${table(group.object)} WHERE ${idOf(group.object)} = ${id} AND ${inGroup(s)}`.execute(
    reader.db,
  );
  const row = rows[0];
  // A group they are not in is one that is not there, though they may see it to join it.
  if (!row) throw new NotFoundError(group.object.name, id);
  if (row.posting !== true) {
    throw refused(group.object, "Only the business posts in this group", "posts_off");
  }
}

async function assertJoins(reader: CircleReader, s: CircleStanding, id: string): Promise<void> {
  const { group } = s.circle;
  if (!group) throw new NotFoundError("group", id);
  const { rows } =
    await sql`SELECT 1 FROM ${table(group.object)} WHERE ${idOf(group.object)} = ${id} AND ${holds(group.object, group.part.when)} AND ${holds(group.object, group.part.open)}`.execute(
      reader.db,
    );
  if (!rows.length) throw new NotFoundError(group.object.name, id);
}

/** Who made a post or a comment; of a report, who made what it is about. */
async function makerOf(db: Db, object: ObjectDefinition, id: string): Promise<string | null> {
  const maker = object.circle?.role === "report" ? col(object, object.circle.who) : ownerOf(object);
  const { rows } = await sql<{
    who: string | null;
  }>`SELECT ${maker} AS who FROM ${table(object)} WHERE ${idOf(object)} = ${id}`.execute(db);
  if (!rows[0]) throw new NotFoundError(object.name, id);
  return rows[0].who;
}

/** What others are shown when a person's record holds no name to shorten. */
export const NO_NAME = "Someone";

/**
 * A person as others in a circle see them: the first name and the first letter of the last
 * ("Tom F"), never more. A record with only one name shows its first word; one with an address or
 * a number for a name shows neither.
 */
export function shortName(
  given: string | null,
  family: string | null,
  display: string | null,
): string {
  const words = (display ?? "").trim().split(/\s+/).filter(Boolean);
  const plain = (text: string) => text && !/[@\d]/.test(text);
  const first = given?.trim().split(/\s+/)[0] || words[0] || "";
  if (!plain(first)) return NO_NAME;
  const last = family?.trim() || (words.length > 1 ? (words.at(-1) as string) : "");
  const initial = plain(last) ? [...last][0] : undefined;
  return initial ? `${first} ${initial.toLocaleUpperCase()}` : first;
}

export async function shownName(db: Db, personId: string): Promise<string> {
  const row = await db
    .selectFrom("core_person")
    .select(["given_name", "family_name", "display_name"])
    .where("id", "=", personId)
    .executeTakeFirst();
  return shortName(row?.given_name ?? null, row?.family_name ?? null, row?.display_name ?? null);
}
