// The one side menu's reading of the host's answer (ADR 2700): where a page is in it, what search
// finds, and the way back. What the answer holds for each role is the host's, tested there
// (packages/core/test/side-menu.test.ts); the frame in a browser is e2e/side-menu.
import {
  type PageFrame,
  PageFrameContext,
  PageHeader,
} from "@composable-os/ui/components/page-layout";
import {
  FootBar,
  FootBarItem,
  SideArea,
  SideItem,
  SidePage,
  SidePages,
  SideToggle,
} from "@composable-os/ui/components/side-shell";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { searchWords } from "../src/components/frame/side-frame.tsx";
import { PREFERENCES } from "../src/components/user-menu.tsx";
import { type MixedPage, mixedLines } from "../src/lib/mixed-list.ts";
import {
  areaAt,
  areaOfRecord,
  findResults,
  isPage,
  isView,
  locationOf,
  type MySide,
  type MySideArea,
  type MySidePage,
  type MySideTab,
  nextTrail,
  OWN_PREFERENCES,
  onePerAddress,
  pageName,
  type SideResult,
  type Step,
  sideAt,
  sideResults,
  viewsOf,
  wordsAt,
} from "../src/lib/side.ts";

/** A page of one tab for each route; a tab of `[label, route]`. */
const page = (
  key: string,
  label: string,
  tabs: [string, string][],
  words: string[] = [],
): MySidePage => ({
  key,
  label,
  icon: null,
  group: null,
  words,
  tabs: tabs.map(([tab, route]) => ({
    key: route,
    label: tab,
    parts: [{ kind: "screen" as const, ref: route, label: tab, route }],
    keywords: [],
    view: null,
  })),
  views: false,
  columns: null,
  add: null,
  oldest: false,
});

const area = (
  key: string,
  label: string,
  pages: MySidePage[],
  settings: MySideArea["settings"] = null,
): MySideArea => ({ key, label, icon: null, line: false, pages, settings, packs: [] });

const SIDE: MySide = {
  areas: [
    area("today", "Today", [
      page("todayPage", "Today", [
        ["Today", "/"],
        ["Tasks", "/tasks"],
      ]),
    ]),
    area(
      "classes",
      "Classes",
      [
        page(
          "timetable",
          "Timetable",
          [
            ["Timetable", "/s/bookings/timetable"],
            ["Bookings", "/x/bookings.booking"],
          ],
          ["calendar"],
        ),
        page("events", "Events", [["Events", "/x/ticketing.event"]]),
      ],
      { label: "Class settings", route: "/settings/business/classes" },
    ),
    area("members", "Members", [
      page("everyone", "Everyone", [["Everyone", "/people"]], ["people", "memberships"]),
    ]),
    area("money", "Money", [page("overdue", "Overdue", [["Overdue", "/owing"]], ["owes money"])]),
  ],
  add: [
    {
      key: "member",
      label: "Member",
      icon: "user-plus",
      create: "person",
      route: null,
      form: false,
    },
  ],
  bar: ["today", "classes", "members"],
  more: true,
  settings: {
    route: "/settings",
    back: "Back to the gym",
    groups: [
      {
        label: "Your business",
        entries: [
          { label: "Business details", route: "/settings/general", words: [], under: [] },
          {
            label: "Classes",
            route: "/settings/business/classes",
            words: [],
            under: [{ label: "Class types", route: "/x/bookings.classtype" }],
          },
        ],
      },
      {
        label: "System",
        entries: [{ label: "Features", route: "/extensions", words: ["packs"], under: [] }],
      },
    ],
  },
};

const at = (href: string) => sideAt(SIDE, locationOf(href));
const none = () => [];

