// Element names (ADR 1331, stage 105 step 1): a name is `kind:key`, an element's full name is its
// chain from the screen down, the page's name comes from the menu place it is at, and the
// made-by-hand New dialog's form writes its fields' and its button's names from the object, with
// no name written by hand.

import { Dialog } from "@composable-os/ui/components/dialog";
import { nextWeeklyTime, weeklyTimesProblem } from "@composable-os/ui/components/weekly-times";
import {
  COS_ATTRIBUTE,
  cosName,
  formatChain,
  type NamedNode,
  nameChain,
  named,
  parseCosName,
  screenName,
} from "@composable-os/ui/lib/cos-name";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NewRecordForm } from "../src/components/fields/create-record-dialog.tsx";
import type { ObjectInfo } from "../src/lib/schema.ts";
import { type SliceMenu, screenNameOf, sliceAt } from "../src/lib/slices.ts";

/** An element and its ancestors, innermost first: each one's `data-cos`, or none. */
function nodes(...names: (string | null)[]): NamedNode {
  let parent: NamedNode | null = null;
  for (const name of [...names].reverse()) {
    const node: NamedNode = {
      getAttribute: (attribute) => (attribute === COS_ATTRIBUTE ? name : null),
      parentElement: parent,
    };
    parent = node;
  }
  if (!parent) throw new Error("no nodes");
  return parent;
}

describe("a name", () => {
  it("is kind:key, spread as data-cos", () => {
    expect(cosName("field", "bookings.series.staffMember")).toBe(
      "field:bookings.series.staffMember",
    );
    expect(named("dialog", "bookings.series.new")).toEqual({
      "data-cos": "dialog:bookings.series.new",
    });
    expect(() => cosName("row", "")).toThrow();
  });

  it("reads back to its kind and key, and refuses what is not one", () => {
    expect(parseCosName("row:bookings.series/ser_8f2")).toEqual({
      kind: "row",
      key: "bookings.series/ser_8f2",
    });
    expect(parseCosName("screen:classes/weeklyClasses")?.kind).toBe("screen");
    expect(parseCosName("bookings.series")).toBeNull();
    expect(parseCosName("button:save")).toBeNull();
    expect(parseCosName("field:")).toBeNull();
  });
});

describe("an element's chain", () => {
  it("runs from the screen down to the element, skipping unnamed and stray values", () => {
    const field = nodes(
      "field:bookings.series.staffMember",
      null,
      "dialog:bookings.series.new",
      "not a name",
      "screen:classes/weeklyClasses",
      null,
    );
    const chain = nameChain(field);
    expect(chain).toEqual([
      "screen:classes/weeklyClasses",
      "dialog:bookings.series.new",
      "field:bookings.series.staffMember",
    ]);
    expect(formatChain(chain)).toBe(
      "screen:classes/weeklyClasses › dialog:bookings.series.new › field:bookings.series.staffMember",
    );
  });

  it("is led by the page's screen when the element is in a portal, outside the page", () => {
    const inPortal = nodes("field:bookings.series.staffMember", "dialog:bookings.series.new");
    expect(nameChain(inPortal, "screen:classes/weeklyClasses")[0]).toBe(
      "screen:classes/weeklyClasses",
    );
    const inPage = nodes("list:bookings.series", "screen:classes/weeklyClasses");
    expect(nameChain(inPage, "screen:other/place")).toEqual([
      "screen:classes/weeklyClasses",
      "list:bookings.series",
    ]);
  });

  it("finds the page's screen name in the document", () => {
    const main = nodes("screen:classes/weeklyClasses");
    expect(screenName({ querySelector: () => main })).toBe("screen:classes/weeklyClasses");
    expect(screenName({ querySelector: () => null })).toBeNull();
  });
});

describe("the page's name", () => {
  const place = (key: string) => ({ key }) as SliceMenu["places"][number];
  const menu = {
    places: [place("today"), place("weeklyClasses"), place("people")],
    landing: "today",
    across: ["people"],
    slices: [{ key: "classes", places: ["weeklyClasses"] }],
  } as unknown as SliceMenu; // Only what sliceAt reads.
  const at = (key: string) => ({ place: place(key) }) as Parameters<typeof sliceAt>[1];

  it("is its slice and place, a slice's settings, Today or a place across", () => {
    expect(screenNameOf(sliceAt(menu, at("weeklyClasses"), "/x/bookings.series"))).toBe(
      "screen:classes/weeklyClasses",
    );
    expect(screenNameOf(sliceAt(menu, null, "/settings/business/classes"))).toBe(
      "screen:classes/settings",
    );
    expect(screenNameOf(sliceAt(menu, at("today"), "/"))).toBe("screen:landing/today");
    expect(screenNameOf(sliceAt(menu, at("people"), "/people"))).toBe("screen:across/people");
    expect(screenNameOf(null)).toBeNull();
  });
});

