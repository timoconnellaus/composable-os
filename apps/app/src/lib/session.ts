// The signed-in session as the shell's route guard reads it (routes/_app.tsx): `getSession`, the
// host's answer, cached in the page's QueryClient so a navigation, or a hover that preloads one,
// does not ask the host again each time (ADR 1250). The cached answer is used at once and asked
// again in the background once stale; a write that can change it (SHELL_WRITES in query.ts) asks
// again at once. Nothing here decides what a person may do: every operation is the host's to
// refuse, whatever the shell shows.
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { getSession } from "../server/session.public.ts";
import { readCached, SESSION_KEY } from "./query.ts";

/** How long a session answer is used before it is asked again (in the background). */
export const SESSION_STALE_MS = 5 * 60_000;

export function sessionQueryOptions() {
  return queryOptions({
    queryKey: SESSION_KEY,
    queryFn: () => getSession(),
    staleTime: SESSION_STALE_MS,
  });
}

/**
 * The session for a route guard: the cached answer when there is one (refreshed in the background
 * once stale; waited on once a write made it invalid), else the call. On the server the page's QueryClient is the request's own, so the
 * server render asks once per request.
 */
export function readSession(client: QueryClient) {
  return readCached(client, sessionQueryOptions());
}
