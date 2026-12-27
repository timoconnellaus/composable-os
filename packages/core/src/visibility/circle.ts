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
//   - a message in the chat of a group they are in, by the same rules (ADR 2190);
//   - a group they are in, or can join.
// And only while they take part: the business has the circle on (the business's own posts are read
// whatever that says), they hold a live plan or pass where it asks for one, and they are not a
// child (`isMinor`, the host's one answer). A parent added to a group for their child reads its
// chat on the child's plan, never on a child's own account. Nothing says who made a record: the maker's column is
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
import { dependantsSql, GUARDIAN_LINK } from "./guardians.ts";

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
  readonly message?: Member<"message"> | undefined;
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
  /** Their live dependants who hold a plan (or none is asked): whom they may be in a chat for. */
  readonly forPeople: readonly string[];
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
    message: find("message"),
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
  const [settings, facts, pausedUntil, plan, dependants] = await Promise.all([
    extensionSettingValues(db, circle.extension),
    personFacts(db, personId),
    pausedUntilOf(db, circle, personId),
    holdsPlan(db, personId),
    circle.message && circle.member?.part.for
      ? sql<{
          id: string;
        }>`SELECT p.id FROM core_person p WHERE p.id IN (${dependantsSql(personId)})`
          .execute(db)
          .then(({ rows }) => rows.map((row) => row.id))
      : [],
  ]);
  const setting = (name: string) => settings[name] === true;
  let refusal: CircleRefusal | null = null;
  if (isMinor(facts)) refusal = "age";
  else if (!facts.exists || facts.inTrash) refusal = "no_plan";
  // Anything but a plain "no" asks for a plan: an unreadable setting never opens it to more people.
  else if (settings[rules.holders] !== false && !plan) refusal = "no_plan";
  const forPeople: string[] = [];
  // A child, or someone in the Trash, stands in for nobody.
  if (refusal !== "age" && facts.exists && !facts.inTrash) {
    for (const id of dependants) {
      if (settings[rules.holders] === false || (await holdsPlan(db, id))) forPeople.push(id);
    }
  }
  const count = Number(settings[rules.hideAfter]);
  return {
    circle,
    personId,
    on: setting(rules.on),
    refusal,
    forPeople,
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

/**
 * The caller's live places in groups: their own while they take part themselves, and those they
 * hold for a child while the child's plan and the family link last (ADR 2190).
 */
function placesOf(s: CircleStanding): RawBuilder<unknown> {
  const { member } = s.circle;
  if (!member) return NOTHING;
  const own = s.refusal ? NOTHING : sql`1 = 1`;
  if (!member.part.for) return own;
  const children = col(member.object, member.part.for);
  // Any one of the children it names is enough: another's plan ending takes nobody out for them.
  const forChild = s.forPeople.length
    ? sql`EXISTS (SELECT 1 FROM jsonb_array_elements_text(${children}) AS child(id) WHERE child.id IN ${jsonList(s.forPeople)})`
    : NOTHING;
  return sql`((${children} IS NULL AND ${own}) OR ${forChild})`;
}

/** The groups the caller is in: everyone's, and those they are a live member of. */
function inGroup(s: CircleStanding): RawBuilder<unknown> {
  const { group, member } = s.circle;
  if (!group) return NOTHING;
  const everyone = s.refusal ? NOTHING : holds(group.object, group.part.everyone);
  const joined = member
    ? sql`${idOf(group.object)} IN (SELECT ${col(member.object, member.part.of)} FROM ${table(member.object)} WHERE ${mine(member.object, s.personId)} AND ${holds(member.object, member.part.in)} AND ${placesOf(s)})`
    : NOTHING;
  return sql`${holds(group.object, group.part.when)} AND (${everyone} OR ${joined})`;
}

/** Whether the caller may be in a chat at all: they take part, or a child of theirs does. */
export const mayChat = (s: CircleStanding): boolean =>
  s.refusal === null || (s.refusal === "no_plan" && s.forPeople.length > 0);

/** Whether the circle has chats and the business has them switched on. */
export const chatsOn = (s: CircleStanding): boolean =>
  s.circle.message !== undefined && s.setting(s.circle.message.part.on);

/** The groups whose chat the caller is in, as a predicate on the groups' view. */
function chatsWhere(s: CircleStanding): RawBuilder<unknown> {
  const { group } = s.circle;
  if (!group?.part.chat || !chatsOn(s) || !mayChat(s)) return NOTHING;
  return sql`${col(group.object, group.part.chat.on)} AND ${inGroup(s)}`;
}

/** The messages of others the caller reads, as a predicate on the messages' view. */
function messagesWhere(s: CircleStanding): RawBuilder<unknown> {
  const { message, group } = s.circle;
  if (!message || !group) return NOTHING;
  const { object, part } = message;
  return all([
    holds(object, part.when),
    sql`${col(object, part.to)} IN (SELECT ${idOf(group.object)} FROM ${table(group.object)} WHERE ${chatsWhere(s)})`,
    notReported(s, object, part.always ? holds(object, part.always) : undefined),
    notBlocked(s, object),
  ]);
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

/** What a reply answers: the circle's posts, or the messages in its chats. */
function answeredBy(circle: Circle, { object, part }: Member<"reply">) {
  const { message, post } = circle;
  const inChat = message !== undefined && pointsAt(object, [part.to], message.object) !== undefined;
  return { target: inChat ? message.object : post.object, inChat };
}

/**
 * The replies of others that count and, where the object lists what others read, are read: on a
 * post the caller reads or made.
 */
function repliesWhere(s: CircleStanding, reply: Member<"reply">): RawBuilder<unknown> {
  const { object, part } = reply;
  if (part.on && !s.setting(part.on)) return NOTHING;
  const { target, inChat } = answeredBy(s.circle, reply);
  if (inChat ? !mayChat(s) : !s.on || s.refusal) return NOTHING;
  return all([
    part.when ? holds(object, part.when) : null,
    sql`${col(object, part.to)} IN (SELECT ${idOf(target)} FROM ${table(target)} WHERE ${mine(target, s.personId)} OR ${inChat ? messagesWhere(s) : postsWhere(s)})`,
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
  if (!standing || !part) return NOTHING;
  switch (part.role) {
    case "post":
      return standing.refusal ? NOTHING : postsWhere(standing);
    case "message":
      return messagesWhere(standing);
    case "reply":
      return part.read ? repliesWhere(standing, { object, part }) : NOTHING;
    case "group":
      // Someone in a chat for their child alone reads that group and no other.
      if (standing.refusal) return sql`(${chatsWhere(standing)})`;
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
 * For each of `ids` (posts or messages the caller reads, or their own), how many of each kind of reply it has
 * and whether one is the caller's; staff count every live reply. A post they do not read is left
 * out, as a record that is not there.
 */
export async function countReplies(
  reader: CircleReader,
  given: ObjectDefinition,
  ids: readonly string[],
): Promise<Map<string, Record<string, ReplyCount>>> {
  const object = getObject(given.name) ?? given;
  const circle = circleOf(object);
  const out = new Map<string, Record<string, ReplyCount>>();
  const role = object.circle?.role;
  if (!circle || (role !== "post" && role !== "message") || !ids.length) return out;
  const replies = circle.replies.filter((r) => answeredBy(circle, r).target.name === object.name);
  const standing = await readyCircle(reader, object);
  const staff = reader.principal.kind === "staff";
  if (!staff && !standing) return out;
  const me = standing?.personId ?? "";
  const post = object;
  const reads = staff ? sql`1 = 1` : sql`(${mine(post, me)} OR ${circleWhere(post, standing)})`;
  const seen = await sql<{
    id: string;
  }>`SELECT ${idOf(post)} AS id FROM ${table(post)} WHERE ${idOf(post)} IN ${jsonList([...new Set(ids)])} AND ${reads}`.execute(
    reader.db,
  );
  const visible = seen.rows.map((row) => row.id);
  for (const id of visible) {
    out.set(id, Object.fromEntries(replies.map((r) => [r.object.name, { count: 0, mine: false }])));
  }
  if (!visible.length) return out;
  for (const reply of replies) {
    const to = col(reply.object, reply.part.to);
    const own = staff ? sql`false` : mine(reply.object, me);
    // A child or someone whose plan ended still sees their own posts, never how others answered.
    const counted = staff ? sql`1 = 1` : standing ? repliesWhere(standing, reply) : NOTHING;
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

/** One chat the caller is in. */
export interface ChatState {
  group: string;
  /** How many places are held in its group; null for a group everyone is in. */
  people: number | null;
  /** Whether anyone in its group is there for a child: a children's chat (ADR 2191). */
  children: boolean;
  /** Others' messages since the moment asked about. */
  unread: number;
  /** The newest message they read, their own included. */
  last: string | null;
}

/**
 * The chats the caller is in, with what is new in each since `since` (by group; none: all of it).
 * Empty for someone in none, or when chats are off.
 */
export async function chatStates(
  reader: CircleReader,
  object: ObjectDefinition,
  since: ReadonlyMap<string, string>,
): Promise<ChatState[]> {
  const s = await readyCircle(reader, object);
  const { message, group, member } = s?.circle ?? {};
  if (!s || !message || !group || !chatsOn(s) || !mayChat(s)) return [];
  const groups = await sql<{
    id: string;
    everyone: boolean;
  }>`SELECT ${idOf(group.object)} AS id, ${holds(group.object, group.part.everyone)} AS everyone FROM ${table(group.object)} WHERE ${chatsWhere(s)} LIMIT 100`.execute(
    reader.db,
  );
  if (!groups.rows.length) return [];
  const ids = groups.rows.map((row) => row.id);
  const to = col(message.object, message.part.to);
  const at = sql`${sql.ref(`${message.object.source}.created_at`)}`;
  const own = mine(message.object, s.personId);
  const seen = JSON.stringify(Object.fromEntries(since));
  const [said, places] = await Promise.all([
    sql<{
      id: string;
      last: string | null;
      unread: number | string;
    }>`SELECT ${to} AS id, (array_agg(${idOf(message.object)} ORDER BY ${at} DESC, ${idOf(message.object)} DESC))[1] AS last, count(*) FILTER (WHERE NOT ${holds(message.object, message.part.gone)} AND (${own}) IS NOT TRUE AND ${at} > coalesce(CAST(CAST(${seen} AS jsonb) ->> ${to} AS timestamptz), '-infinity')) AS unread FROM ${table(message.object)} WHERE ${to} IN ${jsonList(ids)} AND ((${own} AND ${holds(message.object, message.part.when)}) OR ${messagesWhere(s)}) GROUP BY ${to}`.execute(
      reader.db,
    ),
    member
      ? sql<{
          id: string;
          n: number | string;
          children: boolean | null;
        }>`SELECT ${col(member.object, member.part.of)} AS id, count(*) AS n, ${member.part.for ? sql`bool_or(${col(member.object, member.part.for)} IS NOT NULL)` : sql`false`} AS children FROM ${table(member.object)} WHERE ${col(member.object, member.part.of)} IN ${jsonList(ids)} AND ${holds(member.object, member.part.in)} GROUP BY 1`.execute(
          reader.db,
        )
      : { rows: [] },
  ]);
  const inChat = new Map(said.rows.map((row) => [row.id, row]));
  const inGroups = new Map(places.rows.map((row) => [row.id, row]));
  return groups.rows.map(({ id, everyone }) => ({
    group: id,
    people: everyone ? null : Number(inGroups.get(id)?.n ?? 0),
    children: inGroups.get(id)?.children === true,
    unread: Number(inChat.get(id)?.unread ?? 0),
    last: inChat.get(id)?.last ?? null,
  }));
}

/** Whether `person` reads this message now, asked exactly as their own app would ask. */
export async function readsMessage(
  db: Db,
  personId: string,
  object: ObjectDefinition,
  id: string,
): Promise<boolean> {
  const reader = { db, principal: { kind: "customer", personId, customerId: "" } as Principal };
  const s = await readyCircle(reader, object);
  if (!s || object.circle?.role !== "message") return false;
  const { rows } =
    await sql`SELECT 1 FROM ${table(object)} WHERE ${idOf(object)} = ${id} AND ${messagesWhere(s)}`.execute(
      db,
    );
  return rows.length > 0;
}

/**
 * What an alert of a new message says and who it may go to: the people of its group with the app on
 * a phone, but whoever wrote it. Which of them may read it is `readsMessage`'s to say.
 */
export async function chatAlertFor(
  db: Db,
  object: ObjectDefinition,
  id: string,
): Promise<{
  title: string;
  from: string;
  about: { object: string; id: string };
  candidates: string[];
} | null> {
  const { message, group, member } = circleOf(object) ?? {};
  if (!message || !group) return null;
  const { rows } = await sql<{
    from: string | null;
    by: string | null;
    chat: string;
    title: string | null;
    everyone: boolean;
  }>`SELECT ${col(object, message.part.name)} AS from, ${ownerOf(object)} AS by, ${idOf(group.object)} AS chat, ${col(group.object, group.object.titleField ?? "name")} AS title, ${holds(group.object, group.part.everyone)} AS everyone FROM ${table(object)} JOIN ${table(group.object)} ON ${idOf(group.object)} = ${col(object, message.part.to)} WHERE ${idOf(object)} = ${id}`.execute(
    db,
  );
  const said = rows[0];
  if (!said) return null;
  const places = member
    ? sql`SELECT ${ownerOf(member.object)} FROM ${table(member.object)} WHERE ${col(member.object, member.part.of)} = ${said.chat} AND ${holds(member.object, member.part.in)}`
    : sql`SELECT NULL`;
  const people = await sql<{
    id: string;
  }>`SELECT DISTINCT c.person_id AS id FROM core_push_device d JOIN core_device_session s ON s.id = d.session_id JOIN core_customer c ON c.id = s.customer_id AND c.status = 'active' WHERE c.person_id IS NOT NULL AND (${said.everyone} OR c.person_id IN (${places})) ORDER BY 1`.execute(
    db,
  );
  return {
    title: said.title ?? "Chat",
    from: said.from ?? NO_NAME,
    about: { object: group.object.name, id: said.chat },
    candidates: people.rows.map((row) => row.id).filter((person) => person !== said.by),
  };
}

/**
 * Who to put in a group for each person: themselves or, for a child, their parents and guardians
 * (never the child, and nobody who is a child too).
 */
export async function whoJoins(
  db: Db,
  people: readonly string[],
): Promise<{ person: string; child: boolean; join: string[] }[]> {
  const out: { person: string; child: boolean; join: string[] }[] = [];
  for (const person of new Set(people)) {
    const facts = await personFacts(db, person);
    if (!facts.exists || facts.inTrash) continue;
    if (!isMinor(facts)) {
      out.push({ person, child: false, join: [person] });
      continue;
    }
    const { rows } = await sql<{
      id: string;
    }>`SELECT l.guardian_id AS id FROM core_person_link l JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL WHERE l.dependant_id = ${person} AND l.kind = ${GUARDIAN_LINK} AND l.ended_at IS NULL ORDER BY l.guardian_id`.execute(
      db,
    );
    const join: string[] = [];
    for (const { id } of rows) if (!isMinor(await personFacts(db, id))) join.push(id);
    out.push({ person, child: true, join });
  }
  return out;
}

/** Refuses a child as a group's member, whoever puts them there: its chat is never theirs. */
export async function assertNoChildJoins(
  db: Db,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<void> {
  if (object.circle?.role !== "member") return;
  const field = object.customer?.field as string;
  const person = values[field];
  if (typeof person !== "string" || !person) return;
  if (isMinor(await personFacts(db, person))) {
    throw new ValidationError("Children aren't in groups. Add their parent or guardian instead.", {
      field,
      reason: "child",
    });
  }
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

/** As `assertTakesPart`, for a chat: its own switch, and a parent there for their child. */
function assertChats(s: CircleStanding, object: ObjectDefinition, whilePaused: boolean): void {
  if (s.refusal && !mayChat(s)) throw refused(object, REFUSED[s.refusal], s.refusal);
  if (!chatsOn(s)) throw refused(object, "Chats are switched off", "chats_off");
  if (s.pausedUntil && !whilePaused) {
    throw new ForbiddenError("You can't write for now", {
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
    case "message": {
      assertChats(s, object, false);
      const chat = String(values[part.to] ?? "");
      await assertWritesIn(reader, s, chat);
      const answers = part.answers ? values[part.answers] : undefined;
      if (answers) await assertSameChat(reader, object, part, String(answers), chat);
      return { [part.name]: await shownName(reader.db, s.personId) };
    }
    case "reply":
      if (answeredBy(s.circle, { object, part }).inChat) assertChats(s, object, false);
      else assertTakesPart(s, object, false);
      if (part.on && !s.setting(part.on)) throw refused(object, "This is switched off", "off");
      return part.name ? { [part.name]: await shownName(reader.db, s.personId) } : {};
    case "member":
      if (!chatsOn(s) || s.refusal) assertTakesPart(s, object, true);
      await assertJoins(reader, s, String(values[part.of] ?? ""));
      return {};
    case "report":
    case "block": {
      if (s.refusal && !mayChat(s)) throw refused(object, REFUSED[s.refusal], s.refusal);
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
 * (asking again about one that was removed) is theirs. `takenBack` when it takes their own message
 * back: the one change a customer's tool makes to read-only fields, and it only empties them.
 * `host` is what the host writes beside it.
 */
export async function circleUpdate(
  reader: CircleReader,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
): Promise<{ takenBack: boolean; host: Record<string, unknown> }> {
  const plain = { takenBack: false, host: {} };
  const part = object.circle;
  if (!part) return plain;
  const fixed =
    part.role === "post"
      ? part.group && [part.group.field]
      : part.role === "reply" || part.role === "message"
        ? [part.to, ...(part.role === "message" && part.answers ? [part.answers] : [])]
        : part.role === "report" || part.role === "block" || part.role === "member"
          ? [part.of, part.role === "member" && part.for ? part.for : []].flat()
          : undefined;
  const moved = fixed?.find((name) => Object.hasOwn(values, name));
  if (moved) {
    throw new ValidationError(`${object.name}.${moved} is set only when it is made`, {
      field: moved,
    });
  }
  if (part.role === "member" && part.in.in.includes(String(values[part.in.field] ?? ""))) {
    const s = await readyCircle(reader, object);
    if (!s) return plain;
    if (!chatsOn(s) || s.refusal) assertTakesPart(s, object, true);
    const { rows } = await sql<{
      to: string;
    }>`SELECT ${col(object, part.of)} AS to FROM ${table(object)} WHERE ${idOf(object)} = ${id}`.execute(
      reader.db,
    );
    await assertJoins(reader, s, rows[0]?.to ?? "");
    // Whoever joins again themselves is there for themselves, not for a child they came with before.
    return { takenBack: false, host: part.for ? { [part.for]: null } : {} };
  }
  if (part.role === "pause") {
    const s = await readyCircle(reader, object);
    if (s) assertShown(s, object, part, values);
    return plain;
  }
  if (!("read" in part) || !part.read) return plain;
  // Taking back their own message is theirs whether or not they are still in the chat.
  if (part.role === "message" && part.gone.in.includes(String(values[part.gone.field] ?? ""))) {
    await assertTakesBack(reader, object, part, id, values);
    return { takenBack: true, host: {} };
  }
  const read = new Set<string>(part.read);
  if (!Object.keys(values).some((name) => read.has(name))) return plain;
  const s = await readyCircle(reader, object);
  if (!s) return plain;
  (part.role === "message" ? assertChats : assertTakesPart)(s, object, false);
  if (part.role === "post" && part.photos && !s.setting(part.photos.on)) {
    if (part.photos.fields.some((f) => values[f])) {
      throw refused(object, "Photos are switched off here", "photos_off");
    }
  }
  return plain;
}

/** Taking a message back empties it, and only one others still read: not one that was removed. */
async function assertTakesBack(
  reader: CircleReader,
  object: ObjectDefinition,
  part: Part<"message">,
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  const kept = Object.keys(values).find(
    (name) => name !== part.gone.field && values[name] !== null,
  );
  if (kept) {
    throw new ValidationError("A message taken back keeps nothing", { field: kept });
  }
  const { rows } =
    await sql`SELECT 1 FROM ${table(object)} WHERE ${idOf(object)} = ${id} AND ${holds(object, part.when)}`.execute(
      reader.db,
    );
  if (!rows.length) throw refused(object, "This message was removed already", "removed");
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

/** The chat is one they are in, and its people write in it. */
async function assertWritesIn(reader: CircleReader, s: CircleStanding, id: string): Promise<void> {
  const { group } = s.circle;
  if (!group?.part.chat) throw new NotFoundError("group", id);
  const { rows } = await sql<{
    writing: boolean | null;
  }>`SELECT ${col(group.object, group.part.chat.writing)} AS writing FROM ${table(group.object)} WHERE ${idOf(group.object)} = ${id} AND ${chatsWhere(s)}`.execute(
    reader.db,
  );
  if (!rows[0]) throw new NotFoundError(group.object.name, id);
  if (rows[0].writing !== true) {
    throw refused(group.object, "Only the business writes in this chat", "writing_off");
  }
}

/** What a message answers was said in the same chat: read by the caller already (writes.ts). */
async function assertSameChat(
  reader: CircleReader,
  object: ObjectDefinition,
  part: Part<"message">,
  id: string,
  chat: string,
): Promise<void> {
  const { rows } =
    await sql`SELECT 1 FROM ${table(object)} WHERE ${idOf(object)} = ${id} AND ${col(object, part.to)} = ${chat}`.execute(
      reader.db,
    );
  if (!rows.length) throw new NotFoundError(object.name, id);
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
