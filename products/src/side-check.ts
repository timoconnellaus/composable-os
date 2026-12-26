// The side menu's check (ADR 2700), run by both product checks after the menu's own. It refuses:
//   - what has not a side menu's shape (side-shape.ts), which the host would refuse;
//   - more than twelve areas with Settings for a role, or more than six pages in an area;
//   - an area or page key used twice, or two areas or pages of one role with the same name (an
//     area of one page shares its page's);
//   - a tab with its page's own name, where a phone shows both rows;
//   - a page holding what the menu's places do not hold, or anything held twice (U2);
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
  SIDE_CREATES,
  SIDE_MANAGER,
  SIDE_PAGES_MAX,
  SIDE_SETTINGS,
  SIDE_SETTINGS_PAGE,
  type SideArea,
} from "./side-menu.ts";
import { isSideMenu } from "./side-shape.ts";

const KEY_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
const ICON_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

const words = (value: unknown): boolean => typeof value === "string" && value.trim().length > 0;

export function checkSideMenu(menu: Menu): ProductIssue[] {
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
  const hold = (item: PlaceItem, at: string) => {
    const key = itemKey(item);
    if (!offered.has(key)) issue(at, `holds ${key}, which is in none of the menu's places`);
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
      // On a phone the tabs are a row under the area's pages.
      if (area.pages.length > 1 && page.holds.length > 1) {
        for (const tab of page.holds) {
          if (tab.label?.trim().toLowerCase() === page.label.trim().toLowerCase()) {
            issue(pageAt, `its tab "${tab.label}" has the page's own name`);
          }
        }
      }
      for (const tab of page.holds) for (const item of tabItems(tab)) hold(item, pageAt);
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
    if (key === `core ${SIDE_SETTINGS_PAGE}` || heldAt.has(key)) continue;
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

/** Whether Settings → Your business may have a group under `key`: a place's, or a slice's. */
function knownGroup(menu: Menu, key: string): boolean {
  return menu.places.some((p) => p.key === key) || (menu.slices ?? []).some((s) => s.key === key);
}