describe("where a page is in the menu", () => {
  it("is its area and page, whichever of the page's tabs is open", () => {
    expect(at("/x/bookings.booking")).toMatchObject({
      kind: "area",
      area: { key: "classes" },
      page: { key: "timetable" },
      tab: { label: "Bookings" },
      exact: true,
    });
    expect(at("/")).toMatchObject({ area: { key: "today" }, exact: true });
  });

  it("is the area of its list for a record, and not the page itself", () => {
    expect(at("/people/per_1")).toMatchObject({ area: { key: "members" }, exact: false });
    expect(at("/s/bookings/timetable?record=x")).toMatchObject({
      area: { key: "classes" },
      exact: false,
    });
    expect(isPage(SIDE, locationOf("/people"))).toBe(true);
    expect(isPage(SIDE, locationOf("/people/per_1"))).toBe(false);
  });

  it("is Settings for a settings page and for a list under one of its lines", () => {
    expect(at("/settings")).toMatchObject({ kind: "settings", exact: true });
    expect(at("/settings/general")).toMatchObject({
      kind: "settings",
      route: "/settings/general",
      exact: true,
    });
    expect(at("/x/bookings.classtype")).toMatchObject({
      kind: "settings",
      route: "/settings/business/classes",
    });
    expect(at("/extensions")).toMatchObject({ kind: "settings", route: "/extensions" });
  });

  it("is nowhere for a page the menu leaves out", () => {
    expect(at("/x/shop.item")).toBeNull();
    expect(at("/trash")).toBeNull();
  });

  it("keeps the business's Settings apart from a person's own preferences (U15)", () => {
    expect([...OWN_PREFERENCES].sort()).toEqual(PREFERENCES.map((p) => p.to).sort());
    for (const own of OWN_PREFERENCES) expect(at(own), own).toBeNull();
  });

  it("without Settings, a settings address is nowhere", () => {
    expect(sideAt({ ...SIDE, settings: null }, locationOf("/settings/general"))).toBeNull();
  });
});

describe("search over the menu", () => {
  const all = sideResults(SIDE, none);
  const labels = (query: string) => findResults(all, query).map((r) => r.label);

  it("finds a page by its name, by the start of a word and by its old names", () => {
    expect(labels("over")).toEqual(["Overdue"]);
    expect(labels("owes money")).toEqual(["Overdue"]);
    expect(labels("calendar")).toEqual(["Timetable"]);
    expect(labels("memberships")).toEqual(["Everyone"]);
    expect(labels("verdue")).toEqual([]);
  });

  it("finds a settings line and what is under it, and says it is in Settings", () => {
    expect(findResults(all, "class types")).toMatchObject([
      { label: "Class types", hint: "Settings, Classes", route: "/x/bookings.classtype" },
    ]);
    expect(findResults(all, "packs")).toMatchObject([{ label: "Features", hint: "Settings" }]);
  });

  it("puts what the words are the name of first, and says where each is", () => {
    const found = findResults(all, "bookings");
    expect(found[0]).toMatchObject({ label: "Bookings", hint: "Classes, Timetable" });
  });

  it("holds only what the host answered, and each address once", () => {
    const answered = new Set([
      ...SIDE.areas.flatMap((a) =>
        a.pages.flatMap((p) => p.tabs.flatMap((t) => t.parts.map((part) => part.route))),
      ),
      ...(SIDE.settings?.groups ?? []).flatMap((g) =>
        g.entries.flatMap((e) => [e.route, ...e.under.map((u) => u.route)]),
      ),
    ]);
    const routes = all.flatMap((r) => (r.kind !== "add" && r.route ? [r.route] : []));
    expect(new Set(routes)).toEqual(answered);
    expect(routes).toHaveLength(answered.size);
  });

  // The menu and the palette can each have a line for one address (#1378).
  it("shows one line for an address two of them open, found by either name", () => {
    const line = (id: string, kind: SideResult["kind"], label: string, route: string | null) => ({
      id,
      kind,
      label,
      hint: null,
      icon: null,
      route,
      words: [`${id} words`],
    });
    const lines = onePerAddress([
      line("a", "page", "Time off", "/s/rostering/leave"),
      line("b", "other", "My time off", "/s/rostering/leave"),
      line("c", "add", "Time off", "/s/rostering/leave"),
      line("d", "other", "Shortcuts", null),
      line("e", "other", "Appearance", null),
    ]);
    expect(lines.map((l) => l.id)).toEqual(["a", "c", "d", "e"]);
    expect(findResults(lines, "my time off").map((l) => l.id)).toEqual(["a"]);
    // What finds a line of another kind would bring this one up for words that are not its own.
    expect(findResults(lines, "b words")).toEqual([]);
  });

  it("offers what the person may add, and nothing for no words", () => {
    expect(findResults(all, "add member")).toMatchObject([{ kind: "add" }]);
    expect(findResults(all, "  ")).toEqual([]);
  });

  it("says where a record is found", () => {
    expect(areaOfRecord(SIDE, "/people/per_1")).toBe("Members");
    expect(areaOfRecord(SIDE, "/x/shop.item/1")).toBeNull();
  });

  it("the box names people only for an account that may search them, settings only with Settings", () => {
    expect(searchWords(SIDE, true)).toBe("Search people, pages and settings");
    expect(searchWords({ ...SIDE, settings: null }, true)).toBe("Search people and pages");
    expect(searchWords(SIDE, false)).toBe("Search pages");
  });
});

