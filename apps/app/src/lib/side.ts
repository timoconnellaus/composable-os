// The one side menu's reading of the host's answer (ADR 2700): which area and page the open page
// is in, what search finds and in what order, and the words of the way back. The host decides what
// is in it for this person (`places.mine`'s `side`, a rearranging of `places`); nothing here adds
// to it. Pure, so the rules are tested without a browser.
import type { MyPlaces } from "@composable-os/core";
import { type Place, splitRoute, whereIs } from "./places.ts";

export type MySide = NonNullable<MyPlaces["side"]>;
export type MySideArea = MySide["areas"][number];
export type MySidePage = MySideArea["pages"][number];
export type MySideTab = MySidePage["tabs"][number];
export type MySideAdd = MySide["add"][number];

/** A location, as much of it as says which page it is. */
export interface SideLocation {
  pathname: string;
  view?: string | null;
  /** The record a pack's screen is open on (`?record=`). */
  record?: string | null;
}

/** Where the page is: an area's page (its own, or a record under it), or the settings menu. */
export type SideWhere =
  | { kind: "area"; area: MySideArea; page: MySidePage; tab: MySideTab; exact: boolean }
  | { kind: "settings"; route: string | null; exact: boolean };

/** The route a page opens, and the one an area does: its first page's. */
export const pageRoute = (page: Pick<Place, "tabs">): string =>
  page.tabs[0]?.parts[0]?.route ?? "/";
export const areaRoute = (area: MySideArea): string =>
  area.pages[0] ? pageRoute(area.pages[0]) : "/";

/**
 * A person's own preferences, in the account menu (U15): under `/settings` by address, and not a
 * page of the business's Settings.
 */
export const OWN_PREFERENCES: ReadonlySet<string> = new Set([
  "/settings/notifications",
  "/settings/voice",
  "/settings/assistant-memory",
  "/settings/assistant-routines",
  "/settings/integrations",
  "/settings/connected-apps",
]);

const clean = (path: string) => (path.length > 1 ? path.replace(/\/$/, "") : path);

/** The area page a location is, or is under; the page's own first. */
export function areaAt(
  side: MySide,
  at: SideLocation,
): Extract<SideWhere, { kind: "area" }> | null {
  const here = whereIs(
    side.areas.flatMap((a) => a.pages),
    at.pathname,
    at.view ?? null,
  );
  if (!here) return null;
  const area = side.areas.find((a) => a.pages.some((p) => p.key === here.place.key));
  const page = area?.pages.find((p) => p.key === here.place.key);
  const found = page?.tabs.find((t) => t.key === here.tab.key);
  if (!area || !page || !found) return null;
  const tab = page.views ? viewAt(page, found, at) : found;
  // A pack's screen open on a record is that record's page, not the menu's.
  return { kind: "area", area, page, tab, exact: here.exact && !at.record };
}

/**
 * The view of a page a list is open as, on a saved view that none of them is: the one that is the
 * whole list, where the page has it, rather than another saved view of it.
 */
function viewAt(page: MySidePage, found: MySideTab, at: SideLocation): MySideTab {
  const route = splitRoute(found.parts[0]?.route ?? "/");
  if (route.view === null || route.view === (at.view ?? null)) return found;
  return page.tabs.find((t) => t.parts[0]?.route === route.path) ?? found;
}

/** The settings line a location is, or the nearest it is under; null when none names it. */
function settingsRoute(side: MySide, at: SideLocation): { route: string; exact: boolean } | null {
  let best: { route: string; exact: boolean; score: number } | null = null;
  const consider = (line: string, route: string, own: boolean) => {
    const { path, view } = splitRoute(route);
    const here = clean(at.pathname) === path;
    if (!here && !at.pathname.startsWith(`${path}/`)) return;
    const score =
      (here ? 10_000 : 0) + path.length * 4 + (own ? 2 : 0) + (view === (at.view ?? null) ? 1 : 0);
    if (!best || score > best.score) best = { route: line, exact: here && own, score };
  };
  for (const entry of side.settings?.groups.flatMap((g) => g.entries) ?? []) {
    consider(entry.route, entry.route, true);
    for (const { route } of entry.under) consider(entry.route, route, false);
  }
  return best;
}