describe("the made-by-hand New dialog", () => {
  const field = (name: string, label: string) => ({
    name,
    label,
    type: "text",
    fieldType: null,
    enumValues: null,
    multi: false,
    filterable: true,
    sortable: true,
    readOnly: false,
    internal: false,
    required: false,
    track: false,
    extension: "bookings",
    description: null,
    options: null,
  });
  // Only what the dialog reads of the object's info.
  const series = {
    name: "bookings.series",
    label: "Weekly class",
    titleField: "name",
    titleDefaultFrom: [],
    located: null,
    fields: [field("name", "Name"), field("staffMember", "Coach"), field("notes", "Notes")],
    byHand: {
      label: "New weekly class",
      help: null,
      fields: ["name", "staffMember"],
      narrow: {},
      set: {},
      tool: { operation: "x.bookings.seriesCreate", input: {}, made: "id" },
    },
  } as unknown as ObjectInfo;

  it("names each field it asks and its button from the object, its fields and its tool", () => {
    // The dialog's box (`dialog:bookings.series.new`) draws in a portal, which a static render
    // leaves out: the end-to-end spec (bookings-series.spec.ts) finds it by that name.
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <Dialog open>
          <NewRecordForm
            object={series}
            values={{}}
            setValues={() => {}}
            onCancel={() => {}}
            onCreated={() => {}}
          />
        </Dialog>
      </QueryClientProvider>,
    );
    expect(html).toMatch(/data-cos="field:bookings\.series\.staffMember"[^>]*>.*Coach/s);
    expect(html).toContain('data-cos="field:bookings.series.name"');
    // A field the form does not ask is not drawn, so not named.
    expect(html).not.toContain("field:bookings.series.notes");
    expect(html).toContain('data-cos="action:x.bookings.seriesCreate"');
    // Every field says whether it must be filled, in the label, in the same grey word.
    expect(html).toMatch(/Coach<span data-slot="field-need" data-need="optional"[^>]*>optional</);
    expect(html).not.toContain(" *<");
  });

  it("asks weekly times as one named set of rows, in place of their three fields", () => {
    const form = (rows?: unknown) =>
      renderToStaticMarkup(
        <QueryClientProvider client={new QueryClient()}>
          <Dialog open>
            <NewRecordForm
              object={
                {
                  ...series,
                  fields: [field("weekdays", "Weekdays"), field("time", "T"), field("length", "L")],
                  byHand: {
                    ...series.byHand,
                    fields: ["weekdays", "time", "length"],
                    tool: null,
                    times: { weekdays: "weekdays", time: "time", length: "length" },
                  },
                } as unknown as ObjectInfo
              }
              values={rows ? { $times: rows } : {}}
              setValues={() => {}}
              onCancel={() => {}}
              onCreated={() => {}}
            />
          </Dialog>
        </QueryClientProvider>,
      );
    const one = form();
    expect(one).toContain('data-cos="field:bookings.series.weekdays"');
    expect(one).not.toContain("field:bookings.series.time");
    expect(one.match(/aria-label="Monday"/g)).toHaveLength(1);
    const two = form([
      { id: "a", days: ["mon"], starts: "06:00", length: "60" },
      { id: "b", days: ["mon", "thu"], starts: "18:00", length: "60" },
    ]);
    expect(two.match(/aria-label="Monday"/g)).toHaveLength(2);
    expect(two).toContain('aria-label="Starts 2"');
  });
});

describe("weekly times", () => {
  const at = (days: string[], starts: string, length = "60") => ({ id: "x", days, starts, length });

  it("says what is missing, and a day with the same time twice", () => {
    expect(weeklyTimesProblem([at(["mon"], "06:00"), at(["mon", "tue"], "18:00")])).toBeNull();
    expect(weeklyTimesProblem([at(["mon"], "06:00"), at(["mon"], "06:00", "45")])).toBe(
      "Monday has the same time twice",
    );
    expect(weeklyTimesProblem([at([], "06:00")])).toBe("Choose the days");
    expect(weeklyTimesProblem([at(["mon"], "")])).toBe("Enter the start time");
    expect(weeklyTimesProblem([at(["mon"], "06:00", "0")])).toBe("Enter how long it is");
  });

  it("adds a time on the same days, when the last one ends", () => {
    expect(nextWeeklyTime([at(["mon"], "06:30", "45")], "n")).toEqual({
      id: "n",
      days: ["mon"],
      starts: "07:15",
      length: "45",
    });
    // Nothing starts after midnight.
    expect(nextWeeklyTime([at(["mon"], "23:30")], "n").starts).toBe("");
  });
});
