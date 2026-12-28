// Named record tabs in the contract (stage 79 step 9, ADR 1000, U26): a record tab and a record
// screen name the tab of the record page they are a section of, by a key packs share. The check
// tells an author who names none what to write; a manifest stored before keys still reads.
import { describe, expect, it } from "vitest";
import {
  defineExtension,
  type ExtensionManifest,
  manifestSchema,
  RECORD_TAB_KEYS,
  screenGateFingerprint,
  screenIssues,
  tabLabel,
  toManifest,
  validateManifest,
} from "../src/index.ts";

function extension(tab: Record<string, unknown>, panel: Record<string, unknown> = {}) {
  return defineExtension({
    id: "desk",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person" },
        },
      },
    },
    recordTabs: {
      personVisits: {
        label: "Visits",
        on: "person",
        view: { type: "table", object: "desk.visit", relation: "person" },
        ...tab,
      } as never,
    },
    recordPanels: {
      lastVisits: {
        label: "Last visits",
        on: "person",
        view: { type: "table", object: "desk.visit", relation: "person" },
        ...panel,
      } as never,
    },
  });
}

const issues = (tab: Record<string, unknown>, panel: Record<string, unknown> = {}) =>
  validateManifest(toManifest(extension(tab, panel))).issues.map((i) => `${i.path}: ${i.message}`);

describe("named record tabs (ADR 1000)", () => {
  it("a record tab joins a tab by key, and a side panel may", () => {
    expect(issues({ tab: "bookings" })).toEqual([]);
    expect(toManifest(extension({ tab: "bookings" })).recordTabs.personVisits?.tab).toBe(
      "bookings",
    );
    expect(issues({ tab: "bookings" }, { tab: "bookings" })).toEqual([]);
  });

  it("tells an author who names no tab what to write", () => {
    expect(issues({})).toEqual([
      'recordTabs.personVisits.tab: Name the tab this is a section of (ADR 1000, U26): `tab: "<key>"`. Join a tab packs share on a person\'s page (overview, sales, bookings, training, payments, messages, paperwork), or bring a new key only for a new question about the record',
    ]);
  });

  it("refuses a key that is not one camelCase word", () => {
    expect(issues({ tab: "Front desk" })).toEqual([
      "recordTabs.personVisits.tab: A tab key is one camelCase word of letters and digits, starting lowercase (bookings, paperwork)",
    ]);
  });

  it("a table may offer linking a record by a single relation, and nothing else may", () => {
    expect(issues({ tab: "bookings", link: true })).toEqual([]);
    expect(
      toManifest(extension({ tab: "bookings", link: true })).recordTabs.personVisits?.link,
    ).toBe(true);
    expect(
      issues({
        tab: "bookings",
        link: true,
        view: { type: "board", object: "desk.visit", relation: "person", groupBy: "name" },
      }),
    ).toContain("recordTabs.personVisits.link: link is offered on a table view only");
    expect(
      issues({
        tab: "bookings",
        link: true,
        view: { type: "table", object: "person", relation: "parent" },
      }),
    ).toContain(
      "recordTabs.personVisits.link: link sets a relation of one of this extension's own objects",
    );
  });

  it("reads a manifest stored before tab keys", () => {
    const stored = toManifest(extension({})) as Record<string, unknown>;
    expect(manifestSchema.safeParse(stored).success).toBe(true);
  });

  it("a record screen names its tab, outside its gate fingerprint", () => {
    const named = {
      ...toManifest(extension({ tab: "bookings" })),
      tools: { holdings: { description: "What a person holds", risk: "read" } },
      screens: {
        holdings: {
          label: "What they hold",
          block: "desk-holdings",
          export: "Holdings",
          width: "standard",
          skeleton: "list",
          opens: ["holdings"],
          record: { object: "person", as: "personId", tab: "overview" },
        },
      },
    } as unknown as ExtensionManifest;
    expect(screenIssues(named)).toEqual([]);
    const unnamed = structuredClone(named);
    delete unnamed.screens?.holdings?.record?.tab;
    expect(screenIssues(unnamed).map((i) => `${i.path}: ${i.message}`)).toEqual([
      expect.stringMatching(/^screens\.holdings\.record\.tab: Name the tab this is a section of/),
    ]);
    // Which tab a screen sits in gates nothing: moving it keeps every host's build check.
    expect(screenGateFingerprint(unnamed)).toBe(screenGateFingerprint(named));
  });

  it("a screen may sit beside the record's name instead of in a tab (ADR 1880)", () => {
    const at = (record: Record<string, unknown>) =>
      screenIssues({
        ...toManifest(extension({ tab: "bookings" })),
        tools: { holdings: { description: "What a person holds", risk: "read" } },
        screens: {
          next: {
            label: "Next step",
            block: "desk-next",
            export: "Next",
            width: "standard",
            skeleton: "list",
            opens: ["holdings"],
            record: { object: "desk.visit", as: "visitId", ...record },
          },
        },
      } as unknown as ExtensionManifest).map((i) => i.path);
    expect(at({ at: "header" })).toEqual([]);
    expect(at({ at: "header", tab: "overview" })).toEqual(["screens.next.record.tab"]);
    expect(at({})).toEqual(["screens.next.record.tab"]);
    // A person's page is every pack's: no one of them has its header.
    expect(at({ object: "person", at: "header" })).toEqual(["screens.next.record.at"]);
  });

  it("labels a key by its words when no preset does", () => {
    expect(RECORD_TAB_KEYS[0]).toBe("overview");
    expect(tabLabel("paperwork")).toBe("Paperwork");
    expect(tabLabel("myBookings")).toBe("My bookings");
  });
});

describe("how a pack lays its record page out (ADR 1880)", () => {
  const page = (recordPage: unknown) => {
    const made = extension({ tab: "bookings" }) as unknown as {
      objects: { visit: Record<string, unknown> };
    };
    made.objects.visit.recordPage = recordPage;
    return validateManifest(toManifest(made as never))
      .issues.filter((i) => i.path.includes("recordPage"))
      .map((i) => `${i.path}: ${i.message}`);
  };

  it("takes tabs in order, core's sections in them and the field beside the name", () => {
    expect(
      page({
        tabs: [
          {
            key: "overview",
            holds: { fields: "Details", timeline: "History", history: "Changes" },
          },
          { key: "visits", label: "Visits" },
        ],
        badge: "name",
      }),
    ).toEqual([]);
  });

  it("refuses a tab twice, one name for two, a section in two, and what is not there", () => {
    expect(
      page({
        tabs: [
          { key: "overview", holds: { fields: "Details" } },
          { key: "overview", label: "More" },
          { key: "visits", label: "Overview", holds: { fields: "Details" } },
        ],
        badge: "stage",
        list: "everyVisit",
      }),
    ).toEqual([
      'objects.visit.recordPage.tabs.1.key: Tab "overview" is listed twice',
      'objects.visit.recordPage.tabs.2.label: Two tabs are "Overview" (U26)',
      'objects.visit.recordPage.tabs.2.holds.fields: "fields" is already in another tab',
      'objects.visit.recordPage.badge: "stage" is not a field of visit',
      'objects.visit.recordPage.list: "everyVisit" is not a screen of this extension with its own place',
    ]);
  });
});
