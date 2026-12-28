// The minute's step for linked doors (stage 190, ADR 2501): hear what happened at them, see whose
// way in may have changed, work those people out again and tell the doors what differs. One change of
// one person's own goes before one that touches everybody.
//
// With no door on and nobody told of, it is one read and no call. One step runs at a time
// (`core_door_link.busy_until`), and one that stops half way leaves everything due as it was.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { sha256Hex } from "@composable-os/db/digest";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { adminNotice } from "../agreements/copy.ts";
import type { EventSink } from "../automations/types.ts";
import type { GateFloor } from "../gate.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { chunk, jsonList } from "../records/common.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import {
  type CompanyDoor,
  type CompanyEvent,
  type DoorKeyRef,
  type DoorsLink,
  type DoorsTarget,
  type DoorTimes,
  doorsLink,
  doorsTarget,
} from "./link.ts";
import { AGAIN_HOURS } from "./list.ts";

type Db = Kysely<CoreDatabase>;

/** How long one step may work. The next minute goes on with what is left. */
const BUDGET_MS = 40_000;
/** Of that, for hearing what happened: after an outage there is much of it, and people to stop. */
const HEAR_MS = 10_000;
/** And this much more for whoever something of their own changed for. */
const FIRST_MS = 20_000;
/** One call to the lock company. */
const CALL_MS = 15_000;
/** A step that died holds the next ones up for no longer. */
const LEASE_MS = 120_000;
/** People worked out in one call, and calls at once. */
const PEOPLE = 5;
const AT_ONCE = 4;
/** The most pages of events read in one minute, and events taken in at once: a refused try is judged. */
const EVENT_PAGES = 20;
const EVENTS_AT_ONCE = 20;
/** Admins are told when a door has not been reached for this long. */
export const TELL_AFTER_MS = 15 * 60_000;

/** One person's list, worked out (`door.list.work`). */
export interface WorkedOut {
  person: string;
  /** Every card and code of theirs that has not been stopped. */
  keys: DoorKeyRef[];
  doors: DoorTimes[];
}

/** What the step calls: the operations, as the host. */
export interface DoorCalls {
  changes(input: { since: string | null }): Promise<{
    mark: string;
    everybody: boolean;
    people: string[];
  }>;
  work(input: { people: string[] }): Promise<{ entries: WorkedOut[] }>;
  happened(input: {
    connection: string;
    after: string | null;
    events: Awaited<ReturnType<DoorsLink["events"]>>["events"];
  }): Promise<unknown>;
}

export interface DoorsDueDeps {
  db: CrmDb;
  integrations?: IntegrationRuntime | undefined;
  clock?: (() => Date) | undefined;
  floor?: GateFloor | undefined;
  events?: EventSink | undefined;
  /** What the step's own time is counted by, in milliseconds. */
  tick?: (() => number) | undefined;
}

export interface DoorsDueResult {
  /** Null: there is no door on. */
  reached: boolean | null;
  heard: number;
  told: number;
  left: number;
}

const QUIET: DoorsDueResult = { reached: null, heard: 0, told: 0, left: 0 };

/** What was last told of someone: a mark of it, and the keys the connection holds a number for. */
interface Told {
  mark: string;
  keys: string[];
}

export const readTold = (told: string | null): Told =>
  told ? (JSON.parse(told) as Told) : { mark: "", keys: [] };

export async function doorsStep(deps: DoorsDueDeps, calls: DoorCalls): Promise<DoorsDueResult> {
  const db = deps.db.query;
  const clock = deps.clock ?? (() => new Date());
  const now = clock().toISOString();
  const { rows } = await sql<{ on: boolean }>`SELECT
    EXISTS (SELECT 1 FROM core_linked_door WHERE live)
      OR EXISTS (SELECT 1 FROM core_door_entry) AS on`.execute(db);
  if (!rows[0]?.on) return QUIET;
  const target = await doorsTarget(db);
  if (!target) {
    await notReachedSince(db, now, null);
    return { ...QUIET, reached: false };
  }
  if (!(await take(db, target, now))) return QUIET;
  try {
    return await run(deps, calls, target, clock);
  } finally {
    await db
      .updateTable("core_door_link")
      .set({ busy_until: null })
      .where("connection_id", "=", target.connectionId)
      .execute();
  }
}

