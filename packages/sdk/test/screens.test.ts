// A shipped pack's staff screens (stage 47, ADR 0660): what the contract checks of a declaration.
// Each names a web block of its own pack and a component, is gated by one or more of its own
// tools (at least one for staff only), and a record screen sits on one of its objects or a base
// one. That the block and the export exist is the admin's build's check; that only a shipped pack
// declares screens is the host's (core's checkManifest).
import { describe, expect, it } from "vitest";
import {
  defineExtension,
  defineTool,
  placeLabel,
  screenGateFingerprint,
  toManifest,
  validateManifest,
  z,
} from "../src/index.ts";

const tool = (extra: Record<string, unknown> = {}) =>
  defineTool({
    description: "Fixture: a tool a screen calls.",
    input: z.object({}),
    output: z.object({}),
    risk: "read",
    handler: () => ({}),
    ...extra,
  });

function pack(screens: Record<string, unknown>) {
  return defineExtension({
    id: "desk",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "name",
        fields: { name: { type: "text", label: "Name" } },
      },
    },
    tools: {
      day: tool(),
      book: tool({ risk: "write" }),
      timetable: tool({ audiences: ["customer", "public"] }),
      both: tool({ audiences: ["staff", "customer"] }),
    },
    screens: screens as never,
  });
}

const issues = (screens: Record<string, unknown>) =>
  validateManifest(toManifest(pack(screens))).issues.map((i) => `${i.path}: ${i.message}`);

const ok = {
  label: "Front desk",
  block: "desk-front",
  export: "FrontDesk",
  width: "narrow",
  skeleton: "list",
  place: { key: "frontDesk", order: 10 },
  opens: ["day", "book"],
};

