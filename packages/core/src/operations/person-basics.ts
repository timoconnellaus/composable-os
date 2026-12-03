// Anyone's basics (stage 79 step 12, the owner's decisions of 2026-11-30): what a coach sees under
// Members. `person.find` looks anyone on file up by name or email; `person.basics` answers one
// person's name, email and primary phone (the owner, 2026-12-01), what they hold (each pass or
// membership: its state and the uses left, never a price) and their bookings, and their notes only
// when the caller looks after them.
//
// Every staff account may call both (they read every record anyway). A pack role reaches them
// only when one of its parts declares `people: "basics"` (Bookings' coach part, `PACK_ROLE_PEOPLE`
// in pack-roles.ts): this is the whole of what it reads of a Person. No phone, address, birthday,
// custom field, payment, order, agreement or history is ever in the answer; of their phones, the
// primary one only.
//
// What a person holds and their bookings are read generically, from the allowance behaviour
// (ADR 0493): every installed object that holds uses (a pass, a membership) and every object that
// spends one (a booking, an appointment), by their relation to the Person. No pack is named here.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { holderOf, spenderOf } from "../allowance/records.ts";
import { NotFoundError } from "../errors.ts";
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { runListQuery } from "../list.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { looksAfterPerson } from "../pack-role-looks-after.ts";
import { loadStaffRights } from "../pack-roles.ts";
import { visibleSource, visibleTable } from "../visibility/index.ts";
import { fromRow } from "./record.ts";

const DAY_MS = 86_400_000;
/** Bookings shown: what is coming up, and what was in the last month. */
const BOOKINGS_BACK_MS = 31 * DAY_MS;
const BOOKINGS_SHOWN = 20;
const NOTES_SHOWN = 20;

const found = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
});

