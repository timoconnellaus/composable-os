// The screens on one record (ADR 2071): which pages show them, and in which order.
import { describe, expect, it } from "vitest";
import { type MyScreen, recordScreensAt } from "../src/lib/my-screens.ts";

const screen = (pack: string, key: string, record?: MyScreen["record"]) =>
  ({ pack, key, label: key, record: record ?? null }) as MyScreen;
const on = (object: string, at?: "header") =>
  ({ object, as: "id", tab: "overview", ...(at ? { at } : {}) }) as unknown as MyScreen["record"];

const MINE = [
  screen("one", "list", on("one.thing")),
  screen("one", "all"),
  screen("one", "next", on("one.thing", "header")),
  screen("two", "view", on("one.thing")),
  screen("two", "person", on("person")),
];

describe("recordScreensAt", () => {
  it("lists every screen on the record's kind, whichever of them is open", () => {
    for (const path of ["/s/one/list", "/s/two/view", "/s/two/view/"]) {
      const at = recordScreensAt(MINE, path, "rec_1");
      expect(at?.screens.map((s) => `${s.pack}/${s.key}`)).toEqual(["one/list", "two/view"]);
      expect(at?.record).toBe("rec_1");
    }
    expect(recordScreensAt(MINE, "/s/two/view", "rec_1")?.open.key).toBe("view");
  });

  it("shows none without a record, on another page, or for a screen alone on its record", () => {
    expect(recordScreensAt(MINE, "/s/one/list", undefined)).toBeNull();
    expect(recordScreensAt(MINE, "/s/one/all", "rec_1")).toBeNull();
    expect(recordScreensAt(MINE, "/s/one/next", "rec_1")).toBeNull();
    expect(recordScreensAt(MINE, "/s/two/person", "per_1")).toBeNull();
    expect(recordScreensAt(MINE.slice(0, 3), "/s/one/list", "rec_1")).toBeNull();
    expect(recordScreensAt([], "/s/one/list", "rec_1")).toBeNull();
  });
});