/** Takes the step for this connection, unless another has it. */
async function take(db: Db, target: DoorsTarget, now: string): Promise<boolean> {
  const until = new Date(Date.parse(now) + LEASE_MS).toISOString();
  const { rows } = await sql`INSERT INTO core_door_link (connection_id, busy_until)
    VALUES (${target.connectionId}, ${until})
    ON CONFLICT (connection_id) DO UPDATE SET busy_until = excluded.busy_until
      WHERE core_door_link.busy_until IS NULL OR core_door_link.busy_until < ${now}
    RETURNING connection_id`.execute(db);
  return rows.length > 0;
}

async function run(
  deps: DoorsDueDeps,
  calls: DoorCalls,
  target: DoorsTarget,
  clock: () => Date,
): Promise<DoorsDueResult> {
  const db = deps.db.query;
  const now = clock().toISOString();
  const tick = deps.tick ?? Date.now;
  const began = tick();
  const link = inTime(doorsLink(deps.integrations, target));
  const row = await db
    .selectFrom("core_door_link")
    .selectAll()
    .where("connection_id", "=", target.connectionId)
    .executeTakeFirstOrThrow();

  let state: Awaited<ReturnType<DoorsLink["doors"]>>;
  try {
    state = await link.doors();
  } catch (error) {
    console.warn(`doors: not reached: ${wordsOf(error)}`);
    await notReachedSince(db, now, null);
    return { reached: false, heard: 0, told: 0, left: 0 };
  }
  await notReachedSince(db, now, state.doors);

  // What happened first: it was judged by what the doors knew until now. Whatever goes wrong with
  // it, the doors are still told who has been stopped.
  let heard = 0;
  try {
    const from = tick();
    heard = await hear(calls, link, target, row.events_after, () => tick() - from < HEAR_MS);
  } catch (error) {
    console.error(`doors: what happened is read again in a minute: ${wordsOf(error)}`);
  }

  // The time is read before the changes are, so nothing falls between two looks.
  const changed = await calls.changes({ since: row.looked_at });
  const waysOut = new Set(state.doors.filter((d) => d.out).map((d) => d.id));
  const setting = [changed.mark, ...[...waysOut].sort()].join(" ");
  const anew = state.mark !== row.mark;
  const everybody = anew || changed.everybody || setting !== row.setting;
  await deps.db.batch([
    ...(everybody
      ? [
          db
            .updateTable("core_door_entry")
            .set((eb) => ({ due_at: now, rev: eb("rev", "+", 1) }))
            // Told anew whatever it is; the keys the connection holds a number for are kept.
            .$if(anew, (q) =>
              q.set({
                told: sql<string>`CASE WHEN told IS NULL THEN NULL ELSE
                  CAST(jsonb_set(CAST(told AS jsonb), '{mark}', '""') AS text) END`,
              }),
            ),
        ]
      : []),
    ...(changed.people.length
      ? [
          db
            .updateTable("core_door_entry")
            .set((eb) => ({ due_at: now, first: 1, rev: eb("rev", "+", 1) }))
            .where("person_id", "in", jsonList(changed.people)),
        ]
      : []),
    db
      .updateTable("core_door_link")
      .set({ mark: state.mark, setting, looked_at: now })
      .where("connection_id", "=", target.connectionId),
  ]);

  const { told, reached } = await tellDue(db, calls, link, waysOut, now, () => tick() - began);
  await untold(db, now);
  const left = await db
    .selectFrom("core_door_entry")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("due_at", "<=", now)
    .executeTakeFirst();
  return { reached, heard, told, left: Number(left?.n ?? 0) };
}

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The same link, each call given up on after a while: one that hangs would take the whole step. */
function inTime(link: DoorsLink): DoorsLink {
  const limit =
    <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("The lock company took too long")), CALL_MS);
      });
      try {
        return await Promise.race([call(...args), late]);
      } finally {
        clearTimeout(timer);
      }
    };
  return {
    doors: limit(link.doors),
    keepKey: limit(link.keepKey),
    dropKey: limit(link.dropKey),
    put: limit(link.put),
    open: limit(link.open),
    events: limit(link.events),
  };
}

// --- What happened -------------------------------------------------------------------------------

