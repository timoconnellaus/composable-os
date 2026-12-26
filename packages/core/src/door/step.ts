// The minute's step for linked doors (stage 190, ADR 2501): hear what happened at them, see whose
// way in may have changed, work those people out again and tell the doors what differs. One change of
// one person's own goes before one that touches everybody.
//
// With no door on and nobody told of, it is one read and no call. One step runs at a time
// (`core_door_link.busy_until`), and one that stops half way leaves everything due as it was.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { sha256Hex } from "@composable-os/db/digest";
import { type Kysely, sql } from "kysely";
import { adminNotice } from "../agreements/copy.ts";
import type { EventSink } from "../automations/types.ts";
import type { GateFloor } from "../gate.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { chunk, jsonList } from "../records/common.ts";
import {
  type CompanyDoor,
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
/** A step that died holds the next ones up for no longer. */
const LEASE_MS = 90_000;
/** People worked out in one call, and calls at once. */
const PEOPLE = 5;
const AT_ONCE = 4;
/** The most pages of events read in one minute. */
const EVENT_PAGES = 20;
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
  const ends = Date.now() + BUDGET_MS;
  const link = doorsLink(deps.integrations, target);
  const row = await db
    .selectFrom("core_door_link")
    .selectAll()
    .where("connection_id", "=", target.connectionId)
    .executeTakeFirstOrThrow();

  let state: Awaited<ReturnType<DoorsLink["doors"]>>;
  try {
    state = await link.doors();
  } catch (error) {
    console.warn(`doors: not reached: ${error instanceof Error ? error.message : error}`);
    await notReachedSince(db, now, null);
    return { reached: false, heard: 0, told: 0, left: 0 };
  }
  await notReachedSince(db, now, state.doors);

  // What happened first: it was judged by what the doors knew until now.
  let heard = 0;
  let after = row.events_after;
  for (let page = 0; page < EVENT_PAGES && Date.now() < ends; page++) {
    const next = await link.events({ after });
    if (!next.events.length && next.after === after) break;
    await calls.happened({
      connection: target.connectionId,
      after: next.after,
      events: next.events,
    });
    heard += next.events.length;
    after = next.after;
    if (!next.events.length) break;
  }

  // The time is read before the changes are, so nothing falls between two looks.
  const changed = await calls.changes({ since: row.looked_at });
  const anew = state.mark !== row.mark;
  const everybody = anew || changed.everybody || changed.mark !== row.setting;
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
      .set({ mark: state.mark, setting: changed.mark, looked_at: now })
      .where("connection_id", "=", target.connectionId),
  ]);

  let told = 0;
  while (Date.now() < ends) {
    const due = await db
      .selectFrom("core_door_entry")
      .select(["person_id", "rev", "told"])
      .where("due_at", "<=", now)
      .orderBy("first", "desc")
      .orderBy("due_at")
      .orderBy("person_id")
      .limit(PEOPLE * AT_ONCE)
      .execute();
    if (!due.length) break;
    const worked = new Map(
      (
        await Promise.all(
          chunk(due, PEOPLE).map((some) => calls.work({ people: some.map((d) => d.person_id) })),
        )
      ).flatMap(({ entries }) => entries.map((e) => [e.person, e] as const)),
    );
    told += await tell(db, link, due, worked, now);
  }
  const left = await db
    .selectFrom("core_door_entry")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("due_at", "<=", now)
    .executeTakeFirst();
  return { reached: true, heard, told, left: Number(left?.n ?? 0) };
}

/** Sends what differs, forgets the numbers of keys that are no more, and says when to look again. */
async function tell(
  db: Db,
  link: DoorsLink,
  due: readonly { person_id: string; rev: number; told: string | null }[],
  worked: ReadonlyMap<string, WorkedOut>,
  now: string,
): Promise<number> {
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
  if (send.length) {
    const { missing } = await link.put(
      send.map(({ row, entry }) => ({
        person: row.person_id,
        rev: Number(row.rev),
        keys: entry.keys,
        // With no card and no code there is nothing to open a door with.
        doors: entry.keys.length ? entry.doors : [],
      })),
    );
    if (missing.length) console.error("doors: no number is held for", missing.join(", "));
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
    // Changed again meanwhile: it is still due, and is sent again.
    const person_id = row.person_id;
    const rev = Number(row.rev);
    if (keys.length) {
      await db
        .updateTable("core_door_entry")
        .set({ due_at: again, first: 0, told: JSON.stringify({ mark, keys }), told_at: now })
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
  return send.length;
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
