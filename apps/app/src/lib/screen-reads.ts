// What a pack's screen reads, found from the screen itself (ADR 2900), so that its data is here
// before it is drawn: on hover and focus (the route's loader), and when it is opened.
//
// The screen is drawn once in memory, never in the page, over the page's own QueryClient. Every
// read its hooks ask for on that first draw is noted and fetched; it is drawn again with the
// answers, for the reads that depend on them (a board, then what its cards are about), until it
// asks for nothing new. Nothing is declared beside the screen, so nothing can fall out of step
// with it. No effect runs and nothing is written: `renderToStaticMarkup` runs render code only.
//
// A read the screen asks for only from an effect is not found here; the screen then draws its own
// skeleton for it, as it does for any later read.
import {
  type QueryClient,
  QueryClientProvider,
  type QueryKey,
  type QueryObserverOptions,
  skipToken,
} from "@tanstack/react-query";
import { type AnyRouter, RouterContextProvider } from "@tanstack/react-router";
import { createElement, type ReactElement } from "react";

/** The most times a screen is drawn to find its reads: the first ones, and three that depend. */
const ROUNDS = 4;
/** How long fetched data of a screen not opened yet is kept: longer than its own `gcTime: 0`. */
export const HOLD_MS = 30_000;

const routers = new WeakMap<QueryClient, AnyRouter>();

/** The app's router, for the app's own parts: one with a link, or that asks who is signed in. */
export function drawWithRouter(client: QueryClient, router: AnyRouter): void {
  routers.set(client, router);
}

type Read = QueryObserverOptions & { queryHash: string; initialPageParam?: unknown };

/** The page's QueryClient, noting each read a component asks it for. */
function noting(client: QueryClient, reads: Map<string, Read>): QueryClient {
  return new Proxy(client, {
    get(target, name) {
      const value = Reflect.get(target, name, target);
      if (typeof value !== "function") return value;
      if (name !== "defaultQueryOptions") return value.bind(target);
      return (options: QueryObserverOptions) => {
        const read = target.defaultQueryOptions(options) as Read;
        reads.set(read.queryHash, read);
        return read;
      };
    },
  });
}

/** Whether a read would be sent when its screen opens. */
function wanted(client: QueryClient, read: Read): boolean {
  if (!read.queryFn || read.queryFn === skipToken) return false;
  const query = client.getQueryCache().get(read.queryHash);
  if (!query) return read.enabled !== false;
  const enabled =
    typeof read.enabled === "function" ? read.enabled(query as never) : read.enabled !== false;
  return enabled && query.state.status !== "error";
}

/**
 * Fetches what `screen` reads as it opens; `found` is told each read's key before it is sent. A read that fails is left to
 * the screen, which asks again and says so; a screen that cannot be drawn this way opens as it
 * would have without it.
 */
export async function fetchReads(
  client: QueryClient,
  screen: ReactElement,
  found: (key: QueryKey) => void,
): Promise<void> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const router = routers.get(client);
  const drawn = router
    ? createElement(RouterContextProvider, { router, children: screen } as never)
    : screen;
  const fetched = new Set<string>();
  for (let round = 0; round < ROUNDS; round += 1) {
    const reads = new Map<string, Read>();
    try {
      renderToStaticMarkup(
        createElement(QueryClientProvider, { client: noting(client, reads) }, drawn),
      );
    } catch {
      // What it asked for before it stopped is still fetched.
    }
    const next = [...reads.values()].filter(
      (read) => !fetched.has(read.queryHash) && wanted(client, read),
    );
    if (!next.length) break;
    for (const read of next) {
      fetched.add(read.queryHash);
      found(read.queryKey);
    }
    await Promise.all(
      next.map((read) => {
        // Asked once: the screen tries again itself, so a failing read does not hold its skeleton.
        const options = { ...read, retry: false, gcTime: Math.max(HOLD_MS, read.gcTime ?? 0) };
        // Neither rejects: a failed read is the screen's to show.
        return "initialPageParam" in read
          ? client.prefetchInfiniteQuery(options as never)
          : client.prefetchQuery(options as never);
      }),
    );
  }
}