/** One event as a lock company should send it. How many came in is left out when it is no count. */
const eventSchema = z.object({
  id: z.string().min(1).max(200),
  door: z.string().max(200),
  at: z.string().refine((at) => !Number.isNaN(Date.parse(at))),
  what: z.enum(["opened", "refused"]),
  person: z.string().max(200).nullable().catch(null),
  key: z.string().max(200).nullable().catch(null),
  ref: z.string().max(200).nullable().catch(null),
  people: z.number().int().min(0).nullable().catch(null),
});

/**
 * Takes in what happened since `after`, a few at a time while there is time. The place in the
 * company's list moves on only once a whole page is in: a page half taken is read again, and each
 * event is still taken once.
 */
async function hear(
  calls: DoorCalls,
  link: DoorsLink,
  target: DoorsTarget,
  from: string | null,
  time: () => boolean,
): Promise<number> {
  const connection = target.connectionId;
  let after = from;
  let heard = 0;
  for (let page = 0; page < EVENT_PAGES && time(); page++) {
    const next = await link.events({ after });
    if (!next.events.length && next.after === after) break;
    const events = next.events
      .flatMap((raw) => eventSchema.safeParse(raw).data ?? [])
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const bad = next.events.length - events.length;
    if (bad) console.error(`doors: ${bad} events left out: not as an event is`);
    for (const some of chunk(events, EVENTS_AT_ONCE)) {
      if (!time()) return heard;
      heard += await takeIn(calls, connection, after, some);
    }
    await calls.happened({ connection, after: next.after, events: [] });
    after = next.after;
    if (!next.events.length) break;
  }
  return heard;
}

/** Takes some events in, one by one when they can't be together, so that one bad one is only itself. */
async function takeIn(
  calls: DoorCalls,
  connection: string,
  after: string | null,
  events: CompanyEvent[],
): Promise<number> {
  try {
    await calls.happened({ connection, after, events });
    return events.length;
  } catch (error) {
    console.warn(`doors: events are taken one by one: ${wordsOf(error)}`);
  }
  // Whether it is the events at all: when nothing can be written, they wait for the next minute.
  await calls.happened({ connection, after, events: [] });
  let taken = 0;
  for (const event of events) {
    try {
      await calls.happened({ connection, after, events: [event] });
      taken++;
    } catch (error) {
      console.error(`doors: an event is left out: ${wordsOf(error)}`);
    }
  }
  return taken;
}

// --- Telling the doors ---------------------------------------------------------------------------

interface Due {
  person_id: string;
  rev: number;
  told: string | null;
}

/** How many people's entries were taken, and whose were not: the connection had a newer one. */
interface Sent {
  sent: number;
  older: string[];
}

/** Works out and tells everyone who is due, while there is time; whose own change it is, first. */
async function tellDue(
  db: Db,
  calls: DoorCalls,
  link: DoorsLink,
  waysOut: ReadonlySet<string>,
  now: string,
  spent: () => number,
): Promise<{ told: number; reached: boolean }> {
  let told = 0;
  const failed: string[] = [];
  const resent = new Set<string>();
  /** One of theirs did not get there: they wait for the next minute, behind the others. */
  const fail = async (person: string, why: string) => {
    console.error(`doors: not told of ${person}: ${why}`);
    failed.push(person);
    await db
      .updateTable("core_door_entry")
      .set({ first: 0, failed_at: sql<string>`coalesce(failed_at, ${now})` })
      .where("person_id", "=", person)
      .execute();
  };
  const go = async (due: readonly Due[]) => {
    const { sent, older } = await tellSome(db, calls, link, waysOut, due, now);
    told += sent;
    for (const person of older) {
      if (resent.has(person)) await fail(person, "the connection has a newer entry again");
      resent.add(person);
    }
  };
  for (;;) {
    const late = spent() >= BUDGET_MS;
    if (spent() >= BUDGET_MS + FIRST_MS) break;
    const due = await db
      .selectFrom("core_door_entry")
      .select(["person_id", "rev", "told"])
      .where("due_at", "<=", now)
      .where("person_id", "not in", jsonList(failed))
      .$if(late, (q) => q.where("first", "=", 1))
      .orderBy("first", "desc")
      // Someone it has failed for waits behind the others.
      .orderBy(sql`failed_at IS NOT NULL`)
      .orderBy("due_at")
      .orderBy("person_id")
      .limit(PEOPLE * AT_ONCE)
      .execute();
    if (!due.length) break;
    try {
      await go(due);
      continue;
    } catch (error) {
      console.warn(`doors: people are told one by one: ${wordsOf(error)}`);
    }
    // The company itself may have gone quiet: then it is nobody's own failure.
    try {
      await link.doors();
    } catch {
      await notReachedSince(db, now, null);
      return { told, reached: false };
    }
    // One person nothing can be said of holds nobody else up.
    for (const one of due) {
      if (spent() >= BUDGET_MS + FIRST_MS) break;
      try {
        await go([one]);
      } catch (error) {
        await fail(one.person_id, wordsOf(error));
      }
    }
  }
  return { told, reached: true };
}

