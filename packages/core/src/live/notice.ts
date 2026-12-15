// A live notice (stage 74, ADR 1310 decisions 16 and 37): what a write sends, in its own
// transaction, for each live topic it changed. Postgres delivers it to every process listening on
// `cos_live` only if the transaction commits, and drops a repeat of the same payload within one
// transaction. The web process that holds a socket of that client holding that topic tells it
// "changed" (apps/app/src/server/live/sockets.ts).
//
//   payload: "<scope> <topic>"     e.g. "cli_1 bookings.booking.class=rec_9"
//
// The scope is the client's (`jobScopeOf`: its id, `single`, or a draft's `<client>~draft`); the
// topic is an id-valued live field or a screen (`topics.ts`): never a field's content.
import { notifyStatement } from "@composable-os/db/notify";
import type { CompiledQuery } from "kysely";
import { isLiveTopic } from "./topics.ts";

/** The one channel live notices go on, per fleet database. */
export const LIVE_CHANNEL = "cos_live";

/** A scope as a notice names it: no space, short. */
const SCOPE = /^[A-Za-z0-9_~-]{1,100}$/;

/** A notice's payload for `topic` in `scope`. */
export function liveNoticePayload(scope: string, topic: string): string {
  if (!SCOPE.test(scope)) throw new Error(`not a live scope: ${JSON.stringify(scope)}`);
  if (!isLiveTopic(topic)) throw new Error("not a live topic");
  return `${scope} ${topic}`;
}

/** A notice's scope and topic, or null for anything else heard on the channel. */
export function readLiveNotice(payload: string): { scope: string; topic: string } | null {
  const space = payload.indexOf(" ");
  if (space < 1) return null;
  const scope = payload.slice(0, space);
  const topic = payload.slice(space + 1);
  return SCOPE.test(scope) && isLiveTopic(topic) ? { scope, topic } : null;
}

/**
 * The statements that announce `topics` for `scope`, for the write's own batch: one `NOTIFY` per
 * distinct topic. A topic not shaped as one is left out.
 */
export function liveNoticeStatements(scope: string, topics: readonly string[]): CompiledQuery[] {
  return [...new Set(topics)]
    .filter(isLiveTopic)
    .map((topic) => notifyStatement(LIVE_CHANNEL, liveNoticePayload(scope, topic)));
}
