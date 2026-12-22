// The slide tools as staff and a screen use them (stage 83 step 5): a new slide is a draft, a
// change touches only what is given, a refused change leaves the slide as it was, and a screen is
// sent exactly what should be on the wall. Against the in-memory host.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { MAX_SLIDE_HTML, type Slide, slideAt, slidesOn } from "../client/index.ts";
import signage from "../index.ts";

const screen = { caller: { kind: "device", deviceId: "dev_1", name: "Front TV" } as never };
type Shown = {
  id: string;
  title: string;
  html: string;
  seconds: number | null;
  startsOn: string | null;
  endsOn: string | null;
};
const stored = (h: ReturnType<typeof createTestHost>) => [
  ...(h.records.get("signage.slide")?.values() ?? []),
];
const onScreen = async (h: ReturnType<typeof createTestHost>) =>
  (await h.runTool<{ slides: Shown[] }>("slidesView", {}, screen)).slides;
const listed = async (h: ReturnType<typeof createTestHost>) =>
  (await h.runTool<{ slides: Slide[] }>("slides", {})).slides;

describe("adding a slide", () => {
  it("keeps it as a draft, off the screens, until it is switched on", async () => {
    const h = createTestHost(signage);
    const made = await h.runTool<Slide>("slideCreate", {
      title: "Open day",
      html: "<h1>Open</h1>",
    });
    expect(made).toMatchObject({
      title: "Open day",
      html: "<h1>Open</h1>",
      enabled: false,
      order: 100,
      seconds: null,
      startsOn: null,
      endsOn: null,
      problems: [],
    });
    expect(await onScreen(h)).toEqual([]);
    await h.runTool("slideUpdate", { id: made.id, enabled: true });
    expect((await onScreen(h)).map((s) => s.id)).toEqual([made.id]);
  });

  it("saves everything given: on at once, its place, its days and its seconds", async () => {
    const h = createTestHost(signage);
    const made = await h.runTool<Slide>("slideCreate", {
      title: "  Boxing Day sale  ",
      html: "<h1>Sale</h1>",
      enabled: true,
      order: 5,
      startsOn: "2026-12-26",
      endsOn: "2026-12-31",
      seconds: 15,
    });
    expect(made).toMatchObject({
      title: "Boxing Day sale",
      enabled: true,
      order: 5,
      startsOn: "2026-12-26",
      endsOn: "2026-12-31",
      seconds: 15,
    });
    expect(await onScreen(h)).toEqual([
      {
        id: made.id,
        title: "Boxing Day sale",
        html: "<h1>Sale</h1>",
        seconds: 15,
        startsOn: "2026-12-26",
        endsOn: "2026-12-31",
      },
    ]);
  });

  it("refuses what makes no sense, and saves nothing", async () => {
    const h = createTestHost(signage);
    const ok = { title: "Open day", html: "<h1>Open</h1>" };
    for (const bad of [
      { ...ok, title: "   " },
      { ...ok, title: "x".repeat(121) },
      { html: ok.html },
      { title: ok.title },
      { ...ok, seconds: 4 },
      { ...ok, seconds: 301 },
      { ...ok, seconds: 7.5 },
      { ...ok, order: -1 },
      { ...ok, order: 10_001 },
      { ...ok, startsOn: "26/12/2026" },
      { ...ok, endsOn: "2026-12-31T00:00:00Z" },
      { ...ok, enabled: "yes" },
      { ...ok, html: "a".repeat(MAX_SLIDE_HTML + 1) },
    ]) {
      await expect(
        h.runTool("slideCreate", bad),
        JSON.stringify(bad).slice(0, 80),
      ).rejects.toMatchObject({ code: "invalid_input" });
    }
    expect(stored(h)).toEqual([]);
  });
});

describe("changing a slide", () => {
  const seed = () =>
    createTestHost(signage, {
      records: {
        "signage.slide": [
          {
            id: "s1",
            title: "Open day",
            html: "<h1>Open day</h1>",
            enabled: true,
            order: 10,
            startsOn: "2026-12-01",
            endsOn: "2026-12-31",
            seconds: 12,
          },
        ],
      },
    });

  it("changes only what is given", async () => {
    const h = seed();
    const changed = await h.runTool<Slide>("slideUpdate", { id: "s1", order: 3 });
    expect(changed).toMatchObject({
      title: "Open day",
      html: "<h1>Open day</h1>",
      enabled: true,
      order: 3,
      startsOn: "2026-12-01",
      endsOn: "2026-12-31",
      seconds: 12,
    });
    // Only the place went to the host: nothing else was written over.
    expect(h.calls.filter((c) => c.operation === "record.update").map((c) => c.input)).toEqual([
      { object: "signage.slide", id: "s1", values: { order: 3 } },
    ]);
  });

  it("clears its days and its seconds when they are emptied", async () => {
    const h = seed();
    const changed = await h.runTool<Slide>("slideUpdate", {
      id: "s1",
      startsOn: null,
      endsOn: null,
      seconds: null,
    });
    expect(changed).toMatchObject({ startsOn: null, endsOn: null, seconds: null, enabled: true });
    expect(await onScreen(h)).toMatchObject([
      { id: "s1", startsOn: null, endsOn: null, seconds: null },
    ]);
  });

  it("leaves it as it was when the new HTML is refused, and keeps it on the screens", async () => {
    const h = seed();
    await expect(
      h.runTool("slideUpdate", {
        id: "s1",
        title: "Changed",
        html: '<h1 onclick="x()">Open day</h1>',
      }),
    ).rejects.toMatchObject({
      code: "invalid_input",
      message: "This slide can't be saved: A slide runs no script: take out the onclick attribute.",
      details: { rule: "slide_html", field: "html" },
    });
    expect(stored(h)).toMatchObject([{ id: "s1", title: "Open day", html: "<h1>Open day</h1>" }]);
    expect(await onScreen(h)).toMatchObject([{ id: "s1", html: "<h1>Open day</h1>" }]);
  });

  it("refuses a slide that is not there", async () => {
    const h = seed();
    await expect(h.runTool("slideUpdate", { id: "gone", title: "x" })).rejects.toMatchObject({
      code: "not_found",
    });
    await expect(h.runTool("slideUpdate", { title: "x" })).rejects.toMatchObject({
      code: "invalid_input",
    });
  });

  it("switched off, it leaves the screens and stays in the list; removed, it leaves both", async () => {
    const h = seed();
    await h.runTool("slideUpdate", { id: "s1", enabled: false });
    expect(await onScreen(h)).toEqual([]);
    expect((await listed(h)).map((s) => [s.id, s.enabled])).toEqual([["s1", false]]);
    await h.runTool("slideUpdate", { id: "s1", enabled: true });
    expect((await onScreen(h)).map((s) => s.id)).toEqual(["s1"]);
    expect(await h.runTool("slideRemove", { id: "s1" })).toEqual({ id: "s1", removed: true });
    expect(await onScreen(h)).toEqual([]);
    expect(await listed(h)).toEqual([]);
  });
});