describe("a page's title", () => {
  const timetable = SIDE.areas[1]?.pages[0] as MySidePage;
  const everyone = SIDE.areas[2]?.pages[0] as MySidePage;
  const title = (name: PageFrame["name"], head: { title: string; dated?: boolean }) =>
    renderToStaticMarkup(
      <PageFrameContext value={name ? { name } : {}}>
        <PageHeader {...head} count={false} />
      </PageFrameContext>,
    );
  const at = (tab: MySideTab) => locationOf(tab.parts[0]?.route ?? "/");
  const h1 = (html: string) => html.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1];

  it("is the page's name on its first tab, and another tab's own", () => {
    const [first, second] = timetable.tabs as [MySideTab, MySideTab];
    expect(pageName(timetable, first, at(first), none)?.label).toBe("Timetable");
    expect(pageName(timetable, second, at(second), none)?.label).toBe("Bookings");
  });

  it("is no name for a list opened on another view than the menu's", () => {
    const toSend = page("toSend", "Orders to send", [["To send", "/x/shop.shipment?view=toPack"]]);
    const label = (href: string) =>
      pageName(toSend, toSend.tabs[0] as MySideTab, locationOf(href), none)?.label;
    expect(label("/x/shop.shipment?view=toPack")).toBe("Orders to send");
    expect(label("/x/shop.shipment")).toBeUndefined();
    expect(label("/x/shop.shipment?view=late")).toBeUndefined();
    // A page of the whole list is that page on any view of it.
    const [, bookings] = timetable.tabs as [MySideTab, MySideTab];
    const mine = { ...at(bookings), view: "mine" };
    expect(pageName(timetable, bookings, mine, none)?.label).toBe("Bookings");
  });

  it("is what a way back says, and no more than that", () => {
    const toSend = page("toSend", "Orders to send", [["To send", "/x/shop.shipment?view=toPack"]]);
    const side = { ...SIDE, areas: [area("shop", "Shop", [toSend])] };
    expect(wordsAt(side, locationOf("/x/shop.shipment?view=toPack"))).toBe("Orders to send");
    expect(wordsAt(side, locationOf("/x/shop.shipment"))).toBeNull();
  });

  it("leaves a tab's later address its own name", () => {
    const [review] = page("review", "To review", [["Suggested", "/suggestions"]]).tabs;
    const parts = [
      ...(review?.parts ?? []),
      { kind: "core" as const, ref: "duplicates", label: "Duplicates", route: "/duplicates" },
    ];
    const tab = { ...review, label: "To review", parts } as MySideTab;
    const whole = { ...page("review", "To review", []), tabs: [tab] };
    expect(pageName(whole, tab, locationOf("/suggestions"), none)?.label).toBe("To review");
    expect(pageName(whole, tab, locationOf("/duplicates"), none)?.label).toBe("Duplicates");
  });

  it("takes the place of a name the page had before, and of no other", () => {
    const tab = everyone.tabs[0] as MySideTab;
    const name = pageName(everyone, tab, at(tab), () => ["Contacts"]) ?? undefined;
    for (const old of ["People", "Memberships", "Contacts", "Everyone"]) {
      expect(h1(title(name, { title: old })), old).toBe("Everyone");
    }
    expect(h1(title(name, { title: "Sam Reed" }))).toBe("Sam Reed");
  });

  it("stands over the days a page shows, which are still said", () => {
    const tab = timetable.tabs[0] as MySideTab;
    const name = pageName(timetable, tab, at(tab), none) ?? undefined;
    const html = title(name, { title: "Week of 28 Dec", dated: true });
    expect(h1(html)).toBe("Timetable");
    expect(html).toContain("Week of 28 Dec");
  });

  it("is the page's own where no menu names it", () => {
    for (const head of [{ title: "People" }, { title: "Week of 28 Dec", dated: true }]) {
      const html = title(undefined, head);
      expect(h1(html)).toBe(head.title);
      expect(html.split(head.title)).toHaveLength(2);
    }
    // To the letter: what says the days changes nothing by itself.
    expect(title(undefined, { title: "Week of 28 Dec", dated: true })).toBe(
      title(undefined, { title: "Week of 28 Dec" }),
    );
  });
});

