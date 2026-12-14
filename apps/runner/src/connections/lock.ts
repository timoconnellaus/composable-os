// One call at a time per connection (stage 73 step 2): what one Durable Object per connection gave.
// A Postgres advisory lock keyed by the client's schema and the connection is taken on a connection
// of its own for the length of each call, so web and worker (and any number of connections
// processes) calling on one connection at once run one after the other, and calls on different
// connections run side by side. A process that dies drops its connection, and with it the lock.
// A call made from inside a call on the same connection (an operation the first one invokes)
// already holds it: it runs at once, as a Durable Object's own calls did, never waiting on itself.
import { AsyncLocalStorage } from "node:async_hooks";
import type { CrmDb } from "@composable-os/db";
import { postgresPlaceOf } from "@composable-os/db/postgres";

const held = new AsyncLocalStorage<ReadonlySet<string>>();

/** How long a call waits for the connection's lock before it is refused. */
export const LOCK_WAIT_MS = 60_000;

/** Runs `work` holding the lock of `connectionId` in `db`'s schema. */
export async function withConnectionLock<T>(
  db: CrmDb,
  connectionId: string,
  work: () => Promise<T>,
): Promise<T> {
  const place = postgresPlaceOf(db);
  if (!place) throw new Error("The connections process needs a Postgres handle");
  const key = `cos-connection:${place.schema}:${connectionId}`;
  const holding = held.getStore();
  if (holding?.has(key)) return work();
  const client = await place.connection.connect();
  let locked = false;
  try {
    await client.query(`SET statement_timeout = ${LOCK_WAIT_MS}`);
    await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [key]);
    locked = true;
    await client.query("RESET statement_timeout");
    return await held.run(new Set([...(holding ?? []), key]), work);
  } finally {
    // Not locked (the wait ran out): the connection still has the wait's timeout, so it is ended.
    let broken = !locked;
    if (locked) {
      try {
        await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [key]);
      } catch {
        broken = true;
      }
    }
    // A connection whose unlock failed is ended, which drops the lock with it.
    client.release(broken ? true : undefined);
  }
}
