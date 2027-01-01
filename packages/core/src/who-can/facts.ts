// What the host knows about one person when it asks who something is for (stage 170, ADR 2300):
// whether they have been here, whether they are here now, the plans they are on, where they live,
// the proof they hold and their family. Read once each, and only as far as a rule asks.
//
// "Been here" is read from the records of objects that declare `joined` (a membership, a pass, a
// class attended), and counts every record of theirs that is them (`samePeople`, ADR 2303): the same
// address, mobile, or name and date of birth. A plan's subscription is one too, for the moment
// before its membership is written. Something bought in the shop is not: they never trained here.
import type { CoreDatabase } from "@composable-os/db";
import { foldPostcode } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { birthDateOf, businessDayAt } from "../ages/store.ts";
import { samePeople } from "../customers/accounts.ts";
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { viewColumnOf } from "../records/columns.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localDateStart, localParts, parseLocalDate } from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";

type Db = Kysely<CoreDatabase>;

/** Someone's past here. `last`: when they stopped, the latest; null while they are here. */
export interface Past {
  ever: boolean;
  here: boolean;
  last: string | null;
}

/** The states of a subscription that still gives what it sells. */
export const ON_PLAN_STATES = ["trialing", "active", "past_due", "unpaid", "paused"] as const;

interface JoinedRow {
  personId: string;
  /** They are here with it now. */
  live: boolean;
  /** When it stopped; null while it has not. */
  until: string | null;
  /** When it will stop, for one that is live and has an end. */
  ends: string | null;
  at: string;
  plan: string | null;
}

/** Every record of these people that means they have been here (`joined`, ADR 2300). */
async function joinedRows(db: Db, people: () => PeopleIds, now: string): Promise<JoinedRow[]> {
  const declared = listObjects().filter((object) => object.joined);
  return (await Promise.all(declared.map((object) => joinedOf(db, object, people(), now)))).flat();
}

/** Whether any of these people have been here: a record that means it, or a plan's subscription. */
export async function hasBeenHere(db: Db, people: readonly string[], now: string) {
  if (!people.length) return false;
  if ((await joinedRows(db, () => [...people], now)).length) return true;
  const plan = await db
    .selectFrom("core_subscription")
    .select("id")
    .where("holder_person_id", "in", [...people])
    .where("state", "not in", ["incomplete", "expired"])
    .limit(1)
    .executeTakeFirst();
  return plan !== undefined;
}

/** Whether someone had been here before a day (`YYYY-MM-DD`) of the business's (ADR 2473). */
export async function wasHereBefore(db: Db, personId: string, day: string, now: string) {
  const zone = (await loadGeneralSettings(db)).timezone || "UTC";
  const from = new Date(localDateStart(parseLocalDate(day) ?? localParts(now, zone), zone));
  const rows = await joinedRows(db, () => samePeople(db, personId), now);
  return rows.some((row) => Date.parse(row.at) < from.getTime());
}

type PeopleIds = ReturnType<typeof samePeople> | string[];

