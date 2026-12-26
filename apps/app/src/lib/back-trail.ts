// The way back from a record (ADR 2700): with the one side menu on, a record's back link names
// where the person came from ("‹ Classes", "‹ Sam Okafor") rather than always its own list.
//
// The way back is kept per history entry (as the scroll positions are, scroll-memory.ts), in this
// page only: nothing is written to the browser, so nobody finds the last person's trail on a
// computer several people sign in to. After a reload a record names its own list again. The same
// moves fill search's "Opened lately", kept and forgotten the same way. Both are one person's: a
// tab left open is asked again who is signed in, and someone else signing in from another tab (or
// the same person's role changing) forgets them.
import { useMatches, useRouteContext, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useSide } from "./places.ts";
import {
  isPage,
  locationOf,
  type MySide,
  nextTrail,
  pageLabel,
  type Step,
  sideAt,
  wordsAt,
} from "./side.ts";

const MAX_ENTRIES = 200;
const MAX_OPENED = 8;
/** A record's name in a way back: a long one is cut, the link stays one line. */
const LABEL_MAX = 40;

/** By history entry, the steps that led to it. */
const trails = new Map<string, Step[]>();
const opened: Step[] = [];
/** Whose they are: the person and the role they have. */
let whose = "";

/** Forgets what was kept for anybody but `who`. Told before the frame draws any of it. */
export function keepFor(who: string): void {
  if (who === whose) return;
  whose = who;
  trails.clear();
  opened.length = 0;
}

/** What a link or a move carries in the history entry's state (never in its address). */
export interface MoveState {
  /** Opened from the menu or search: no way back but the record's own list. */
  fresh?: boolean;
  /** The list opens its form to add one (`useAddAsked`). */
  add?: boolean;
}

/** The state for a move, as the router's types know none of ours. */
export const moveState = (state: MoveState) => state as never;

const keyOf = (state: unknown, href: string): string =>
  (state as { __TSR_key?: string } | undefined)?.__TSR_key ?? href;

const short = (label: string) =>
  label.length > LABEL_MAX ? `${label.slice(0, LABEL_MAX - 1).trimEnd()}…` : label;

export const sameAddress = (a: string, b: string) => a.replace(/\/$/, "") === b.replace(/\/$/, "");

/**
 * Where the page is among the areas, and the words a step back to it has: a page left before it
 * was drawn (`drawn`: the page on screen) has none of its own, the title there being another's.
 */
function stepFrom(side: MySide, href: string, drawn: string | undefined): Step | null {
  const at = locationOf(href);
  const title = () =>
    drawn && sameAddress(drawn, at.pathname)
      ? document.querySelector("#main [data-page-title]")?.textContent?.trim()
      : undefined;
  const words = wordsAt(side, at) ?? title();
  return words ? { href, label: short(words) } : null;
}

export function remember(step: Step): void {
  const path = (href: string) => {
    const at = locationOf(href);
    return `${at.pathname}?${at.record ?? ""}`;
  };
  const at = opened.findIndex((o) => path(o.href) === path(step.href));
  if (at >= 0) opened.splice(at, 1);
  opened.unshift(step);
  opened.length = Math.min(opened.length, MAX_OPENED);
}

/** What was opened lately, the last first. */
export const openedLately = (): readonly Step[] => opened;

/** Keeps the way back as the person moves: once, in the one side menu's frame. */
export function useKeepTrail(side: MySide | null): void {
  const router = useRouter();
  const { user, packRole } = useRouteContext({ from: "/_app" });
  // While drawing, so the page under the frame never has the last person's; nothing is kept on the
  // server, which draws for everybody.
  if (typeof document !== "undefined") keepFor(`${user.id} ${packRole?.name ?? user.role}`);
  useEffect(() => {
    if (!side) return;
    const { history } = router;
    let from = history.location;
    // Told before the new page is drawn, while the old one's title can still be read.
    return history.subscribe(({ location: to, action }) => {
      const left = from;
      from = to;
      if (action.type !== "PUSH" && action.type !== "REPLACE") return;
      const step = stepFrom(side, left.href, router.state.matches.at(-1)?.pathname);
      const at = locationOf(to.href);
      if (step && action.type === "PUSH") remember(step);
      const before = trails.get(keyOf(left.state, left.href)) ?? [];
      const steps = nextTrail(before, step ?? { href: left.href, label: null }, {
        href: to.href,
        page: isPage(side, at),
        fresh: (to.state as MoveState).fresh === true,
        replace: action.type === "REPLACE",
      });
      const key = keyOf(to.state, to.href);
      trails.delete(key);
      trails.set(key, steps);
      if (trails.size > MAX_ENTRIES) {
        const oldest = trails.keys().next().value;
        if (oldest !== undefined) trails.delete(oldest);
      }
    });
  }, [router, side]);
}

/** The trail that led to the page on screen. */
export function useTrail(): readonly Step[] {
  const pathname = useMatches({ select: (matches) => matches.at(-1)?.pathname });
  const key = useRouterState({ select: (s) => keyOf(s.location.state, s.location.href) });
  const address = useRouterState({ select: (s) => s.location.pathname });
  const kept = useRef<{ whose: string; steps: readonly Step[] }>({ whose, steps: [] });
  // The address changes before the page does: the page that is leaving keeps the way back it had.
  // One with nothing kept (the first page opened) has none, whatever page was drawn before it.
  if (pathname && sameAddress(address, pathname)) {
    kept.current = { whose, steps: trails.get(key) ?? [] };
  }
  return kept.current.whose === whose ? kept.current.steps : [];
}

/**
 * The way back with the one side menu on: where the person came from, else the page's own way back
 * by the menu's words for it. Null when the menu is off: the page draws its own, as before.
 */
export function useWayBack(own: () => Step | null): Step | null {
  const side = useSide();
  const trail = useTrail();
  if (!side || side === "loading") return null;
  const last = trail.at(-1);
  if (last) return last;
  const step = own();
  if (!step) return null;
  const at = locationOf(step.href);
  const where = sideAt(side, at);
  const label = where?.kind === "area" && where.exact ? pageLabel(where.page, where.tab, at) : null;
  return label ? { ...step, label } : step;
}

/**
 * Opens a list's form to add one when the page was opened by Add (ADR 2700), once: the entry
 * forgets it, so going back to the list does not open the form again.
 */
export function useAddAsked(open: () => void): void {
  const router = useRouter();
  const pathname = useMatches({ select: (matches) => matches.at(-1)?.pathname });
  // The address changes before the page does: a list that is leaving does not answer for the next.
  const asked = useRouterState({
    select: (s) =>
      (s.location.state as MoveState).add === true &&
      pathname !== undefined &&
      sameAddress(s.location.pathname, pathname),
  });
  const ref = useRef(open);
  ref.current = open;
  useEffect(() => {
    if (!asked) return;
    ref.current();
    const { href, state } = router.history.location;
    router.history.replace(href, { ...state, add: undefined } as never);
  }, [asked, router]);
}
