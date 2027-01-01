// Who hears of a change (stage 188, ADR 2480): worked out from what people hold and have booked
// when it is sent, never from a list kept somewhere. Everyone who is here now (`joined`, ADR 2300),
// those on one plan, those whose home is one location, those booked in a class, or people picked.
//
// A child is never written to: their parents or guardians are, once each, whichever of their
// children it is about. For a class, the adult who comes with a child hears too, and a guest is
// written to by email alone (guests/told.ts).
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { adultField } from "../ages/adults.ts";
import { guardiansToAsk } from "../agreements/ask.ts";
import { peopleFacts } from "../agreements/due.ts";
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { guestsComing } from "../guests/told.ts";
import { homesOf, mainLocation } from "../locations/home.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { orgReader, type Reader, visibleSource } from "../visibility/index.ts";
import { hereNow } from "../who-can/facts.ts";

type Db = Kysely<CoreDatabase>;

/** The most people one notice goes to. */
export const NOTICE_MAX_PEOPLE = 20_000;
/** The most people picked by hand. */
export const NOTICE_MAX_PICKED = 500;

const id = z.string().min(1).max(64);
export const audienceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("everyone") }).strict(),
  z.object({ kind: z.literal("plan"), plan: id }).strict(),
  z.object({ kind: z.literal("location"), location: id }).strict(),
  z
    .object({
      kind: z.literal("booked"),
      object: z.string().min(1).max(120).describe("What was booked, from notice.options"),
      id: id.describe("The class, from notice.options"),
    })
    .strict(),
  z
    .object({ kind: z.literal("people"), people: z.array(id).min(1).max(NOTICE_MAX_PICKED) })
    .strict(),
]);
export type Audience = z.infer<typeof audienceSchema>;

/** One person to tell, and the child or guest it is about when it is not about them. */
export interface Hearer {
  personId: string;
  aboutId: string | null;
  /** They are a guest, coming by this visit: told by email only. */
  visitId?: string;
}

/** An object people book places on something with (a booking on a class). */
interface Booked {
  object: ObjectDefinition;
  on: string;
  person: string;
  /** The adult who comes with a child, where the object names one. */
  adult: string | null;
  /** Holds something for a guest's own place; null for an object nobody is brought to. */
  guest: string | null;
  state: string;
  live: readonly string[];
  /** Of what was booked. */
  thing: ObjectDefinition;
  starts: string;
  title: string;
}

/** The booking objects installed here, with where their person, time and title are. */
function bookedObjects(): Booked[] {
  return listObjects().flatMap((object) => {
    const { claims, calendarEntry: entry, allowance, states } = object;
    if (!claims || !entry || !states || allowance?.kind !== "spender") return [];
    const thing = listObjects().find((o) => o.name === claims.object);
    const starts = entry.starts.startsWith(`${claims.on}.`)
      ? entry.starts.slice(claims.on.length + 1)
      : null;
    const column = (on: ObjectDefinition | undefined, name: string | null) => {
      const field = on?.fields.find((f) => f.name === name);
      return field ? viewColumnOf(field) : null;
    };
    const found = {
      on: column(object, claims.on),
      person: column(object, allowance.person),
      state: column(object, states.field),
      starts: column(thing, starts),
      title: column(thing, thing?.titleField ?? null),
    };
    if (!thing || Object.values(found).some((c) => c === null)) return [];
    const { guests } = object;
    return [
      {
        object,
        thing,
        adult: column(object, adultField(object)?.adult ?? null),
        guest: guests?.place === "own" ? column(object, guests.mark) : null,
        live: [...claims.held, ...claims.confirmed],
        ...(found as Record<keyof typeof found, string>),
      },
    ];
  });
}

/** The classes to come that somebody is booked in, soonest first: what a notice can be about. */
export async function comingClasses(
  db: Db,
  now: string,
  limit = 100,
): Promise<{ object: string; id: string; title: string; startsAt: string; booked: number }[]> {
  const out = [];
  for (const b of bookedObjects()) {
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const rows = (await (db as Kysely<any>)
      .selectFrom(visibleSource(orgReader(db), b.object, "b"))
      .innerJoin(visibleSource(orgReader(db), b.thing, "t"), "t.id", `b.${b.on}`)
      .select([
        "t.id",
        sql<string>`${sql.ref(`t.${b.title}`)}`.as("title"),
        sql<string>`${sql.ref(`t.${b.starts}`)}`.as("startsAt"),
        sql<number>`COUNT(DISTINCT ${sql.ref(`b.${b.person}`)})`.as("booked"),
      ])
      .where(`b.${b.state}`, "in", [...b.live])
      .where(`b.${b.person}`, "is not", null)
      .where(`t.${b.starts}`, ">", now)
      .groupBy(["t.id", `t.${b.title}`, `t.${b.starts}`])
      .orderBy(`t.${b.starts}`)
      .limit(limit)
      .execute()) as { id: string; title: string; startsAt: string; booked: number }[];
    out.push(...rows.map((r) => ({ ...r, booked: Number(r.booked), object: b.object.name })));
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, limit);
}

