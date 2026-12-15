// One writer per thread (stage 72 step 3, ADR 1310): a Postgres advisory lock named for the thread
// in the client's schema, taken on a connection of its own and held for the length of a turn (or
// of a post outside one). A second web process asking for it while a turn runs is refused; a
// process that dies (a crash, a deploy's restart) drops its connection and with it the lock, so the
// thread is free again within moments and the turn it left shows as interrupted.
//
// It is separate from the client's write lock (stage 67), which a turn's tool calls take one write
// at a time.
import type { CrmDb } from "@composable-os/db";
import { postgresPlaceOf } from "@composable-os/db/postgres";

/** A lock held on its own connection. */
export interface HeldLock {
  release(): Promise<void>;
}

const LOCK = "SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS ok";
const WAIT = "SELECT pg_advisory_lock(hashtextextended($1, 0))";
const UNLOCK = "SELECT pg_advisory_unlock(hashtextextended($1, 0))";
const HELD = `SELECT EXISTS (
  SELECT 1 FROM pg_locks
  WHERE locktype = 'advisory' AND granted AND objsubid = 1
    AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
    AND ((classid::bigint << 32) | objid::bigint) = hashtextextended($1, 0)
) AS held`;

/** The lock's name: the thread's (a person's, or the business's builder) in the client's schema. */
function lockKey(db: CrmDb, thread: string): { key: string; place: ReturnType<typeof placeOf> } {
  const place = placeOf(db);
  return { key: `cos-thread:${place.schema}:${thread}`, place };
}

function placeOf(db: CrmDb) {
  const place = postgresPlaceOf(db);
  if (!place) throw new Error("A thread's lock needs a Postgres handle");
  return place;
}

type Client = Awaited<ReturnType<ReturnType<typeof placeOf>["connection"]["connect"]>>;

function held(client: Client, key: string): HeldLock {
  let released = false;
  return {
    async release() {
      if (released) return;
      released = true;
      let broken = false;
      try {
        await client.query(UNLOCK, [key]);
      } catch {
        broken = true;
      }
      // A connection whose unlock failed is ended, which drops the lock with it.
      client.release(broken ? true : undefined);
    },
  };
}

/** Takes the thread's lock now, or null when another holds it. */
export async function tryThreadLock(db: CrmDb, thread: string): Promise<HeldLock | null> {
  const { key, place } = lockKey(db, thread);
  const client = await place.connection.connect();
  try {
    const result = await client.query<{ ok: boolean }>(LOCK, [key]);
    if (result.rows[0]?.ok) return held(client, key);
  } catch (error) {
    client.release(true);
    throw error;
  }
  client.release();
  return null;
}

/** Takes the thread's lock, waiting up to `ms` for whoever holds it. */
export async function waitThreadLock(db: CrmDb, thread: string, ms: number): Promise<HeldLock> {
  const { key, place } = lockKey(db, thread);
  const client = await place.connection.connect();
  let locked = false;
  try {
    await client.query(`SET statement_timeout = ${Math.max(1, Math.floor(ms))}`);
    await client.query(WAIT, [key]);
    locked = true;
    await client.query("RESET statement_timeout");
    return held(client, key);
  } catch (error) {
    // Not locked (the wait ran out), or locked and the reset failed: the connection is ended,
    // which drops anything it held.
    client.release(true);
    if (locked) throw error;
    throw new Error("The thread is busy: a reply is still being written");
  }
}

/**
 * Whether some connection holds the thread's lock now (a turn running in some process). It reads
 * `pg_locks` rather than taking the lock, so asking never makes a turn starting at that moment
 * find the thread busy. A one-key advisory lock shows its 64 bits split across `classid` (high)
 * and `objid` (low), with `objsubid` 1.
 */
export async function threadLockHeld(db: CrmDb, thread: string): Promise<boolean> {
  const { key, place } = lockKey(db, thread);
  const client = await place.connection.connect();
  try {
    const result = await client.query<{ held: boolean }>(HELD, [key]);
    return result.rows[0]?.held === true;
  } finally {
    client.release();
  }
}