describe("checking a slide before it is saved", () => {
  it("says what a screen would refuse, and saves nothing", async () => {
    const h = createTestHost(signage);
    expect(await h.runTool("slideCheck", { html: "<h1>Open day</h1>" })).toEqual({ problems: [] });
    expect(
      await h.runTool("slideCheck", { html: '<form><img src="https://elsewhere.example/a.png">' }),
    ).toMatchObject({ problems: [{ rule: "element" }, { rule: "outside_picture" }] });
    expect(stored(h)).toEqual([]);
    expect(h.calls).toEqual([]);
  });

  it("answers a slide that is too long with that as the reason, where saving would refuse it", async () => {
    const h = createTestHost(signage);
    const long = "a".repeat(MAX_SLIDE_HTML + 1);
    expect(await h.runTool("slideCheck", { html: long })).toMatchObject({
      problems: [{ rule: "too_long" }],
    });
  });
});

describe("the slides, as staff list them and a screen is sent them", () => {
  const h = () =>
    createTestHost(signage, {
      records: {
        "signage.slide": [
          { id: "c", title: "Cafe menu", html: "<p>c</p>", enabled: true, order: 20 },
          { id: "z", title: "Zumba", html: "<p>z</p>", enabled: true, order: 10 },
          { id: "a", title: "Aqua", html: "<p>a</p>", enabled: true, order: 10 },
          { id: "d", title: "Draft", html: "<p>d</p>", enabled: false, order: 1 },
          // Saved before a rule was added, say.
          {
            id: "o",
            title: "Old",
            html: '<img src="https://elsewhere.example/a.png">',
            enabled: true,
            order: 2,
          },
          { id: "n", title: "No place", html: "<p>n</p>", enabled: true },
        ],
      },
    });

  it("are in their turn: by place, then by title", async () => {
    expect((await listed(h())).map((s) => s.id)).toEqual(["n", "d", "o", "a", "z", "c"]);
    expect((await onScreen(h())).map((s) => s.id)).toEqual(["n", "a", "z", "c"]);
  });

  it("show staff what a screen would refuse in a slide, which the screen is never sent", async () => {
    const old = (await listed(h())).find((s) => s.id === "o");
    expect(old).toMatchObject({ enabled: true, problems: [{ rule: "outside_picture" }] });
    expect((await onScreen(h())).some((s) => s.id === "o")).toBe(false);
  });

  it("send a screen a slide's words and timing, and nothing of how staff keep it", async () => {
    for (const slide of await onScreen(h())) {
      expect(Object.keys(slide).sort()).toEqual([
        "endsOn",
        "html",
        "id",
        "seconds",
        "startsOn",
        "title",
      ]);
    }
  });

  it("a poster for one week is on the wall that week only", async () => {
    const host = createTestHost(signage);
    await host.runTool("slideCreate", {
      title: "Timetable",
      html: "<p>t</p>",
      enabled: true,
      order: 1,
    });
    await host.runTool("slideCreate", {
      title: "Sale",
      html: "<p>s</p>",
      enabled: true,
      order: 2,
      seconds: 20,
      startsOn: "2026-12-26",
      endsOn: "2027-01-01",
    });
    const sent = await onScreen(host);
    const since = Date.parse("2026-12-26T00:00:00.000Z");
    const wall = (date: string, afterSeconds: number) => {
      const today = slidesOn(sent, date);
      return today[slideAt(today, 10, since, since + afterSeconds * 1000)?.index ?? -1]?.title;
    };
    expect([0, 10, 29, 30].map((s) => wall("2026-12-25", s))).toEqual([
      "Timetable",
      "Timetable",
      "Timetable",
      "Timetable",
    ]);
    // The timetable for the screen's 10 seconds, the sale for its own 20.
    expect([0, 10, 29, 30].map((s) => wall("2026-12-26", s))).toEqual([
      "Timetable",
      "Sale",
      "Sale",
      "Timetable",
    ]);
    expect(wall("2027-01-02", 10)).toBe("Timetable");
  });
});