describe("a page with views", () => {
  const tab = (
    label: string,
    route: string,
    view: Partial<NonNullable<MySideTab["view"]>> = {},
  ): MySideTab => ({
    key: route,
    label,
    parts: [{ kind: "list", ref: route, label, route }],
    keywords: [],
    view: { shown: "always", count: false, reads: null, core: null, row: null, ...view },
  });
  const all = tab("All", "/x/gear.item");
  const open = tab("Faults", "/x/gear.fault?view=open", { count: true });
  const cards = tab("Cards to check", "/cards", { shown: "any" });
  const faults = tab("Every fault", "/x/gear.fault", { shown: "search" });
  const gear: MySidePage = {
    ...page("gear", "Equipment", []),
    views: true,
    tabs: [all, open, cards, faults],
  };
  const side = { ...SIDE, areas: [area("gear", "Equipment", [gear])] };
  const none0 = () => undefined;
  const called = (href: string) => {
    const where = areaAt(side, locationOf(href));
    return where && pageName(gear, where.tab, locationOf(href), none)?.label;
  };

  it("has one name on every view, and its own on what only search opens", () => {
    expect(called("/x/gear.item")).toBe("Equipment");
    expect(called("/x/gear.item?view=mine")).toBe("Equipment");
    expect(called("/x/gear.fault?view=open")).toBe("Equipment");
    expect(called("/x/gear.fault")).toBe("Every fault");
    // Another saved view of a list is the whole list's, not the one a button opens.
    expect(called("/x/gear.fault?view=mine")).toBe("Every fault");
    expect(wordsAt(side, locationOf("/x/gear.fault?view=open"))).toBe("Equipment");
  });

  it("shows a button for what is always there, what there is any of and what is open", () => {
    const shown = (at: MySideTab, count?: number | null) =>
      viewsOf(gear, at, (t) => (t === cards ? count : undefined)).map((t) => t.label);
    expect(shown(all)).toEqual(["All", "Faults"]);
    expect(shown(all, 0)).toEqual(["All", "Faults"]);
    expect(shown(all, 2)).toEqual(["All", "Faults", "Cards to check"]);
    expect(shown(cards, 0)).toEqual(["All", "Faults", "Cards to check"]);
    // Not known because it could not be read: there may be some.
    expect(shown(all, null)).toEqual(["All", "Faults", "Cards to check"]);
    expect(shown(faults, 2)).toEqual([]);
    expect(viewsOf({ ...gear, tabs: [all, cards] }, all, none0)).toEqual([]);
    expect(viewsOf({ ...gear, views: false }, all, none0)).toEqual([]);
  });

  it("marks no button where the list is on a saved view none of them opens", () => {
    const at = (href: string) => {
      const where = areaAt(
        { ...side, areas: [area("gear", "Equipment", [only])] },
        locationOf(href),
      );
      return where && [where.tab.label, isView(where.tab, locationOf(href))];
    };
    const only = { ...gear, tabs: [all, open] };
    expect(at("/x/gear.fault?view=open")).toEqual(["Faults", true]);
    expect(at("/x/gear.fault?view=mine")).toEqual(["Faults", false]);
    expect(at("/x/gear.fault")).toEqual(["Faults", false]);
    expect(at("/x/gear.item?view=mine")).toEqual(["All", true]);
  });

  it("is found by each view's own words, what has no button too", () => {
    const found = findResults(sideResults(side, none), "every fault");
    expect(found).toMatchObject([{ label: "Every fault", route: "/x/gear.fault" }]);
  });
});

describe("several lists in one", () => {
  const line = (id: string, day: number) => ({ id, at: `2026-12-${day}` });
  const ids = (pages: MixedPage<ReturnType<typeof line>>[]) => mixedLines(pages).map((l) => l.id);
  const first = {
    lines: { post: [line("p1", 26), line("p2", 20)], form: [line("f1", 24), line("f2", 10)] },
    next: { post: "more" },
  };

  it("is newest first, and holds back what more reading may put a line above", () => {
    expect(ids([first])).toEqual(["p1", "f1", "p2"]);
    expect(ids([first, { lines: { post: [line("p3", 15)] }, next: {} }])).toEqual([
      "p1",
      "f1",
      "p2",
      "p3",
      "f2",
    ]);
  });

  it("is oldest first where the page asks, held back the same way", () => {
    const owed = {
      lines: { room: [line("r1", 11), line("r2", 14)], owing: [line("o1", 10), line("o2", 20)] },
      next: { room: "more" },
    };
    const read = (pages: MixedPage<ReturnType<typeof line>>[]) =>
      mixedLines(pages, true).map((l) => l.id);
    expect(read([owed])).toEqual(["o1", "r1", "r2"]);
    expect(read([owed, { lines: { room: [line("r3", 30)] }, next: {} }])).toEqual([
      "o1",
      "r1",
      "r2",
      "o2",
      "r3",
    ]);
  });

  it("is all there is once every list is read, and nothing of nothing", () => {
    expect(ids([{ ...first, next: {} }])).toHaveLength(4);
    expect(ids([])).toEqual([]);
  });
});

