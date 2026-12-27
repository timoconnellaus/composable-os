// The side menu's check (ADR 2700), run by both product checks after the menu's own. It refuses:
//   - what has not a side menu's shape (side-shape.ts), which the host would refuse;
//   - more than twelve areas with Settings for a role, or more than six pages in an area;
//   - an area or page key used twice, or two areas or pages of one role with the same name (an
//     area of one page shares its page's);
//   - a tab with its page's own name, where a phone shows both rows;
//   - on a page with views, one that counts or lists what has no number or no lines, or names a
//     field, a list or a column there is not;
//   - a page holding what the menu's places do not hold (a saved view may stand for its list there), or anything held twice (U2);
//   - anything a place holds that no page and no line of the settings menu names: a tab is never
//     lost by turning the side menu on;
//   - a role with an area or page there is not, out of the menu's order, or more than five areas
//     along the foot of a phone, or one there the role does not have;
//   - something to add that opens what the menu's places do not hold, or that a role is given and
//     there is not;
//   - a settings line naming what does not exist.
import type { ProductIssue } from "./check.ts";
import { isPlatformPageId } from "./platform-pages.ts";
import type { Menu, PlaceItem } from "./product.ts";
import { itemKey, tabItems } from "./product.ts";
import {
  ACCESS_PAGES,
  SIDE_AREAS_MAX,
  SIDE_BAR_MAX,
  SIDE_COUNT_PAGES,
  SIDE_CREATES,
  SIDE_LIST_CELLS,
  SIDE_MANAGER,
  SIDE_PAGES_MAX,
  SIDE_ROW_PAGES,
  SIDE_SETTINGS,
  SIDE_SETTINGS_PAGE,
  type SideArea,
  type SidePage,
} from "./side-menu.ts";
import { isSideMenu } from "./side-shape.ts";

const KEY_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
const ICON_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

const words = (value: unknown): boolean => typeof value === "string" && value.trim().length > 0;

/** What the check asks of the packs, where it is given them: why a thing isn't there, or null. */
export interface SideFacts {
  missing: (item: PlaceItem) => string | null;
  /** The field of a list (`<pack>.<object>`). */
  missingField: (list: string, field: string) => string | null;
  /** Whether a list's field holds a date. True where the catalog cannot say. */
  isDate: (list: string, field: string) => boolean;
}