describe("a pack's screens (ADR 0660)", () => {
  it("a good declaration passes, and the manifest carries it", () => {
    expect(issues({ front: ok })).toEqual([]);
    const record = {
      ...ok,
      place: undefined,
      record: { object: "desk.visit", as: "visitId", tab: "visits" },
    };
    expect(
      issues({
        visit: record,
        person: { ...record, record: { object: "person", as: "personId", tab: "visits" } },
      }),
    ).toEqual([]);
    const manifest = toManifest(pack({ front: ok }));
    expect(manifest.screens).toEqual({ front: ok });
    // No screens, no key: an old manifest is unchanged.
    expect("screens" in toManifest(pack({}))).toBe(false);
  });

  it("may name other packs whose hooks it is given, never itself or one twice (ADR 1385)", () => {
    expect(issues({ front: { ...ok, uses: ["rostering"] } })).toEqual([]);
    expect(
      toManifest(pack({ front: { ...ok, uses: ["rostering"] } })).screens?.front?.uses,
    ).toEqual(["rostering"]);
    expect(issues({ front: { ...ok, uses: ["desk", "Roster", "shop", "shop"] } })).toEqual([
      "screens.front.uses.0: A screen is always given its own pack's hooks",
      'screens.front.uses.1: "Roster" is not a pack\'s id',
      'screens.front.uses.3: "shop" is named twice',
    ]);
  });

  it("may name packs it does without where they are not installed (ADR 1385, stage 158)", () => {
    const front = { ...ok, uses: ["rostering"], usesIfInstalled: ["memberships"] };
    expect(issues({ front })).toEqual([]);
    expect(toManifest(pack({ front })).screens?.front?.usesIfInstalled).toEqual(["memberships"]);
    expect(issues({ front: { ...front, usesIfInstalled: ["desk", "rostering"] } })).toEqual([
      "screens.front.usesIfInstalled.0: A screen is always given its own pack's hooks",
      'screens.front.usesIfInstalled.1: "rostering" is named twice',
    ]);
  });

  it("refuses an empty gate, another pack's tool, and an unknown one", () => {
    expect(issues({ front: { ...ok, opens: [] } })).toEqual([
      "screens.front.opens: A screen names at least one tool (opens) or object (writes) that gates it",
    ]);
    expect(issues({ front: { ...ok, opens: ["x.other.book"] } })).toEqual([
      'screens.front.opens.0: "x.other.book" is not a tool of this pack: a screen is gated by its own pack\'s tools',
      "screens.front.opens: A screen's gate names at least one tool for staff only: a tool open to customers or the public is never the only gate",
    ]);
    expect(issues({ front: { ...ok, opens: ["day", "nope"] } })).toEqual([
      'screens.front.opens.1: "nope" is not a tool of this pack: a screen is gated by its own pack\'s tools',
    ]);
  });

  it("refuses a customer's or the public's tool as the only gate", () => {
    expect(issues({ front: { ...ok, opens: ["both"] } })).toEqual([
      "screens.front.opens: A screen's gate names at least one tool for staff only: a tool open to customers or the public is never the only gate",
    ]);
    // A tool staff cannot call at all is never a gate.
    expect(issues({ front: { ...ok, opens: ["day", "timetable"] } })).toEqual([
      'screens.front.opens.1: "timetable" is not for staff, so no member of staff could open this screen',
    ]);
    // Beside a staff-only tool, one staff and customers share is fine.
    expect(issues({ front: { ...ok, opens: ["day", "both"] } })).toEqual([]);
  });

  it("names a web block of this pack, never a native one or another pack's", () => {
    for (const block of ["other-front", "desk-native-front", "Desk", "desk"]) {
      expect(issues({ front: { ...ok, block } })).toEqual([
        `screens.front.block: "${block}" must be a web block of this pack (desk-<name>, never a native one or another pack's)`,
      ]);
    }
    expect(issues({ front: { ...ok, export: "frontDesk" } })).toEqual([
      'screens.front.export: "frontDesk" must be the name of a component (PascalCase)',
    ]);
  });

  it("puts a record screen on this pack's object or a base one", () => {
    expect(
      issues({ front: { ...ok, record: { object: "other.visit", as: "visitId", tab: "visits" } } }),
    ).toEqual([
      'screens.front.record.object: "other.visit" must be an object of this pack (desk.<object>) or of one it names in uses, person or organisation',
    ]);
    expect(
      issues({ front: { ...ok, record: { object: "task", as: "taskId", tab: "visits" } } }),
    ).toEqual([
      'screens.front.record.object: "task" must be an object of this pack (desk.<object>) or of one it names in uses, person or organisation',
    ]);
    expect(
      issues({ front: { ...ok, record: { object: "desk.visit", as: "visit-id", tab: "visits" } } }),
    ).toEqual(['screens.front.record.as: "visit-id" must be a camelCase prop']);
    // Of a pack it reads (ADR 2071): Levels, on a class of Bookings.
    expect(
      issues({
        front: {
          ...ok,
          uses: ["other"],
          record: { object: "other.visit", as: "visitId", tab: "visits" },
        },
      }),
    ).toEqual([]);
  });

  it("may be gated by an object of this pack it writes, instead of or beside tools", () => {
    const { opens: _opens, ...noTools } = ok;
    expect(issues({ front: { ...noTools, writes: ["desk.visit"] } })).toEqual([]);
    expect(issues({ front: { ...noTools, writes: ["person"] } })).toEqual([
      'screens.front.writes.0: "person" must be an object of this pack (desk.<object>)',
    ]);
    // A write gates it as staff's, so a shared tool beside it is fine.
    expect(issues({ front: { ...ok, opens: ["both"], writes: ["desk.visit"] } })).toEqual([]);
    expect(
      toManifest(pack({ front: { ...noTools, writes: ["desk.visit"] } })).screens?.front,
    ).toEqual({
      ...noTools,
      opens: [],
      writes: ["desk.visit"],
    });
  });

  // ADR 1260: a screen as the page of an object's records.
  it("may be the page of an object it writes, one screen an object, never a record screen", () => {
    const { opens: _opens, ...noTools } = ok;
    const page = { object: "desk.visit" };
    const front = { ...noTools, writes: ["desk.visit"], page };
    expect(issues({ front })).toEqual([]);
    expect(toManifest(pack({ front })).screens?.front?.page).toEqual(page);
    expect(issues({ front: { ...ok, page } })).toEqual([
      'screens.front.page.object: "desk.visit" must be one of the objects this screen writes: a record\'s page is where it is changed',
    ]);
    expect(issues({ front, back: { ...front, export: "Back" } })).toEqual([
      'screens.back.page.object: "desk.visit" already has its page: screens.front',
    ]);
    expect(
      issues({
        front: { ...front, record: { object: "desk.visit", as: "visitId", tab: "visits" } },
      }),
    ).toEqual([
      "screens.front.page: A record screen is a tab on a record's page, never the page itself",
    ]);
    // The gate fingerprint holds it only when it is set: a pack without one keeps its own.
    const without = { ...noTools, writes: ["desk.visit"] };
    expect(screenGateFingerprint(toManifest(pack({ front })))).not.toBe(
      screenGateFingerprint(toManifest(pack({ front: without }))),
    );
    expect(screenGateFingerprint(toManifest(pack({ front: without })))).not.toContain("page");
  });

  it("a record screen may be gated by tools staff share with customers (a staff record page)", () => {
    const record = { object: "desk.visit", as: "visitId", tab: "visits" };
    expect(issues({ front: { ...ok, opens: ["both"], record } })).toEqual([]);
    // A tool staff cannot call is never a gate, on a record page either.
    expect(issues({ front: { ...ok, opens: ["timetable"], record } })).toEqual([
      'screens.front.opens.0: "timetable" is not for staff, so no member of staff could open this screen',
    ]);
  });

  it("a manifest's gate fingerprint changes with anything a gate is judged by", () => {
    const m = toManifest(pack({ front: ok }));
    const base = screenGateFingerprint(m);
    expect(base).toBeTypeOf("string");
    expect(screenGateFingerprint(toManifest(pack({})))).toBeNull();
    // The same manifest, keys in another order: the same.
    expect(screenGateFingerprint(JSON.parse(JSON.stringify(m)))).toBe(base);
    const changed = (change: (c: typeof m) => void) => {
      const copy = structuredClone(m);
      change(copy);
      return screenGateFingerprint(copy);
    };
    expect(changed((c) => (c.id = "other"))).not.toBe(base);
    expect(
      changed((c) => {
        if (c.screens?.front) c.screens.front.opens = ["day"];
      }),
    ).not.toBe(base);
    expect(
      changed((c) => ((c.tools.book as { permission?: string }).permission = "desk:x")),
    ).not.toBe(base);
    expect(
      changed((c) => ((c.tools.day as { audiences?: string[] }).audiences = ["public"])),
    ).not.toBe(base);
    expect(changed((c) => (c.restricted = ["desk:x"]))).not.toBe(base);
    // A tool no gate names, or a description, changes nothing.
    expect(changed((c) => ((c.tools.both as { risk: string }).risk = "write"))).toBe(base);
    expect(changed((c) => (c.description = "Another description"))).toBe(base);
  });

  // Stage 79, ADR 1000: placement gates nothing, so a host goes on listing a pack's screens
  // whatever place they are moved to.
  it("a screen's placement is not part of the gate fingerprint", () => {
    const m = toManifest(pack({ front: ok }));
    const base = screenGateFingerprint(m);
    const placed = (place: unknown) =>
      screenGateFingerprint(toManifest(pack({ front: { ...ok, place } })));
    expect(placed({ key: "people", order: 10 })).toBe(base);
    expect(placed({ key: "frontDesk", order: 90 })).toBe(base);
    expect(placed(undefined)).toBe(base);
    // A manifest stored before the change, with `nav`, reads the same too.
    const stored = structuredClone(m) as unknown as { screens: Record<string, unknown> };
    stored.screens.front = { ...ok, place: undefined, nav: { group: "Desk", order: 10 } };
    expect(screenGateFingerprint(stored as never)).toBe(base);
    // What the gate is judged by still changes it.
    expect(placed({ key: "frontDesk", order: 10 })).not.toBe(
      screenGateFingerprint(toManifest(pack({ front: { ...ok, opens: ["day"] } }))),
    );
  });

  it("a screen suggests a place by key, and `nav` is refused by name", () => {
    expect(issues({ front: { ...ok, place: { key: "people" } } })).toEqual([]);
    const { place: _place, ...unplaced } = ok;
    expect(issues({ front: { ...unplaced, nav: { group: "Desk", order: 10 } } })).toEqual([
      "screens.front.nav: `nav` was replaced by `place: { key, order }` (ADR 1000): a screen suggests a place, and no longer names a section of its own",
    ]);
    for (const key of ["Front desk", "front-desk", "Desk", ""]) {
      expect(issues({ front: { ...ok, place: { key } } })).toEqual([
        "screens.front.place.key: A place key is one camelCase word of letters and digits, starting lowercase (bookings, people)",
      ]);
    }
    // The manifest as a host reads it: a heading of the pack's own is refused, never kept.
    const raw = {
      ...toManifest(pack({})),
      screens: { front: { ...ok, place: { key: "people", group: "Desk" } } },
    };
    expect(validateManifest(raw).issues.map((i) => `${i.path}: ${i.message}`)).toEqual([
      'screens.front.place: Unrecognized key: "group"',
    ]);
  });

  it("a screen is the pack's settings page: one at most, in no menu, only for a pack with settings (ADR 2132)", () => {
    const { place: _place, ...unplaced } = ok;
    const page = { ...unplaced, onSettings: true };
    const settings = { days: { type: "number", label: "Days" } } as const;
    const found = (screens: Parameters<typeof pack>[0]) =>
      validateManifest(toManifest({ ...pack(screens), settings })).issues.map(
        (i) => `${i.path}: ${i.message}`,
      );
    expect(found({ front: page })).toEqual([]);
    expect(toManifest(pack({ front: page })).screens?.front?.onSettings).toBe(true);
    expect(toManifest(pack({ front: ok })).screens?.front).not.toHaveProperty("onSettings");
    expect(issues({ front: page })).toEqual([
      "screens.front.onSettings: The pack has no settings for this page to change",
    ]);
    expect(found({ front: { ...ok, onSettings: true } })).toEqual([
      "screens.front.onSettings: The pack's settings page is in Settings: it is no place in the menu, no part of Today and no record's page",
    ]);
    expect(found({ front: page, back: page })).toEqual([
      "screens.back.onSettings: The pack already has its settings page: screens.front",
    ]);
    // Where a screen sits gates nothing.
    expect(screenGateFingerprint(toManifest(pack({ front: page })))).toBe(
      screenGateFingerprint(toManifest(pack({ front: unplaced }))),
    );
  });

  it("a screen suggests itself as a part of Today, and a record screen never does (ADR 1410)", () => {
    const { place: _place, ...unplaced } = ok;
    const today = { ...unplaced, onToday: { lead: true, order: 10 } };
    expect(issues({ front: today })).toEqual([]);
    // With a place too: a part of Today and a page of its own.
    expect(issues({ front: { ...ok, onToday: {} } })).toEqual([]);
    expect(toManifest(pack({ front: today })).screens?.front?.onToday).toEqual({
      lead: true,
      order: 10,
    });
    expect(toManifest(pack({ front: ok })).screens?.front).not.toHaveProperty("onToday");
    expect(
      issues({
        front: { ...today, record: { object: "desk.visit", as: "visitId", tab: "bookings" } },
      }),
    ).toEqual([
      "screens.front.onToday: A screen on Today is about the day: a record screen or a record's page is never a part of it",
    ]);
    const raw = {
      ...toManifest(pack({})),
      screens: { front: { ...ok, onToday: { above: true } } },
    };
    expect(validateManifest(raw).issues.map((i) => `${i.path}: ${i.message}`)).toEqual([
      'screens.front.onToday: Unrecognized key: "above"',
    ]);
    // Where a screen sits gates nothing: the fingerprint is the same with or without it.
    expect(screenGateFingerprint(toManifest(pack({ front: { ...ok, onToday: {} } })))).toBe(
      screenGateFingerprint(toManifest(pack({ front: ok }))),
    );
  });

  it("a place with no name of its own reads as its key's words", () => {
    expect(placeLabel("people")).toBe("People");
    expect(placeLabel("frontDesk")).toBe("Front desk");
  });

  it("names its page width, one of the three (ADR 1316)", () => {
    for (const width of ["wide", "standard", "narrow"]) {
      expect(issues({ front: { ...ok, width } })).toEqual([]);
      expect(toManifest(pack({ front: { ...ok, width } })).screens?.front?.width).toBe(width);
    }
    // A screen that names none (a pack written before the rule) is told what to write.
    const { width: _none, ...before } = ok;
    const [missing, ...rest] = issues({ front: before });
    expect(missing).toMatch(/^screens\.front\.width: A screen names its page width: "wide"/);
    expect(rest).toEqual([]);
    // A width from before the three, or any other word, is refused by the schema.
    expect(issues({ front: { ...ok, width: "fluid" } }).join("\n")).toMatch(
      /^screens\.front\.width: /,
    );
  });

  it("names the shape it loads in, one of the shared skeletons (ADR 2900)", () => {
    for (const skeleton of ["board", "table", "calendar", "form", "record", "cards", "list"]) {
      expect(issues({ front: { ...ok, skeleton } })).toEqual([]);
      expect(toManifest(pack({ front: { ...ok, skeleton } })).screens?.front?.skeleton).toBe(
        skeleton,
      );
    }
    const { skeleton: _none, ...before } = ok;
    const [missing, ...rest] = issues({ front: before });
    expect(missing).toMatch(/^screens\.front\.skeleton: /);
    expect(rest).toEqual([]);
    expect(issues({ front: { ...ok, skeleton: "spinner" } }).join("\n")).toMatch(
      /^screens\.front\.skeleton: /,
    );
  });

  it("refuses a bad key and fields it does not know", () => {
    expect(issues({ "front-desk": ok })).toEqual([
      'screens.front-desk: Screen name "front-desk" must be camelCase',
    ]);
    // The manifest as a host reads it: a key it does not know is refused, never kept.
    const raw = {
      ...toManifest(pack({})),
      screens: { front: { ...ok, props: { date: "today" } } },
    };
    expect(validateManifest(raw).issues.map((i) => `${i.path}: ${i.message}`)).toEqual([
      'screens.front: Unrecognized key: "props"',
    ]);
  });
});