async function tellSome(
  db: Db,
  calls: DoorCalls,
  link: DoorsLink,
  waysOut: ReadonlySet<string>,
  due: readonly Due[],
  now: string,
): Promise<Sent> {
  const answers = await Promise.all(
    chunk(due, PEOPLE).map((some) => calls.work({ people: some.map((d) => d.person_id) })),
  );
  const worked = new Map(
    answers.flatMap(({ entries }) =>
      entries.map((e) => [
        e.person,
        // A door the company says is only a way out: nobody is given entry to it.
        { ...e, doors: e.doors.filter((d) => !waysOut.has(d.door)) },
      ]),
    ),
  );
  return tell(db, link, due, worked, now);
}

/** Sends what differs, forgets the numbers of keys that are no more, and says when to look again. */
async function tell(
  db: Db,
  link: DoorsLink,
  due: readonly Due[],
  worked: ReadonlyMap<string, WorkedOut>,
  now: string,
): Promise<Sent> {
  const plans = await Promise.all(
    due.map(async (row) => {
      const entry = worked.get(row.person_id) ?? { person: row.person_id, keys: [], doors: [] };
      const before = readTold(row.told);
      const mark = entry.keys.length
        ? await sha256Hex(JSON.stringify([entry.keys, entry.doors]))
        : "";
      const keys = entry.keys.map((k) => k.id);
      return { row, entry, before, mark, keys, gone: before.keys.filter((k) => !keys.includes(k)) };
    }),
  );
  const send = plans.filter((p) => p.mark !== p.before.mark || !p.keys.length);
  const older = new Map<string, number>();
  if (send.length) {
    const answer = await link.put(
      send.map(({ row, entry }) => ({
        person: row.person_id,
        rev: Number(row.rev),
        keys: entry.keys,
        // With no card and no code there is nothing to open a door with.
        doors: entry.keys.length ? entry.doors : [],
      })),
    );
    for (const { person, rev } of answer.older) older.set(person, rev);
    const sent = send.filter((p) => !older.has(p.row.person_id)).flatMap((p) => p.keys);
    await noteMissing(db, now, sent, answer.missing);
  }
  // One that is someone else's now (two people merged) is still in use.
  const gone = plans.flatMap((p) => p.gone);
  const used = gone.length
    ? await db
        .selectFrom("core_door_key")
        .select("id")
        .where("id", "in", jsonList(gone))
        .where("stopped_at", "is", null)
        .execute()
    : [];
  for (const id of gone) if (!used.some((key) => key.id === id)) await link.dropKey({ id });
  const again = new Date(Date.parse(now) + AGAIN_HOURS * 3_600_000).toISOString();
  for (const { row, mark, keys } of plans) {
    const person_id = row.person_id;
    const rev = Number(row.rev);
    const newer = older.get(person_id);
    if (newer !== undefined) {
      // The connection counts further than we do (a database put back): go on from its count. They
      // are still due, so they are sent again now.
      console.warn(`doors: ${person_id} is sent again, after a newer entry`);
      await db
        .updateTable("core_door_entry")
        .set({ rev: sql<number>`greatest(rev, ${newer}) + 1` })
        .where("person_id", "=", person_id)
        .execute();
      continue;
    }
    // Changed again meanwhile: it is still due, and is sent again.
    if (keys.length) {
      await db
        .updateTable("core_door_entry")
        .set({
          due_at: again,
          first: 0,
          told: JSON.stringify({ mark, keys }),
          told_at: now,
          failed_at: null,
        })
        .where("person_id", "=", person_id)
        .where("rev", "=", rev)
        .execute();
    } else {
      await db
        .deleteFrom("core_door_entry")
        .where("person_id", "=", person_id)
        .where("rev", "=", rev)
        .execute();
    }
  }
  return { sent: send.length - older.size, older: [...older.keys()] };
}