export function checkSideMenu(menu: Menu, facts?: SideFacts): ProductIssue[] {
  const side = menu.sideMenu;
  if (side === undefined) return [];
  // The host refuses a product whose side menu is misshapen, whatever its switch says.
  if (!isSideMenu(side)) {
    return [
      {
        path: "sideMenu",
        message: "it is not a side menu (areas, roles with the admin's, settings: SideMenu)",
      },
    ];
  }
  const issues: ProductIssue[] = [];
  const issue = (path: string, message: string) =>
    issues.push({ path: `sideMenu.${path}`, message });

  const offered = new Set(
    menu.places.flatMap((p) => p.holds.flatMap((tab) => tabItems(tab).map(itemKey))),
  );
  const heldAt = new Map<string, string>();
  /** The lists a saved view stands for on a page with views: their way in is that page. */
  const viewed = new Set<string>();
  const hold = (item: PlaceItem, at: string, views: boolean) => {
    const key = itemKey(item);
    const list = "list" in item && item.view ? itemKey({ list: item.list }) : null;
    if (views && list && !offered.has(key) && offered.has(list)) {
      viewed.add(list);
      const why = facts?.missing(item);
      if (why) issue(at, why);
    } else if (!offered.has(key)) issue(at, `holds ${key}, which is in none of the menu's places`);
    const before = heldAt.get(key);
    if (before) issue(at, `${key} is held twice: here and at ${before} (U2, one way in)`);
    else heldAt.set(key, at);
  };

  const areas = new Map<string, string[]>();
  const pageKeys = new Set<string>();
  for (const area of side.areas) {
    const at = `areas.${area.key}`;
    if (!KEY_RE.test(area.key)) issue(at, `"${area.key}" is not an area key (camelCase)`);
    if (areas.has(area.key)) issue(at, `area "${area.key}" is declared twice`);
    areas.set(
      area.key,
      area.pages.map((p) => p.key),
    );
    if (!words(area.label)) issue(at, "an area has a label");
    if (!ICON_RE.test(area.icon)) issue(at, `"${area.icon}" is not a lucide icon name`);
    if (area.pages.length === 0) issue(at, "an area has at least one page");
    if (area.pages.length > SIDE_PAGES_MAX) {
      issue(at, `an area has ${SIDE_PAGES_MAX} pages at most, not ${area.pages.length}`);
    }
    if (area.settings) {
      if (!words(area.settings.label)) issue(at, "its settings link has words");
      if (!knownGroup(menu, area.settings.group)) {
        issue(at, `its settings "${area.settings.group}" is not a place or a slice`);
      }
    }
    for (const page of area.pages) {
      const pageAt = `${at}.${page.key}`;
      if (!KEY_RE.test(page.key)) issue(pageAt, `"${page.key}" is not a page key (camelCase)`);
      if (pageKeys.has(page.key)) issue(pageAt, `page "${page.key}" is declared twice`);
      pageKeys.add(page.key);
      if (!words(page.label)) issue(pageAt, "a page has a label");
      if (page.holds.length === 0) issue(pageAt, "a page holds at least one thing");
      // On a phone the tabs, or the buttons of its views, are a row under the area's pages.
      if (area.pages.length > 1 && page.holds.length > 1) {
        for (const tab of page.holds) {
          if (tab.label?.trim().toLowerCase() === page.label.trim().toLowerCase()) {
            issue(pageAt, `its tab "${tab.label}" has the page's own name`);
          }
        }
      }
      for (const tab of page.holds) {
        for (const item of tabItems(tab)) hold(item, pageAt, page.views ?? false);
      }
      checkViews(page, pageAt, issue, facts);
    }
  }

  const adds = new Set<string>();
  for (const add of side.add) {
    const at = `add.${add.key}`;
    if (!KEY_RE.test(add.key)) issue(at, `"${add.key}" is not a key (camelCase)`);
    if (adds.has(add.key)) issue(at, `"${add.key}" is declared twice`);
    adds.add(add.key);
    if (!words(add.label)) issue(at, "it has a label");
    if (!ICON_RE.test(add.icon)) issue(at, `"${add.icon}" is not a lucide icon name`);
    if ("create" in add) {
      if (!SIDE_CREATES.includes(add.create)) {
        issue(at, `"${String(add.create)}" has no form of its own (${SIDE_CREATES.join(", ")})`);
      }
    } else if (!offered.has(itemKey(add.opens))) {
      issue(at, `opens ${itemKey(add.opens)}, which is in none of the menu's places`);
    }
  }

  for (const [g, group] of side.settings.groups.entries()) {
    const at = `settings.groups[${g}]`;
    if (!words(group.label)) issue(at, "it has a label");
    for (const item of group.items) {
      if (!words(item.label)) issue(at, "a line has a label");
      if ("setting" in item && !SIDE_SETTINGS.includes(item.setting)) {
        issue(at, `"${item.setting}" is not one of core's settings pages`);
      }
      if ("group" in item && !knownGroup(menu, item.group)) {
        issue(at, `"${item.group}" is not a place or a slice`);
      }
      if ("platform" in item && !isPlatformPageId(item.platform)) {
        issue(at, `"${String(item.platform)}" is not a Platform page`);
      }
      if ("access" in item && !Object.hasOwn(ACCESS_PAGES, item.access)) {
        issue(at, `"${String(item.access)}" is not a page of People and access`);
      }
      // A page here may be in an area too (TV screens): the line leads there.
      if ("page" in item) {
        const key = itemKey(item.page);
        if (!offered.has(key)) issue(at, `leads to ${key}, which is in none of the menu's places`);
        if (!heldAt.has(key)) heldAt.set(key, at);
      }
    }
  }
  if (!words(side.settings.back)) issue("settings.back", "the way back has words");
  if (side.settings.groups.filter((g) => g.rest).length !== 1) {
    issue("settings.groups", "one group lists the settings no line names (rest)");
  }

  for (const key of offered) {
    if (key === `core ${SIDE_SETTINGS_PAGE}` || heldAt.has(key) || viewed.has(key)) continue;
    issue("areas", `${key} is in the menu's places and on no page of the side menu`);
  }

  const order = side.areas.map((a) => a.key);
  for (const [role, held] of Object.entries(side.roles)) {
    const at = `roles.${role}`;
    // The same roles the menu names: a role is never known to one and not the other.
    if (role !== SIDE_MANAGER && !Object.hasOwn(menu.menus, role))
      issue(at, `"${role}" is no role of the menu`);
    const mine = held.areas.map((a) => (typeof a === "string" ? { key: a, pages: null } : a));
    if (mine.length + 1 > SIDE_AREAS_MAX) {
      issue(at, `${SIDE_AREAS_MAX} areas at most with Settings, not ${mine.length + 1}`);
    }
    // One name, one place, in what a role sees: two roles may each have a "Time off".
    const said = new Set<string>(["settings"]);
    const name = (label: string) => {
      const lower = label.trim().toLowerCase();
      if (said.has(lower)) issue(at, `"${label}" names two of its areas or pages`);
      said.add(lower);
    };
    let last = -1;
    for (const { key, pages } of mine) {
      const known = areas.get(key);
      if (!known) {
        issue(at, `there is no area "${key}"`);
        continue;
      }
      const i = order.indexOf(key);
      if (i <= last) issue(at, `area "${key}" is out of the menu's order, or named twice`);
      last = Math.max(last, i);
      const area = side.areas[i] as SideArea;
      name(area.label);
      // An area of one page is that page: it says the same.
      if (area.pages.length > 1) {
        for (const page of area.pages) if (!pages || pages.includes(page.key)) name(page.label);
      }
      if (!pages) continue;
      if (pages.length === 0) issue(at, `area "${key}" is given no page`);
      let lastPage = -1;
      for (const page of pages) {
        const p = known.indexOf(page);
        if (p < 0) issue(at, `area "${key}" has no page "${page}"`);
        else if (p <= lastPage) issue(at, `page "${page}" is out of order, or named twice`);
        lastPage = Math.max(lastPage, p);
      }
    }
    if (new Set(held.add).size !== held.add.length) issue(at, "something to add is given twice");
    for (const key of held.add) {
      if (!adds.has(key)) issue(at, `there is nothing to add called "${key}"`);
    }
    if (held.bar.length > SIDE_BAR_MAX) issue(at, `${SIDE_BAR_MAX} along the foot at most`);
    if (new Set(held.bar).size !== held.bar.length) issue(at, "an area is along the foot twice");
    for (const key of held.bar) {
      if (!mine.some((a) => a.key === key)) {
        issue(at, `"${key}" is along the foot and not an area of the role`);
      }
    }
  }
  return issues;
}