describe("the way back", () => {
  const classes: Step = { href: "/x/bookings.booking", label: "Bookings" };
  const sam: Step = { href: "/people/per_1", label: "Sam" };
  const move = (href: string, how: Partial<{ fresh: boolean; replace: boolean }> = {}) => ({
    href,
    page: isPage(SIDE, locationOf(href)),
    fresh: false,
    replace: false,
    ...how,
  });

  it("names each page a record was opened from, one after another", () => {
    const one = nextTrail([], classes, move("/people/per_1"));
    expect(one).toEqual([classes]);
    expect(nextTrail(one, sam, move("/x/shop.item/1"))).toEqual([classes, sam]);
  });

  it("is taken off by going back, and kept over a record's own tabs", () => {
    expect(
      nextTrail([classes, sam], { href: "/x/shop.item/1", label: "Mat" }, move(sam.href)),
    ).toEqual([classes]);
    expect(nextTrail([classes], sam, move("/people/per_1?tab=notes"))).toEqual([classes]);
  });

  it("is kept through a page left before it was drawn, which is no step of it", () => {
    const passed = { href: "/x/shop.item/1", label: null };
    const to = "/s/shop/items?record=1";
    expect(nextTrail([classes], passed, move(to, { replace: true }))).toEqual([classes]);
    expect(nextTrail([classes], passed, move(to))).toEqual([classes]);
  });

  it("starts again at a page of the menu, and for a record opened from search", () => {
    expect(nextTrail([classes], sam, move("/owing"))).toEqual([]);
    expect(nextTrail([classes], sam, move("/people/per_2", { fresh: true }))).toEqual([]);
  });

  it("calls a page by its tab's words when it has several, a settings page by its line's", () => {
    expect(wordsAt(SIDE, locationOf("/x/bookings.booking"))).toBe("Bookings");
    expect(wordsAt(SIDE, locationOf("/people"))).toBe("Everyone");
    expect(wordsAt(SIDE, locationOf("/settings/general"))).toBe("Business details");
    expect(wordsAt(SIDE, locationOf("/x/bookings.classtype"))).toBe("Class types");
    expect(wordsAt(SIDE, locationOf("/people/per_1"))).toBeNull();
  });
});

describe("the menu's parts", () => {
  it("an arrow says whether its area's pages are shown; an area of one page has none", () => {
    const html = (open: boolean) =>
      renderToStaticMarkup(
        <SideArea
          item={<SideItem href="/s">Shop</SideItem>}
          toggle={<SideToggle open={open} aria-label="Show what is in Shop" />}
          pages={
            open ? (
              <SidePages aria-label="Shop">
                <li>
                  <SidePage href="/x">Items</SidePage>
                </li>
              </SidePages>
            ) : undefined
          }
        />,
      );
    expect(html(false)).toContain('aria-expanded="false"');
    expect(html(false)).not.toContain("Items");
    expect(html(true)).toContain('aria-expanded="true"');
    expect(html(true)).toContain("Items");
    expect(
      renderToStaticMarkup(<SideArea item={<SideItem href="/r">Reports</SideItem>} />),
    ).not.toContain("aria-expanded");
  });

  it("the phone's bar is a named navigation", () => {
    const html = renderToStaticMarkup(
      <FootBar aria-label="Main">
        <FootBarItem icon={<i />} label="Menu" />
      </FootBar>,
    );
    expect(html).toMatch(/<nav[^>]*aria-label="Main"/);
    expect(html).toContain("<button");
  });
});

describe("what was opened lately", () => {
  it("is one person's: forgotten when someone else signs in, or their role changes", async () => {
    const { keepFor, openedLately, remember } = await import("../src/lib/back-trail.ts");
    keepFor("u1 admin");
    remember({ href: "/people/per_1", label: "Sam Okafor" });
    keepFor("u1 admin");
    expect(openedLately().map((s) => s.label)).toEqual(["Sam Okafor"]);
    keepFor("u2 admin");
    expect(openedLately()).toEqual([]);
    remember({ href: "/people/per_1", label: "Sam Okafor" });
    keepFor("u2 viewer");
    expect(openedLately()).toEqual([]);
  });
});