export const personFind = defineOperation({
  name: "person.find",
  description:
    "Look people on file up by name or email: at most 20 live People whose name or an email " +
    "contains the text, with their name and email only. For a coach finding a member under " +
    "Members, or booking someone in. Read-only.",
  input: z.object({ query: z.string().trim().min(2).max(100) }),
  output: z.object({ items: z.array(found) }),
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(input, ctx) {
    const like = `%${input.query.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const rows = await (ctx.db as Kysely<CoreDatabase>)
      .selectFrom(visibleSource(ctx, "person"))
      .select(["id", "display_name", "primary_email"])
      .where((eb) =>
        eb.or([
          eb(sql`lower(display_name)`, "like", sql`${like} ESCAPE '\\'`),
          eb(sql`lower(emails)`, "like", sql`${like} ESCAPE '\\'`),
        ]),
      )
      .orderBy("display_name")
      .limit(20)
      .execute();
    return {
      items: rows.map((r) => ({
        id: r.id,
        name: r.display_name ?? null,
        email: r.primary_email ?? null,
      })),
    };
  },
});

const holding = z.object({
  object: z.string(),
  /** The kind of thing it is (`Membership`, `Pass`): its object's singular label. */
  kind: z.string(),
  id: z.string(),
  title: z.string().nullable(),
  state: z.string().nullable(),
  /** Uses that can be spent now in the current period; null when unlimited. */
  left: z.number().nullable(),
});

const booking = z.object({
  object: z.string(),
  kind: z.string(),
  id: z.string(),
  /** What it is a booking of (a class's title), else its own title. */
  title: z.string().nullable(),
  /** When it is (a class's start), ISO 8601, or null. */
  at: z.string().nullable(),
  state: z.string().nullable(),
});

const note = z.object({
  id: z.string(),
  at: z.string(),
  subject: z.string().nullable(),
  body: z.string().nullable(),
  author: z.string().nullable(),
});

const basicsOut = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  /** Their primary phone (the owner, 2026-12-01): to call a member about a class. */
  phone: z.string().nullable(),
  holds: z.array(holding),
  bookings: z.array(booking),
  /** The caller looks after them (a pack role's team, ADR 0889); always true for other staff. */
  looksAfter: z.boolean(),
  /** Notes about them the caller may read; null when the caller does not look after them. */
  notes: z.array(note).nullable(),
});
export type PersonBasics = z.infer<typeof basicsOut>;

const stateOf = (object: ObjectDefinition, values: Record<string, unknown>): string | null => {
  const field = object.states?.field;
  const value = field ? values[field] : null;
  return typeof value === "string" ? value : null;
};

/** Live records of `object` about the Person, newest first. */
async function about(ctx: HandlerContext, object: ObjectDefinition, relation: string, id: string) {
  const page = await runListQuery<{ id: string }>(ctx, object, {
    filter: { field: relation, op: "eq", value: id },
    sort: { field: "createdAt", direction: "desc" },
    limit: 100,
  });
  return page.rows.map((row) => fromRow(object, row as Record<string, unknown>));
}

export type Holding = z.infer<typeof holding>;

/**
 * What each of these People holds now (each pass or membership in a state it can be spent in),
 * keyed by person id, newest first: every installed object that holds uses, by its relation to
 * the Person. The search's people rows show it too (`search.global`), so it is read for many at
 * once: one list per holder object, never one per person.
 */
export async function holdingsOfPeople(
  ctx: HandlerContext,
  ids: readonly string[],
): Promise<Map<string, Holding[]>> {
  const out = new Map<string, Holding[]>();
  if (!ids.length) return out;
  for (const object of listObjects()) {
    const def = holderOf(object);
    if (!def) continue;
    const page = await runListQuery<{ id: string }>(ctx, object, {
      filter: { field: def.person, op: "in", value: [...ids] },
      sort: { field: "createdAt", direction: "desc" },
      limit: Math.min(100 * ids.length, 1000),
    });
    for (const row of page.rows) {
      const record = fromRow(object, row as Record<string, unknown>);
      const person = record.values[def.person];
      if (typeof person !== "string") continue;
      const state = stateOf(object, record.values);
      // Ended, used up or void: not something they hold now.
      if (def.live && (state === null || !def.live.includes(state))) continue;
      const left = record.values.left;
      out.set(person, [
        ...(out.get(person) ?? []),
        {
          object: object.name,
          kind: object.label,
          id: record.id,
          title: record.title,
          state,
          left: typeof left === "number" ? left : null,
        },
      ]);
    }
  }
  return out;
}

async function holdingsOf(ctx: HandlerContext, id: string): Promise<Holding[]> {
  return (await holdingsOfPeople(ctx, [id])).get(id) ?? [];
}

async function bookingsOf(ctx: HandlerContext, id: string): Promise<z.infer<typeof booking>[]> {
  const now = Date.parse(ctx.now);
  const out: z.infer<typeof booking>[] = [];
  for (const object of listObjects()) {
    const def = spenderOf(object);
    if (!def) continue;
    const records = await about(ctx, object, def.person, id);
    // Its time: a field of its own, or one relation away (a booking's class's start).
    const [via, field] = def.at?.includes(".") ? def.at.split(".") : [null, def.at ?? null];
    const related = new Map<string, { title: string | null; values: Record<string, unknown> }>();
    const relation = via ? object.fields.find((f) => f.name === via) : undefined;
    const target = relation?.options?.to
      ? listObjects().find((o) => o.name === relation.options?.to)
      : undefined;
    if (via && target) {
      const ids = [
        ...new Set(records.map((r) => r.values[via]).filter((v) => typeof v === "string")),
      ];
      if (ids.length) {
        const page = await runListQuery<{ id: string }>(ctx, target, {
          filter: { field: "id", op: "in", value: ids as string[] },
          limit: 200,
        });
        for (const row of page.rows) {
          const r = fromRow(target, row as Record<string, unknown>);
          related.set(r.id, { title: r.title, values: r.values });
        }
      }
    }
    for (const record of records) {
      const of = via ? related.get(String(record.values[via] ?? "")) : undefined;
      const raw = field ? (via ? of?.values[field] : record.values[field]) : null;
      const at = typeof raw === "string" ? raw : null;
      if (at && Date.parse(at) < now - BOOKINGS_BACK_MS) continue;
      out.push({
        object: object.name,
        kind: object.label,
        id: record.id,
        title: of?.title ?? record.title,
        at,
        state: stateOf(object, record.values),
      });
    }
  }
  // Soonest coming up first, then the most recent past.
  const upcoming = out
    .filter((b) => b.at === null || Date.parse(b.at) >= now)
    .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
  const past = out
    .filter((b) => b.at !== null && Date.parse(b.at) < now)
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  return [...upcoming, ...past].slice(0, BOOKINGS_SHOWN);
}

/**
 * Notes about the Person the caller may read, through the seam's note scope (`visibleTable`,
 * ADR 0830): never a sensitive one here, those open one by one with `note.open`.
 */
async function notesOf(ctx: HandlerContext, id: string): Promise<z.infer<typeof note>[]> {
  const rows = await (ctx.db as Kysely<CoreDatabase>)
    .selectFrom(visibleTable(ctx, "activity", "n"))
    // Its one Person (a note is about exactly one), a part of the note read through the seam.
    .innerJoin("core_activity_links as l", (join) =>
      join
        .onRef("l.activity_id", "=", "n.id")
        .on("l.object_type", "=", "person")
        .on("l.record_id", "=", id),
    )
    .leftJoin("core_user as u", "u.id", "n.author_user_id")
    .select(["n.id", "n.occurred_at", "n.subject", "n.body", "n.level", "u.name as author"])
    .where("n.type", "=", "note")
    .where("n.deleted_at", "is", null)
    .where("n.level", "!=", "sensitive")
    .where((eb) => eb.or([eb("n.private_to", "is", null), eb("n.private_to", "=", ctx.user.id)]))
    .orderBy("n.occurred_at", "desc")
    .limit(NOTES_SHOWN)
    .execute();
  const kept = rows.filter((r) => r.level === "coaches").map((r) => r.id);
  if (kept.length) ctx.auditRead?.({ notes: kept });
  return rows.map((r) => ({
    id: r.id,
    at: r.occurred_at,
    subject: r.subject ?? null,
    body: r.body ?? null,
    author: r.author ?? null,
  }));
}

export const personBasics = defineOperation({
  name: "person.basics",
  description:
    "One person's basics, as a coach sees them under Members: their name, email and primary " +
    "phone, what they " +
    "hold (each pass or membership with its state and the uses left, never a price), and their " +
    "bookings coming up and in the last month. Notes about them come only for the people the " +
    "caller looks after (null otherwise), never a sensitive one. Never their other phones, address, " +
    "payments, orders, agreements or history. Read-only.",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: basicsOut,
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const person = await ctx.db
      .selectFrom(visibleSource(ctx, "person"))
      .select(["id", "display_name", "primary_email", "primary_phone"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!person) throw new NotFoundError("person", input.id);
    const rights = await loadStaffRights(ctx.db, ctx.user.id);
    // A pack role: only the People its holder looks after (a part's team). Other staff: anyone.
    const limit = rights.packRole?.looksAfter;
    const looksAfter = !rights.packRole
      ? true
      : limit
        ? await looksAfterPerson(ctx.db, { ...limit, userId: ctx.user.id }, input.id)
        : false;
    const [holds, bookings, notes] = await Promise.all([
      holdingsOf(ctx, input.id),
      bookingsOf(ctx, input.id),
      looksAfter ? notesOf(ctx, input.id) : Promise.resolve(null),
    ]);
    return {
      id: person.id,
      name: person.display_name ?? null,
      email: person.primary_email ?? null,
      phone: person.primary_phone ?? null,
      holds,
      bookings,
      looksAfter,
      notes,
    };
  },
});

export const personBasicsOperations = [personFind, personBasics] as const;