/**
 * Where a location is. An area's own page is in its area, whatever else leads to it; then Settings
 * and what is under it, and a page only the settings menu names; then a record under an area's
 * page. Null: a page the menu has no line for (a record opened from another, a page left out of
 * this role's menu and found by search).
 */
export function sideAt(side: MySide, at: SideLocation): SideWhere | null {
  const area = areaAt(side, at);
  if (area?.exact) return area;
  if (side.settings) {
    const line = settingsRoute(side, at);
    if (line?.exact) return { kind: "settings", route: line.route, exact: true };
    const path = clean(at.pathname);
    if (/^\/settings(\/|$)/.test(path) && !OWN_PREFERENCES.has(path)) {
      return { kind: "settings", route: line?.route ?? null, exact: path === "/settings" };
    }
    // A list or a form a group of settings leads to (class types): still in Settings.
    if (line && !area) return { kind: "settings", route: line.route, exact: false };
  }
  return area;
}

/** What a page with views is made of that no button opens: it goes by its own name. */
const bySearch = (page: MySidePage, tab: MySideTab) =>
  tab.view?.shown === "search" && page.tabs[0]?.key !== tab.key;

/**
 * The menu's own words for what its line opens (the page's first tab), and another tab's own. A
 * page with views is one page, so its name holds on each of them.
 */
function pageWords(page: MySidePage, tab: MySideTab): string {
  if (page.views) return bySearch(page, tab) ? tab.label : page.label;
  return page.tabs.length > 1 && page.tabs[0]?.key !== tab.key ? tab.label : page.label;
}

/**
 * The part of a tab that a location is; none where a list the menu opens on one view is open on
 * another, unless the page has views: its list is the same page on any of them.
 */
function partAt(tab: MySideTab, at: SideLocation) {
  const here = tab.parts.filter((p) => splitRoute(p.route).path === clean(at.pathname));
  if (tab.view) return here.find((p) => splitRoute(p.route).view === (at.view ?? null)) ?? here[0];
  return here.find((p) => [null, at.view ?? null].includes(splitRoute(p.route).view));
}

/**
 * What the open page is called, over it and where a way back names it. A tab made of several
 * addresses gives its name to the first and leaves the others theirs. Null: the menu has no name
 * for it (a list on another view than the menu's).
 */
export function pageLabel(page: MySidePage, tab: MySideTab, at: SideLocation): string | null {
  const part = partAt(tab, at);
  if (!part) return null;
  return part === tab.parts[0] ? pageWords(page, tab) : part.label;
}

/** `pageLabel` for a page's title, and in lower case the names it had before (`PageFrame`). */
export function pageName(
  page: MySidePage,
  tab: MySideTab,
  at: SideLocation,
  olderWords: (path: string) => readonly string[],
): { label: string; was: string[] } | null {
  const part = partAt(tab, at);
  const label = pageLabel(page, tab, at);
  if (!part || label === null) return null;
  const older = olderWords(splitRoute(part.route).path);
  if (part !== tab.parts[0]) {
    return { label, was: lower([label, ...older]) };
  }
  const was = [tab.label, ...tab.keywords, part.label, ...older, ...page.words, page.label];
  return { label, was: lower(was) };
}

/**
 * Whether a view is what its list shows. Not where the list is on a saved view that no button of
 * the page opens and the page has no view of the whole list: then none of the buttons is.
 */
export function isView(tab: MySideTab, at: SideLocation): boolean {
  const { view } = splitRoute(tab.parts[0]?.route ?? "/");
  return view === null || view === (at.view ?? null);
}

/**
 * A page's views as buttons under its name: those always there, and those there are any of, or that
 * are open. None where only one would stand, or what is open is something only search opens.
 * `countOf`: how many a view has; undefined while it is not known, and null where that could not
 * be read: its button is there then, since there may be some.
 */
