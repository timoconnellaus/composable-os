// The sending half of the notices (notices.ts) that a change puts in its own batch: the statement
// alone, with no connection of its own, so code that only enqueues (core's queue and workflow
// engine, and everything that imports them) never loads the Postgres driver. Exported as
// `@composable-os/db/notify`; `@composable-os/db/notices` re-exports it beside the listener.
import { CompiledQuery } from "kysely";

/** Postgres's limit on a notice's payload is 8,000 bytes; ours stays under it. */
export const NOTICE_PAYLOAD_MAX_BYTES = 7_999;

const CHANNEL = /^[a-z_][a-z0-9_]{0,62}$/;

/** Refuses a channel name that is not a plain lowercase identifier (it is quoted in LISTEN). */
export function assertChannel(channel: string): string {
  if (!CHANNEL.test(channel)) throw new Error(`not a notice channel: ${JSON.stringify(channel)}`);
  return channel;
}

/** Refuses a payload over the limit: a notice is a hint (an id), never the data. */
export function assertPayload(payload: string): string {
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
