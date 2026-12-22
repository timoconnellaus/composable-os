// Live staff screens (stage 74 step 3, ADR 1030): a read that answers with a ticket (a pack's read
// declaring `live: true`, over the HTTP surface: lib/staff-client.ts) is read again when something
// it read changes, through one socket per tab to `/api/v1/live` (the typed client's hub). On top of
// the hub's rules:
//
// - at most one refetch a second per query, after a short random delay, so a burst of changes (or
//   many tabs hearing the same one) is one read each;
// - a hidden tab reads nothing; it reads once when it is shown again, if something changed;
// - while the socket cannot connect, the screen reads every 30 seconds, and shows nothing about it.
//
// A read that answers no ticket is never watched, so a screen that is not live opens no socket.
import { createLive, type LiveAnswer, type LiveHub, liveKey } from "@composable-os/client";
import { useEffect, useRef, useSyncExternalStore } from "react";

/** At most one refetch per query in this long. */
export const LIVE_REFETCH_MS = 1_000;
/** The random delay before a refetch, up to this long. */
export const LIVE_JITTER_MS = 250;
/** While the socket is down, a live screen reads this often. */
export const LIVE_DOWN_POLL_MS = 30_000;

let hub: LiveHub | null = null;

/** This tab's hub for the staff origin, made when first needed (browser only). */
function staffHub(): LiveHub | null {
  if (typeof window === "undefined") return null;
  if (!hub) {
    const scheme = window.location.protocol === "https:" ? "wss" : "ws";
    hub = createLive({ url: `${scheme}://${window.location.host}/api/v1/live` });
  }
  return hub;
}

/** The keys of queries whose last answer carried a ticket. */
const liveKeys = new Set<string>();
const keyListeners = new Set<() => void>();

/** A live read's ticket for the query under `queryKey`: kept by the hub, and the query watched. */
export function liveTicket(queryKey: readonly unknown[], answer: LiveAnswer): void {
  const live = staffHub();
  if (!live) return;
  const key = liveKey(queryKey);
  live.ticket(key, answer);
  if (liveKeys.has(key)) return;
  liveKeys.add(key);
  for (const listener of keyListeners) listener();
}

function subscribeKeys(listener: () => void): () => void {
  keyListeners.add(listener);
  return () => keyListeners.delete(listener);
}

/** How a live query is read again: throttled, jittered, and held while the tab is hidden. */
export function liveRefetcher(
  refetch: () => unknown,
  options: {
    now?: () => number;
    random?: () => number;
    hidden?: () => boolean;
    setTimeout?: (fn: () => void, ms: number) => unknown;
    clearTimeout?: (handle: unknown) => void;
  } = {},
) {
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const hidden =
    options.hidden ??
    (() => typeof document !== "undefined" && document.visibilityState === "hidden");
  const later = options.setTimeout ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
  const cancel = options.clearTimeout ?? ((handle) => globalThis.clearTimeout(handle as never));
  let last = Number.NEGATIVE_INFINITY;
  let timer: unknown = null;
  let missed = false;
  const run = () => {
    timer = null;
    if (hidden()) {
      missed = true;
      return;
    }
    last = now();
    refetch();
  };
  /** Something it read changed. */
  const changed = () => {
    if (hidden()) {
      missed = true;
      return;
    }
    if (timer !== null) return;
    const wait = Math.max(0, last + LIVE_REFETCH_MS - now()) + random() * LIVE_JITTER_MS;
    timer = later(run, wait);
  };
  return {
    changed,
    /** The tab is shown again: one read if something changed while it was hidden. */
    shown() {
      if (!missed) return;
      missed = false;
      changed();
    },
    stop() {
      if (timer !== null) cancel(timer);
      timer = null;
    },
  };
}

/**
 * Watches the query under `queryKey` once its read has answered with a ticket: it is read again
 * (`refetch`) when something it read changes, once when the tab is shown after a change, and every
 * 30 seconds while the socket is down.
 */
export function useLiveRefresh(queryKey: readonly unknown[], refetch: () => unknown): void {
  const key = liveKey(queryKey);
  const live = useSyncExternalStore(
    subscribeKeys,
    () => liveKeys.has(key),
    () => false,
  );
  const latest = useRef(refetch);
  latest.current = refetch;
  useEffect(() => {
    const live$ = live ? staffHub() : null;
    if (!live$) return undefined;
    const refetcher = liveRefetcher(() => latest.current());
    const stopWatching = live$.watch(key, () => refetcher.changed());
    const onVisibility = () => {
      if (document.visibilityState === "visible") refetcher.shown();
    };
    document.addEventListener("visibilitychange", onVisibility);
    // While the socket is down (blocked, or the host restarting), read every 30 seconds.
    let poll: ReturnType<typeof setInterval> | null = null;
    const onState = (state: string) => {
      const down = state === "reconnecting";
      if (down && poll === null) {
        poll = setInterval(() => {
          if (document.visibilityState === "visible") latest.current();
        }, LIVE_DOWN_POLL_MS);
      } else if (!down && poll !== null) {
        clearInterval(poll);
        poll = null;
      }
    };
    onState(live$.state());
    const stopListening = live$.subscribe(onState);
    return () => {
      stopWatching();
      stopListening();
      refetcher.stop();
      if (poll !== null) clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [key, live]);
}
