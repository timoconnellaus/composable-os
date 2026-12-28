// The client a pack's block is given in the admin (stage 47, ADR 0660) and on the development
// page (`/blocks`): a typed client's shape over the host's HTTP surface (`/api/v1/op/<name>`) on
// the page's own origin, with the browser's session (a staff session in the admin). The host
// decides every call: this holds every operation a pack's hooks name (its `*_HOOKS_CALL`), and a
// call the account may not make is refused by the host, never hidden here.
//
// Its `baseUrl` is the app's own origin, never a prop or a URL parameter: a screen that shows an
// address on the host (a calendar feed's) builds it from this.
//
// A write carries an idempotency key, the same one across TanStack Query's retries of one call.
// Query and mutation keys start `["screen", scope]`, so the admin forgets a screen's data when it
// closes (`forgetScreen`). A live read's ticket goes to the tab's live hub (lib/live.ts, stage 74).
import {
  type HookCalls,
  hooksOperations,
  type LiveAnswer,
  type OperationTypes,
  type PackClient,
} from "@composable-os/client";
import type { Query, QueryClient } from "@tanstack/react-query";
import { liveTicket } from "./live.ts";

/** An error as the HTTP surface sends it, with the host's details. */
export class SurfaceError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** The host could not be reached (what the pack's refusal helpers call a network error). */
class NetworkError extends Error {
  override name = "NetworkError";
}

/** A call's data and, for a live read, its ticket (stage 74). */
interface Answer {
  data: unknown;
  live?: LiveAnswer;
}

async function call(name: string, input: unknown, key: string | null): Promise<Answer> {
  let response: Response;
  try {
    response = await fetch(`/api/v1/op/${encodeURIComponent(name)}`, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        ...(key ? { "idempotency-key": key } : {}),
      },
      body: JSON.stringify(input ?? {}),
    });
  } catch {
    throw new NetworkError(`Could not reach the host for ${name}`);
  }
  let body: {
    data?: unknown;
    live?: { ticket?: unknown; expiresAt?: unknown };
    error?: { code?: string; message?: string; details?: unknown };
  };
  try {
    body = (await response.json()) as typeof body;
  } catch {
    throw new SurfaceError("internal", `The host answered ${response.status}`);
  }
  if (!response.ok || body.error) {
    // A tool's refusal carries the host's own words inside it.
    const inner = (body.error?.details as { details?: unknown } | undefined)?.details;
    throw new SurfaceError(
      body.error?.code ?? "internal",
      body.error?.message ?? "Refused",
      inner ?? body.error?.details,
    );
  }
  const live = body.live;
  return typeof live?.ticket === "string" && typeof live.expiresAt === "string"
    ? { data: body.data, live: { ticket: live.ticket, expiresAt: live.expiresAt } }
    : { data: body.data };
}

/** The query and mutation key prefix of one screen's client. */
export const screenKey = (scope: string) => ["screen", scope] as const;

/**
 * A client holding every operation `calls` names (a pack's `*_HOOKS_CALL`), for the pack's hooks.
 * `scope` keys its queries and mutations (`<pack>/<screen>`, or `blocks` on the development page).
 */
export function staffClient<C>(
  calls: Readonly<Record<string, HookCalls>>,
  scope: string,
  /** Told of a call the host refused as forbidden (a right taken away while the screen is open). */
  onForbidden?: () => void,
  /** Told when a write has been answered: what other screens read may have changed. */
  onWritten?: () => void,
): C {
  const send = (name: string, input: unknown, key: string | null) =>
    call(name, input, key).catch((error: unknown) => {
      if (error instanceof SurfaceError && error.code === "forbidden") onForbidden?.();
      throw error;
    });
  const operations = Object.fromEntries(
    hooksOperations(calls).map((name) => [name, { kind: "query", invalidates: [] }]),
  );
  // One key per call: TanStack Query passes the same variables object to each retry.
  const keys = new WeakMap<object, string>();
  return {
    operations,
    // The host this client calls: the app's own origin (the calls are same-origin). Read when
    // asked, in the browser.
    get baseUrl() {
      return window.location.origin;
    },
    query: (name: string, input: unknown) => {
      const queryKey = [...screenKey(scope), name, input];
      return {
        queryKey,
        queryFn: async () => {
          const answer = await send(name, input, null);
          // A live read's ticket: the screen is read again when what it read changes (stage 74).
          if (answer.live) liveTicket(queryKey, answer.live);
          return answer.data;
        },
      };
    },
    mutation: (name: string) => ({
      // Offline, a write fails at once and says so: never kept back and sent later by itself.
      networkMode: "always" as const,
      mutationKey: [...screenKey(scope), name],
      mutationFn: (input: unknown) => {
        const holder = input !== null && typeof input === "object" ? input : null;
        let key = holder ? keys.get(holder) : undefined;
        if (!key) {
          key = crypto.randomUUID();
          if (holder) keys.set(holder, key);
        }
        return send(name, input, key).then((answer) => {
          onWritten?.();
          return answer.data;
        });
      },
    }),
    call: async (name: string, input: unknown, options?: { idempotencyKey?: string }) => {
      const answer = await send(name, input, options?.idempotencyKey ?? crypto.randomUUID());
      onWritten?.();
      return answer.data;
    },
    // Everything a pack's hooks may use of a client is here: the cast to `C` would not say.
  } satisfies Record<keyof PackClient<OperationTypes>, unknown> & { operations: object } as C;
}

/**
 * Reads again what the other open screens hold, after a write by the screen `scope`: a page may show
 * several (a job's quote and where its card is), and each keeps its own answers. A first load still
 * on its way is cancelled and sent again, as `invalidateOps` does.
 *
 * Not the first load of a screen fetched ahead on a hover: nothing shows it yet, so nothing would
 * send it again and the screen would open without it. It is let come, and is stale once it has.
 */
export async function refreshOtherScreens(queryClient: QueryClient, scope: string): Promise<void> {
  const other = ({ queryKey }: { queryKey: readonly unknown[] }) =>
    queryKey[0] === "screen" && queryKey[1] !== scope;
  const ahead = new Set(
    queryClient
      .getQueryCache()
      .findAll({ predicate: other, type: "inactive", fetchStatus: "fetching" })
      .filter((query) => query.state.data === undefined),
  );
  for (const query of ahead) {
    const stale = () =>
      queryClient
        .invalidateQueries({ queryKey: query.queryKey, exact: true })
        .catch(() => undefined);
    void query.promise?.then(stale, () => undefined);
  }
  const others = { predicate: (query: Query) => other(query) && !ahead.has(query) };
  await queryClient.cancelQueries(others);
  await queryClient.invalidateQueries(others);
}

/**
 * Forgets everything one screen's client read or sent (stage 47: a screen's data is held no longer
 * than the screen is open): its queries are removed from the cache, and its mutations (with what
 * was sent) from the mutation cache.
 */
export function forgetScreen(
  queryClient: QueryClient,
  scope: string,
  /** Queries to keep: the same screen's on another record, which is open or about to be. */
  keep?: (query: Query) => boolean,
): void {
  const queryKey = screenKey(scope);
  const gone = { queryKey, predicate: (query: Query) => !keep?.(query) };
  void queryClient.cancelQueries(gone);
  queryClient.removeQueries(gone);
  const mutations = queryClient.getMutationCache();
  for (const mutation of mutations.findAll({ mutationKey: queryKey })) mutations.remove(mutation);
}