export function viewsOf(
  page: MySidePage,
  open: MySideTab,
  countOf: (tab: MySideTab) => number | null | undefined,
): MySideTab[] {
  if (!page.views || bySearch(page, open)) return [];
  const shown = page.tabs.filter(
    (tab) =>
      tab.key === open.key ||
      tab.view?.shown === "always" ||
      (tab.view?.shown === "any" && (countOf(tab) === null || (countOf(tab) ?? 0) > 0)),
  );
  return shown.length > 1 ? shown : [];
}

const lower = (words: readonly string[]) => [...new Set(words.map((w) => w.toLowerCase()))];

/** Whether a location is a page of the menu, an area's or Settings', and not a record under one. */
export function isPage(side: MySide, at: SideLocation): boolean {
  return sideAt(side, at)?.exact ?? false;
}

/** The way back's words for a location the menu has a name for; null for a record. */
export function wordsAt(side: MySide, at: SideLocation): string | null {
  const where = sideAt(side, at);
  if (where?.kind === "area" && where.exact) return pageLabel(where.page, where.tab, at);
  if (where?.kind === "settings" && where.exact) {
    const entry = side.settings?.groups
      .flatMap((g) => g.entries)
      .find((e) => e.route === where.route);
    return entry?.label ?? "Settings";
  }
  if (where?.kind === "settings") {
    const path = clean(at.pathname);
    const under = side.settings?.groups
      .flatMap((g) => g.entries.flatMap((e) => e.under))
      .find((u) => splitRoute(u.route).path === path);
    return under?.label ?? null;
  }
  return null;
}

/** An href as a location: its path, saved view and record. */
export function locationOf(href: string): SideLocation {
  const url = new URL(href, "http://app.invalid");
  return {
    pathname: url.pathname,
    view: url.searchParams.get("view"),
    record: url.searchParams.get("record"),
  };
}

// --- Search --------------------------------------------------------------------------------------

/** One thing search opens that is not a record: a page, a line of Settings, something to add. */
export interface SideResult {
  id: string;
  kind: "page" | "settings" | "add" | "other";
  label: string;
  /** Where it lives: its area, or Settings. */
  hint: string | null;
  icon: string | null;
  route: string | null;
  /** What Add does for it, when it is one. */
  add?: MySideAdd;
  /** Something the app does where the person is, rather than a page. */
  run?: () => void;
  /** The other words it is found by: its old names, its tabs, its area. */
  words: readonly string[];
}

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Every word typed is the start of a word it is known by. */
export function matchesWords(query: string, texts: readonly string[]): boolean {
  const typed = wordsOf(query);
  if (!typed.length) return false;
  const known = texts.flatMap(wordsOf);
  return typed.every((word) => known.some((k) => k.startsWith(word)));
}

/**
 * What the menu gives search: every page of this person's areas (a page of several things, each of
 * them by its own words too), then the settings lines, then what Add offers.
 */