/** Who has a place in one class, and the adults named to come with a child. Not a member's guests. */
async function bookedIn(db: Db, object: string, thing: string): Promise<string[]> {
  const b = bookedObjects().find((o) => o.object.name === object);
  if (!b) return [];
  const { guest, adult } = b;
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), b.object))
    .select([
      sql<string | null>`${sql.ref(b.person)}`.as("person"),
      (adult ? sql<string | null>`${sql.ref(adult)}` : sql<null>`NULL`).as("adult"),
    ])
    .where(b.on, "=", thing)
    .where(b.state, "in", [...b.live])
    .$if(guest !== null, (q) => q.where(guest as string, "is", null))
    .execute()) as { person: string | null; adult: string | null }[];
  return [...new Set(rows.flatMap((r) => [r.person, r.adult]).filter((p) => p !== null))];
}

/** Adds the guests coming to a class: each by email, or in their place who brings them. */
async function withGuests(
  db: Db,
  heard: Heard,
  audience: Extract<Audience, { kind: "booked" }>,
  now: string,
): Promise<Heard> {
  const b = bookedObjects().find((o) => o.object.name === audience.object);
  const guests = b?.guest ? await guestsComing(db, { object: b.thing.name, id: audience.id }) : [];
  if (!guests.length) return heard;
  const facts = await peopleFacts(
    db,
    guests.map((g) => g.personId),
    now,
  );
  const hearers = new Map(heard.hearers.map((h) => [h.personId, h]));
  for (const { personId, memberId, visitId, email } of guests) {
    const of = facts.get(personId);
    if (hearers.has(personId) || !of?.exists || of.inTrash) continue;
    if ((of.child || of.marked || !email) && memberId) {
      // Who brings them hears for themselves already, or for their first guest.
      for (const h of (await tellParents(db, [memberId], now)).hearers) {
        if (!hearers.has(h.personId)) hearers.set(h.personId, { ...h, aboutId: personId });
      }
    } else if (!of.child && !of.marked) {
      hearers.set(personId, { personId, aboutId: null, visitId });
    }
  }
  return { ...heard, hearers: [...hearers.values()] };
}

/** The people an audience names, before children become their parents. */
async function membersOf(db: Db, audience: Audience, now: string): Promise<string[]> {
  switch (audience.kind) {
    case "people":
      return audience.people;
    case "booked":
      return bookedIn(db, audience.object, audience.id);
    case "plan":
      return (await hereNow(db, now)).flatMap((h) =>
        h.plan === audience.plan ? [h.personId] : [],
      );
    default: {
      const here = [...new Set((await hereNow(db, now)).map((h) => h.personId))];
      if (audience.kind === "everyone") return here;
      const [homes, main] = await Promise.all([homesOf(db, here), mainLocation(db)]);
      return here.filter((p) => (homes.get(p)?.location ?? main) === audience.location);
    }
  }
}

/** Who is told, and the children nobody can be told for. */
export interface Heard {
  hearers: Hearer[];
  /** Children with no parent or guardian on file. */
  noParent: string[];
}

/** Who is told: each person once, a child's parents in their place, nobody in the Trash. */
export async function hearersOf(db: Db, audience: Audience, now: string): Promise<Heard> {
  const ids = [...new Set(await membersOf(db, audience, now))].slice(0, NOTICE_MAX_PEOPLE);
  const heard = await tellParents(db, ids, now);
  return audience.kind === "booked" ? withGuests(db, heard, audience, now) : heard;
}

/** Each person, or a child's parents or guardians in their place, once each. */
export async function tellParents(db: Db, ids: readonly string[], now: string): Promise<Heard> {
  const facts = new Map<string, { child: boolean }>();
  for (let i = 0; i < ids.length; i += 500) {
    for (const [person, f] of await peopleFacts(db, ids.slice(i, i + 500), now)) {
      if (f.exists && !f.inTrash) facts.set(person, { child: f.child || f.marked });
    }
  }
  const out = new Map<string, Hearer>();
  // Who hears for themselves first, so a parent who is a member is told as one.
  for (const person of ids) {
    if (facts.get(person)?.child === false) out.set(person, { personId: person, aboutId: null });
  }
  const noParent: string[] = [];
  for (const child of ids) {
    if (!facts.get(child)?.child) continue;
    const parents = await guardiansToAsk(db, child);
    if (!parents.length) noParent.push(child);
    for (const parent of parents) {
      if (!out.has(parent.personId)) {
        out.set(parent.personId, { personId: parent.personId, aboutId: child });
      }
    }
  }
  return { hearers: [...out.values()], noParent };
}

/** Names for people, as the caller may read them. */
export async function namesFor(
  reader: Reader,
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = await reader.db
    .selectFrom(visibleSource(reader, "person"))
    .select(["id", "display_name"])
    .where("id", "in", jsonList([...new Set(ids)]))
    .execute();
  return new Map(rows.map((r) => [String(r.id), String(r.display_name ?? "")]));
}