async function joinedOf(
  db: Db,
  object: ObjectDefinition,
  /** Null: everyone who is here with one now. */
  people: PeopleIds | null,
  now: string,
): Promise<JoinedRow[]> {
  const spec = object.joined;
  if (!spec) return [];
  const column = (name: string | undefined) => {
    const field = name ? object.fields.find((f) => f.name === name) : undefined;
    return field ? viewColumnOf(field) : null;
  };
  const person = column(spec.person);
  const state = column(object.states?.field);
  if (!person) return [];
  const until = column(spec.until);
  const plan = column(spec.plan);
  const orNull = (name: string | null) => (name ? sql.ref(name) : sql`NULL`);
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  let query = (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .select([
      "id",
      "created_at",
      sql<string>`${sql.ref(person)}`.as("person"),
      sql<string | null>`${orNull(state)}`.as("state"),
      sql<string | null>`${orNull(until)}`.as("until"),
      sql<string | null>`${orNull(plan)}`.as("plan"),
    ])
    .where(person, "is not", null);
  if (people) query = query.where(person, "in", people);
  else if (state && spec.live) query = query.where(state, "in", [...spec.live]);
  if (state && spec.states) query = query.where(state, "in", [...spec.states]);
  // Somebody's guest has not been here on their own account: they are still new (ADR 2411).
  const guest = object.guests?.place === "own" ? column(object.guests.mark) : null;
  if (guest) query = query.where(guest, "is", null);
  const unless = column(spec.unless);
  if (unless) query = query.where(sql<boolean>`${sql.ref(unless)} IS NOT TRUE`);
  const rows = (await query.execute()) as {
    id: string;
    person: string;
    created_at: string;
    state: string | null;
    until: string | null;
    plan: string | null;
  }[];
  const live = new Set(spec.live ?? []);
  // A pass with every use taken is over the day the last one was, whatever its expiry.
  const spent = new Map<string, string>();
  const holding = rows.filter((row) => row.state !== null && live.has(row.state));
  if (object.allowance?.kind === "holder" && holding.length) {
    const used = await db
      .selectFrom("core_allowance_period")
      .select(["record_id", "updated_at"])
      .where("object_type", "=", object.name)
      .where(
        "record_id",
        "in",
        holding.map((row) => row.id),
      )
      .where("per", "=", "total")
      .where("uses", "is not", null)
      .whereRef("used", ">=", "uses")
      .execute();
    for (const row of used) spent.set(row.record_id, row.updated_at);
  }
  return rows.map((row) => {
    const until = spent.get(row.id) ?? row.until;
    const over = until !== null && until <= now;
    return {
      personId: row.person,
      live: row.state !== null && live.has(row.state) && !over,
      until: over ? until : null,
      ends: over ? null : until,
      at: row.created_at,
      plan: row.plan,
    };
  });
}

/** Everyone who is here now, once for each thing they hold, with the plan it is of. */
export async function hereNow(
  db: Db,
  now: string,
): Promise<{ personId: string; plan: string | null }[]> {
  const declared = listObjects().filter((object) => object.joined);
  const [records, subscriptions] = await Promise.all([
    Promise.all(declared.map((object) => joinedOf(db, object, null, now))),
    db
      .selectFrom("core_subscription")
      .select(["holder_person_id", "plan_id"])
      .where("holder_person_id", "is not", null)
      .where("state", "in", [...ON_PLAN_STATES])
      .execute(),
  ]);
  return [
    ...records.flat().flatMap((r) => (r.live ? [{ personId: r.personId, plan: r.plan }] : [])),
    ...subscriptions.flatMap((r) =>
      r.holder_person_id ? [{ personId: r.holder_person_id, plan: r.plan_id }] : [],
    ),
  ];
}

/**
 * Which child of their family someone is, by when each started: 1 for the first. The family is
 * everyone with a parent in common; one counts while they are on a plan (`plans`; empty: any) that
 * is still running at `at`, so a child who is leaving is not counted from the day they have left. A
 * child of 18 whose link was not kept is out of it (ADR 2230), on the day of `at` too.
 * Somebody with no plan yet comes after everyone who has one.
 */
export async function childNumber(
  db: Db,
  personId: string,
  plans: readonly string[],
  at: string,
  now: string,
): Promise<number> {
  const open = (link: "mine" | "theirs") =>
    sql`${sql.ref(`${link}.ended_at`)} IS NULL AND core_person_link_open(${sql.ref(`${link}.dependant_id`)},
      ${sql.ref(`${link}.kept_at`)}, CAST(${at} AS timestamptz))`;
  const { rows } = await sql<{ id: string }>`SELECT DISTINCT theirs.dependant_id AS id
    FROM core_person_link mine
    JOIN core_person_link theirs ON theirs.guardian_id = mine.guardian_id AND ${open("theirs")}
    JOIN core_person p ON p.id = theirs.dependant_id AND p.deleted_at IS NULL
    WHERE mine.dependant_id = ${personId} AND ${open("mine")}`.execute(db);
  const children = rows.map((row) => row.id);
  if (!children.length) return 1;
  const started = new Map<string, string>();
  for (const row of await joinedRows(db, () => children, now)) {
    if (!row.live || !row.plan || (plans.length && !plans.includes(row.plan))) continue;
    if (row.ends !== null && row.ends <= at) continue;
    const first = started.get(row.personId);
    if (!first || row.at < first) started.set(row.personId, row.at);
  }
  const own = started.get(personId);
  const before = [...started].filter(
    ([id, from]) => id !== personId && (!own || from < own || (from === own && id < personId)),
  );
  return before.length + 1;
}

export class PersonFacts {
  private readonly db: Db;
  readonly personId: string;
  readonly now: string;
  private rows?: Promise<JoinedRow[]>;
  private day?: Promise<string>;
  private held?: Promise<Map<string, string>>;
  private sent?: Promise<Set<string>>;
  private code?: Promise<string | null>;
  private born?: Promise<string | null>;

  constructor(db: Db, personId: string, now: string) {
    this.db = db;
    this.personId = personId;
    this.now = now;
  }

  private joined(): Promise<JoinedRow[]> {
    this.rows ??= (async () => {
      const [records, subscriptions] = await Promise.all([
        joinedRows(this.db, () => samePeople(this.db, this.personId), this.now),
        this.db
          .selectFrom("core_subscription")
          .select(["holder_person_id", "state", "ended_at", "created_at", "plan_id"])
          .where("holder_person_id", "in", samePeople(this.db, this.personId))
          .where("state", "not in", ["incomplete", "expired"])
          .execute(),
      ]);
      return [
        ...records,
        ...subscriptions.map((row) => ({
          personId: row.holder_person_id ?? this.personId,
          live: (ON_PLAN_STATES as readonly string[]).includes(row.state),
          until: row.ended_at,
          ends: null,
          at: row.created_at,
          plan: row.plan_id,
        })),
      ];
    })();
    return this.rows;
  }

  async past(): Promise<Past> {
    const rows = await this.joined();
    const here = rows.some((row) => row.live);
    const ends = rows.map((row) => row.until ?? row.at).sort();
    return { ever: rows.length > 0, here, last: here ? null : (ends.at(-1) ?? null) };
  }

  /** The plans they are on now. */
  async plans(): Promise<Set<string>> {
    const rows = await this.joined();
    return new Set(rows.flatMap((row) => (row.live && row.plan ? [row.plan] : [])));
  }

  /** The business's own day. */
  today(): Promise<string> {
    this.day ??= businessDayAt(this.db, this.now);
    return this.day;
  }

  /** The kinds of proof they hold today, each with its last day. */
  proofs(): Promise<Map<string, string>> {
    this.held ??= (async () => {
      const rows = await this.db
        .selectFrom("core_person_proof")
        .select(["kind_id", "good_until"])
        .where("person_id", "=", this.personId)
        .where("state", "=", "approved")
        .where("good_until", ">=", await this.today())
        .execute();
      return new Map(rows.map((row) => [row.kind_id, String(row.good_until)]));
    })();
    return this.held;
  }

  /** The kinds of proof waiting for staff to check. */
  waiting(): Promise<Set<string>> {
    this.sent ??= this.db
      .selectFrom("core_person_proof")
      .select("kind_id")
      .where("person_id", "=", this.personId)
      .where("state", "=", "waiting")
      .execute()
      .then((rows) => new Set(rows.map((row) => row.kind_id)));
    return this.sent;
  }

  /** Where they live, as compared (`foldPostcode`); null when nobody gave it. */
  postcode(): Promise<string | null> {
    this.code ??= this.db
      .selectFrom("core_person_postcode")
      .select("postcode")
      .where("person_id", "=", this.personId)
      .executeTakeFirst()
      .then((row) => (row ? foldPostcode(row.postcode) : null));
    return this.code;
  }

  /** Their date of birth, for an offer with ages; null when none is held. */
  birthDate(): Promise<string | null> {
    this.born ??= birthDateOf(this.db, this.personId).then((held) => held?.birthDate ?? null);
    return this.born;
  }

  /**
   * Whether someone acts for them, or they act for someone, at `at` (now, unless said): a parent, or
   * a parent's child. A child of 18 is nobody's unless the link was kept (ADR 2230).
   */
  family(at: string = this.now): Promise<boolean> {
    const read = sql<{ one: number }>`SELECT 1 AS one FROM core_person_link l
      JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      WHERE l.ended_at IS NULL AND ${this.personId} IN (l.guardian_id, l.dependant_id)
        AND core_person_link_open(l.dependant_id, l.kept_at, CAST(${at} AS timestamptz)) LIMIT 1`
      .execute(this.db)
      .then(({ rows }) => rows.length > 0);
    return read;
  }
}

/** The moment `months` before `now`, on the same day of the month or its last. */
export function monthsBefore(now: string, months: number): string {
  const at = new Date(now);
  const day = at.getUTCDate();
  const first = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  first.setUTCHours(at.getUTCHours(), at.getUTCMinutes(), at.getUTCSeconds());
  return first.toISOString();
}