export function sideResults(
  side: MySide,
  olderWords: (path: string) => readonly string[],
): SideResult[] {
  const out: SideResult[] = [];
  const push = (result: SideResult) => out.push(result);
  const older = (route: string) => olderWords(splitRoute(route).path);
  for (const area of side.areas) {
    for (const page of area.pages) {
      const many = page.tabs.length > 1;
      push({
        id: `page:${page.key}`,
        kind: "page",
        label: page.label,
        hint: area.pages.length > 1 ? area.label : null,
        icon: page.icon ?? area.icon,
        route: pageRoute(page),
        words: [
          area.label,
          ...page.words,
          ...older(pageRoute(page)),
          // A page of one thing is found by that thing's own names; a page of several leaves them
          // to the tabs.
          ...(many
            ? []
            : page.tabs.flatMap((t) => [t.label, ...t.keywords, ...t.parts.map((p) => p.label)])),
        ],
      });
      for (const tab of many ? page.tabs : []) {
        push({
          id: `tab:${page.key}:${tab.key}`,
          kind: "page",
          label: tab.label,
          hint: page.label === area.label ? area.label : `${area.label}, ${page.label}`,
          icon: page.icon ?? area.icon,
          route: tab.parts[0]?.route ?? "/",
          words: [
            ...tab.keywords,
            ...tab.parts.map((p) => p.label),
            ...older(tab.parts[0]?.route ?? "/"),
          ],
        });
      }
    }
  }
  for (const group of side.settings?.groups ?? []) {
    for (const entry of group.entries) {
      push({
        id: `settings:${entry.route}`,
        kind: "settings",
        label: entry.label,
        hint: "Settings",
        icon: "settings",
        route: entry.route,
        words: ["settings", ...entry.words, ...older(entry.route)],
      });
      for (const under of entry.under) {
        push({
          id: `settings:${under.route}`,
          kind: "settings",
          label: under.label,
          hint: `Settings, ${entry.label}`,
          icon: "settings",
          route: under.route,
          words: ["settings", ...older(under.route)],
        });
      }
    }
  }
  for (const add of side.add) {
    push({
      id: `add:${add.key}`,
      kind: "add",
      label: `Add ${add.label.toLowerCase()}`,
      hint: null,
      icon: add.icon,
      route: add.route,
      add,
      words: ["new", "create"],
    });
  }
  return onePerAddress(out);
}

/**
 * One line for each address, the first. A later one's name finds it too, and so do its other words
 * when it is the same kind of thing. What Add offers is not a page, so a line of it stands beside
 * the page it opens.
 */
export function onePerAddress(results: readonly SideResult[]): SideResult[] {
  const out = new Map<string, SideResult>();
  for (const result of results) {
    const own = result.kind === "add" || result.route === null;
    const key = own ? `${result.kind} ${result.id}` : `at ${result.route}`;
    const first = out.get(key);
    out.set(
      key,
      first
        ? {
            ...first,
            words: [
              ...first.words,
              result.label,
              ...(first.kind === result.kind ? result.words : []),
            ],
          }
        : result,
    );
  }
  return [...out.values()];
}

/** The results a query finds: what its own name starts with first, else in the menu's order. */
export function findResults(results: readonly SideResult[], query: string): SideResult[] {
  const found = results.filter((r) => matchesWords(query, [r.label, ...r.words]));
  const byName = found.filter((r) => matchesWords(query, [r.label]));
  return [...byName, ...found.filter((r) => !byName.includes(r))];
}

/** The area a record's list is in: where a found record lives. Null when no page lists it. */
export function areaOfRecord(side: MySide, href: string): string | null {
  return areaAt(side, locationOf(href))?.area.label ?? null;
}

// --- The way back --------------------------------------------------------------------------------

export interface Step {
  href: string;
  label: string;
}

/** How far back the way back goes. */
const TRAIL_MAX = 12;

const sameRecord = (a: string, b: string) => {
  const x = locationOf(a);
  const y = locationOf(b);
  return clean(x.pathname) === clean(y.pathname) && x.record === y.record;
};

/**
 * The way back after a move. Opening a page of the menu starts afresh. Opening a record from
 * anywhere adds where you were; going back to the last step takes it off; the same record at
 * another tab keeps it. `fresh`: the move came from the menu or search, so there is no way back
 * but the record's own list. A page left before it was drawn has no words, so it is no step.
 */
export function nextTrail(
  trail: readonly Step[],
  from: { href: string; label: string | null },
  to: { href: string; page: boolean; fresh: boolean; replace: boolean },
): Step[] {
  if (to.page || to.fresh) return [];
  if (to.replace || sameRecord(from.href, to.href)) return [...trail];
  const last = trail.at(-1);
  if (last && sameRecord(last.href, to.href)) return trail.slice(0, -1);
  if (from.label === null) return [...trail];
  return [...trail, { href: from.href, label: from.label }].slice(-TRAIL_MAX);
}
