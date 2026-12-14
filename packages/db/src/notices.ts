// Notices between processes (stage 68 step 5, ADR 1310 decision 16): Postgres LISTEN and NOTIFY
// behind two calls, `notify(channel, payload)` and `listen(channel, handler)`. What one process does
// and another wants to hear of: a job enqueued by `web` for `worker`, a turn's events for a socket
// another process holds (stage 72), a change on a screen people are watching (stage 74).
//
// - **A notice is a hint, never the data.** Postgres drops a notice nobody listens for and limits
//   its size, so a payload is an id (a client's) and the listener reads the truth from a table.
// - **A notice sent in a transaction is delivered when it commits** (`notifyStatement`, put in the
//   change's own batch), so nobody hears of a change that was rolled back.
// - **One dedicated connection per process**, outside the pool (a pooled connection goes back to
//   the pool between units and would drop its LISTEN). When it drops it is opened again, every
//   channel is listened to again, and each listener is told to catch up from its table: notices
//   sent while it was down are lost.
import { CompiledQuery } from "kysely";
import pg from "pg";

/** Postgres's limit on a notice's payload is 8,000 bytes; ours stays under it. */
export const NOTICE_PAYLOAD_MAX_BYTES = 7_999;

const CHANNEL = /^[a-z_][a-z0-9_]{0,62}$/;

/** Refuses a channel name that is not a plain lowercase identifier (it is quoted in LISTEN). */
export function assertChannel(channel: string): string {
  if (!CHANNEL.test(channel)) throw new Error(`not a notice channel: ${JSON.stringify(channel)}`);
  return channel;
}

function assertPayload(payload: string): string {
  if (new TextEncoder().encode(payload).length > NOTICE_PAYLOAD_MAX_BYTES) {
    throw new Error(
      `a notice's payload is a hint (an id), at most ${NOTICE_PAYLOAD_MAX_BYTES} bytes`,
    );
  }
  return payload;
}

/**
 * The statement that sends a notice, for a batch: Postgres delivers it when the batch's transaction
 * commits, and never when it rolls back.
 */
export function notifyStatement(channel: string, payload: string): CompiledQuery {
  return CompiledQuery.raw("SELECT pg_notify($1, $2)", [
    assertChannel(channel),
    assertPayload(payload),
  ]);
}

/** What a listener is given. */
export interface ListenOptions {
  /**
   * Called after the connection was cut and opened again (and the channel listened to again):
   * notices sent while it was down are lost, so the listener reads its table.
   */
  catchUp?: () => void | Promise<void>;
}

export interface Notices {
  /**
   * Hears `channel`: `handler` gets each notice's payload. Resolves once the channel is listened
   * to. Returns the call that stops hearing it.
   */
  listen(
    channel: string,
    handler: (payload: string) => void | Promise<void>,
    options?: ListenOptions,
  ): Promise<() => Promise<void>>;
  /** Sends a notice now, outside any transaction (in a batch, use `notifyStatement`). */
  notify(channel: string, payload: string): Promise<void>;
  /** The listening connection's server process id, or null while it is down (for tests). */
  pid(): number | null;
  /** Closes the connection; nothing is heard after it. */
  close(): Promise<void>;
}

export interface NoticesOptions {
  /** The fleet database's connection string (the pool's). */
  connectionString: string;
  /** The first wait before opening a dropped connection again; it doubles up to 5 seconds. */
  reconnectMs?: number;
  /** A failure the helper recovers from by itself (a dropped connection, a handler that threw). */
  onError?: (error: unknown) => void;
}

interface Listener {
  handler: (payload: string) => void | Promise<void>;
  catchUp?: () => void | Promise<void>;
}

const quoted = (channel: string) => `"${assertChannel(channel)}"`;

/** A process's notices: its one listening connection, opened on first use. */
export function createNotices(options: NoticesOptions): Notices {
  const firstWait = options.reconnectMs ?? 100;
  const heard = (error: unknown) => options.onError?.(error);
  const listeners = new Map<string, Set<Listener>>();
  let client: pg.Client | null = null;
  let connecting: Promise<pg.Client> | null = null;
  let closed = false;
  let wait = firstWait;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const deliver = (message: pg.Notification) => {
    for (const listener of listeners.get(message.channel) ?? []) {
      try {
        Promise.resolve(listener.handler(message.payload ?? "")).catch(heard);
      } catch (error) {
        heard(error);
      }
    }
  };

  const open = async (again: boolean): Promise<pg.Client> => {
    const next = new pg.Client({ connectionString: options.connectionString });
    next.on("notification", deliver);
    next.on("error", (error) => {
      heard(error);
      dropped(next);
    });
    next.on("end", () => dropped(next));
    await next.connect();
    for (const channel of listeners.keys()) await next.query(`LISTEN ${quoted(channel)}`);
    if (closed) {
      await next.end().catch(() => {});
      throw new Error("notices are closed");
    }
    client = next;
    wait = firstWait;
    if (again) {
      for (const set of listeners.values()) {
        for (const listener of set) {
          if (!listener.catchUp) continue;
          try {
            Promise.resolve(listener.catchUp()).catch(heard);
          } catch (error) {
            heard(error);
          }
        }
      }
    }
    return next;
  };

  const connect = (again = false): Promise<pg.Client> => {
    if (client) return Promise.resolve(client);
    connecting ??= open(again).finally(() => {
      connecting = null;
    });
    return connecting;
  };

  const reopen = () => {
    timer = null;
    if (closed || client) return;
    connect(true).catch((error) => {
      heard(error);
      wait = Math.min(wait * 2, 5_000);
      if (!closed && !timer) timer = setTimeout(reopen, wait);
    });
  };

  function dropped(which: pg.Client) {
    if (client !== which) return;
    client = null;
    which.end().catch(() => {});
    if (!closed && !timer) timer = setTimeout(reopen, wait);
  }

  return {
    async listen(channel, handler, listenOptions = {}) {
      assertChannel(channel);
      const listener: Listener = { handler, catchUp: listenOptions.catchUp };
      let set = listeners.get(channel);
      const first = !set;
      if (!set) {
        set = new Set();
        listeners.set(channel, set);
      }
      set.add(listener);
      // A new channel is listened to now (LISTEN twice is harmless, so a connection being opened
      // that already listened to it from the map is fine); a connection opened again later
      // listens to every channel in the map.
      const conn = await connect();
      if (first) await conn.query(`LISTEN ${quoted(channel)}`);
      return async () => {
        const current = listeners.get(channel);
        if (!current?.delete(listener) || current.size > 0) return;
        listeners.delete(channel);
        await client?.query(`UNLISTEN ${quoted(channel)}`).catch(heard);
      };
    },
    async notify(channel, payload) {
      const conn = await connect();
      await conn.query("SELECT pg_notify($1, $2)", [
        assertChannel(channel),
        assertPayload(payload),
      ]);
    },
    pid() {
      return (client as unknown as { processID?: number } | null)?.processID ?? null;
    },
    async close() {
      closed = true;
      if (timer) clearTimeout(timer);
      timer = null;
      const current = client ?? (await connecting?.catch(() => null)) ?? null;
      client = null;
      listeners.clear();
      await current?.end().catch(() => {});
    },
  };
}