/** A page's views: what each says exists, and the mixed list has something in it. */
function checkViews(
  page: SidePage,
  at: string,
  issue: (path: string, message: string) => void,
  facts: SideFacts | undefined,
): void {
  const columns = new Set(page.all?.columns.map((c) => c.key));
  const rows = page.holds.filter((tab) => tab.row);
  if (page.all && !page.views) issue(at, "only a page with views has a mixed list (views)");
  if (page.all && !words(page.all.label)) issue(at, "its mixed list has a label");
  if (page.all?.add !== undefined && !words(page.all.add)) issue(at, "its add button has words");
  if (page.all && columns.size !== page.all.columns.length) issue(at, "two columns share a key");
  // One list alone is that list's own view, unless search is all that opens it.
  if (page.all && rows.length < 2 && !rows.some((tab) => tab.shown === "search")) {
    issue(at, "its mixed list has fewer than two lists in it (row)");
  }
  const said = new Set(page.all ? [page.all.label.trim().toLowerCase()] : []);
  for (const tab of page.holds) {
    const items = tabItems(tab);
    const item = items[0];
    if (!item) continue;
    const name = tab.label ?? itemKey(item);
    const extra = tab.shown ?? tab.count ?? tab.row ?? tab.reads;
    if (extra !== undefined && !page.views) {
      issue(at, `${name} says how it is shown, on a page without views (views)`);
      continue;
    }
    if (!page.views) continue;
    if (items.length > 1) issue(at, `${name} is one view, of one thing`);
    if (tab.label && tab.shown !== "search") {
      const lower = tab.label.trim().toLowerCase();
      if (said.has(lower)) issue(at, `two of its views are "${tab.label}"`);
      said.add(lower);
    }
    if (tab.reads && !("screen" in item)) issue(at, `${name} reads a list, and is no screen`);
    const list = "list" in item ? item.list : tab.reads?.list;
    const core = "core" in item ? item.core : null;
    if (tab.reads) {
      const why =
        facts?.missing({ list: tab.reads.list }) ??
        facts?.missingField(tab.reads.list, tab.reads.where.field);
      if (why) issue(at, why);
    }
    // A number is known only for a list, or a core page that has one.
    if ((tab.count || tab.shown === "any") && !list && !(core && SIDE_COUNT_PAGES.includes(core))) {
      issue(at, `${name} has nothing to count`);
    }
    if (!tab.row) continue;
    if (!page.all) issue(at, `${name} has lines in a mixed list the page does not have (all)`);
    if (!words(tab.row.kind)) issue(at, `${name} says what one of it is (row.kind)`);
    // What its lines can say that is no field: a list's, or the few of a core page that has lines.
    const says = list ? SIDE_LIST_CELLS : core ? SIDE_ROW_PAGES[core] : undefined;
    if (!says) issue(at, `${name} has no lines for a mixed list`);
    for (const key of Object.keys(tab.row.cells ?? {})) {
      if (!columns.has(key)) issue(at, `${name} fills "${key}", which is no column`);
      if (key === page.all?.columns[0]?.key) {
        issue(at, `${name} fills "${key}", the first column, which is its name (row.name)`);
      }
    }
    if (!says) continue;
    const named = Object.values(tab.row.cells ?? {}).filter((field) => !says.includes(field));
    // The host keeps when a record was made: it is no field of a pack's.
    const since = tab.row.at === "createdAt" && list ? undefined : tab.row.at;
    for (const field of [tab.row.name, since, ...named]) {
      if (field === undefined) continue;
      if (!list || field.startsWith("#")) {
        issue(at, `${name} has no "${field}" to show in a mixed list`);
        continue;
      }
      const why = facts?.missingField(list, field);
      if (why) issue(at, why);
      else if (field === since && facts && !facts.isDate(list, field)) {
        issue(at, `${name} stands in the list by "${field}", which is no date (row.at)`);
      }
    }
  }
}

/** Whether Settings → Your business may have a group under `key`: a place's, or a slice's. */
function knownGroup(menu: Menu, key: string): boolean {
  return menu.places.some((p) => p.key === key) || (menu.slices ?? []).some((s) => s.key === key);
}