/** Keeps which keys the connection has no number for: staff see that they open nothing. */
async function noteMissing(
  db: Db,
  now: string,
  sent: readonly string[],
  missing: readonly string[],
): Promise<void> {
  if (missing.length) {
    const { numUpdatedRows } = await db
      .updateTable("core_door_key")
      .set({ missing_at: now })
      .where("id", "in", jsonList(missing))
      .where("missing_at", "is", null)
      .executeTakeFirst();
    if (numUpdatedRows) {
      console.error("doors: no number is held for", missing.join(", "));
      await adminNotice(db, now, {
        title: "Some cards or codes don't open doors",
        body:
          "The lock company's connection has no number for them. Each one is marked on its person's page. " +
          "Stop the card there and give it out again. People get a new code when they next open theirs.",
        dedupeKey: `door.missing:${now.slice(0, 10)}`,
      });
    }
  }
  const held = sent.filter((id) => !missing.includes(id));
  if (!held.length) return;
  await db
    .updateTable("core_door_key")
    .set({ missing_at: null })
    .where("id", "in", jsonList(held))
    .where("missing_at", "is not", null)
    .execute();
}

/** Tells admins, once, when the doors could not be told of somebody for a while. */
async function untold(db: Db, now: string): Promise<void> {
  const rows = await db
    .selectFrom("core_door_entry as e")
    .leftJoin(visibleSource(orgReader(db), "person", "p"), "p.id", "e.person_id")
    .select(["e.failed_at", "p.display_name"])
    .where("e.failed_at", "<=", new Date(Date.parse(now) - TELL_AFTER_MS).toISOString())
    .orderBy("e.failed_at")
    .orderBy("e.person_id")
    .execute();
  const [first] = rows;
  if (!first) return;
  const who = rows.length === 1 ? (first.display_name ?? "one person") : `${rows.length} people`;
  await adminNotice(db, now, {
    title: `The doors can't be told about ${who}`,
    body:
      "Their cards and codes still work as they did 15 minutes ago or more, even for someone stopped since " +
      "then. Everyone else is up to date. If someone must not get in, stop their cards on their page.",
    dedupeKey: `door.untold:${first.failed_at}`,
  });
}

/**
 * Notes which doors can't be reached and since when, and tells admins once for each time it lasts.
 * `doors` null: the lock company itself did not answer.
 */
async function notReachedSince(
  db: Db,
  now: string,
  doors: readonly CompanyDoor[] | null,
): Promise<void> {
  const rows = await db
    .selectFrom("core_linked_door as d")
    .innerJoin("core_location as l", "l.id", "d.location_id")
    .select(["d.id", "d.name", "d.provider_door", "d.unreached_since", "d.told_at"])
    .select("l.name as place")
    .where("d.live", "=", 1)
    .execute();
  for (const row of rows) {
    const reached = doors?.find((d) => d.id === row.provider_door)?.reached ?? false;
    if (reached && row.unreached_since === null) continue;
    if (reached || row.unreached_since === null) {
      await db
        .updateTable("core_linked_door")
        .set({ unreached_since: reached ? null : now, told_at: null })
        .where("id", "=", row.id)
        .execute();
      continue;
    }
    if (row.told_at || Date.parse(now) - Date.parse(row.unreached_since) < TELL_AFTER_MS) continue;
    await adminNotice(db, now, {
      title: `${row.name} can't be reached`,
      body:
        `${row.name} at ${row.place} has not answered for 15 minutes. It still opens for everyone it knew ` +
        "of, for two days. Someone stopped since then still gets in. Check its power and its internet.",
      dedupeKey: `door.unreached:${row.id}:${row.unreached_since}`,
    });
    await db
      .updateTable("core_linked_door")
      .set({ told_at: now })
      .where("id", "=", row.id)
      .execute();
  }
}
