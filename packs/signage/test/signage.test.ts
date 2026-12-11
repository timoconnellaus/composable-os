// The Signage pack (stage 83 step 5): the manifest passes the contract (its views about no one
// person, so a screen may choose them; their reads open to a screen only; the slides held to
// screens:control), a slide's HTML is checked when it is written and refused with each reason, a
// screen is sent only slides that are on and pass the check, and the timer, the turn of the slides,
// the quiet hours and the remote's keys are pure functions the screen counts with. What a screen
// may read and choose is the host's: packages/core/test/screen.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  checkSlideHtml,
  computeTimer,
  inQuietHours,
  menuOrder,
  pictureAddress,
  pictureIds,
  remoteKeyOf,
  SIGNAGE_HOOKS_CALL,
  setTimer,
  slideAt,
  slideDocument,
  slidesOn,
  TIMER_DEFAULTS,
  timerPause,
  timerResume,
  timerStart,
  timerStop,
  timerToggle,
} from "../client/index.ts";
import signage from "../index.ts";

const host = () => createTestHost(signage);
const rules = (html: string) => checkSlideHtml(html).map((p) => p.rule);

describe("the manifest", () => {
  it("passes the contract and requires nothing", () => {
    const h = host();
    expect(h.issues).toEqual([]);
    expect(h.manifest.requires ?? []).toEqual([]);
    expect(h.manifest.screenPage).toEqual({ block: "signage-tv", export: "ScreenPage" });
  });

  it("declares five views a screen may choose itself, each read open to a screen only", () => {
    const { screenViews, tools } = host().manifest;
    expect(Object.keys(screenViews ?? {})).toEqual(["home", "message", "timer", "slides", "idle"]);
    for (const [name, view] of Object.entries(screenViews ?? {})) {
      expect(view.selfSelect, name).toBe(true);
      expect(view.block, name).toBe("signage-views");
      const read = tools[view.read];
      expect(read?.audiences, name).toEqual(["device"]);
      expect(read?.risk, name).toBe("read");
      expect(read?.permission, name).toBe("signage:screen");
    }
    // No staff role holds a screen's permission.
    expect(host().manifest.roles).toEqual({});
  });

  it("holds the slides to screens:control, and writes a slide's HTML only through its tools", () => {
    const { tools, objects, screens } = host().manifest;
    for (const name of ["slides", "slideCheck", "slideCreate", "slideUpdate", "slideRemove"]) {
      expect(tools[name]?.corePermission, name).toBe("screens:control");
    }
    expect(objects.slide?.fields.html?.readOnly).toBe(true);
    expect(Object.keys(screens ?? {})).toEqual(["control", "slides"]);
    expect(screens?.control?.place).toEqual({ key: "screens", order: 10 });
  });

  it("names the operations each hook calls", () => {
    expect(SIGNAGE_HOOKS_CALL.useShow).toEqual(["screen.show"]);
    expect(SIGNAGE_HOOKS_CALL.useSlideCreate).toEqual(["x.signage.slideCreate"]);
  });
});

describe("a slide's HTML", () => {
  it("passes a poster of text, styles, a media picture and a Google font", () => {
    expect(
      checkSlideHtml(
        `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@700">
<style>@import url("https://fonts.googleapis.com/css2?family=Oswald"); h1 { font-family: Inter }
.bg { background: url('/api/media/med_123') center / cover }</style>
<div class="bg"><h1 style="color:#fff">Open day</h1><img src="/api/media/med_456" alt="">
<img src="data:image/png;base64,iVBORw0KGgo=" alt=""><a href="https://example.com">Find out more</a></div>`,
      ),
    ).toEqual([]);
  });

  it("refuses script, in every shape, each with what to change", () => {
    expect(rules("<script>alert(1)</script>")).toEqual(["element"]);
    expect(rules('<img src="/api/media/m1" onerror="alert(1)">')).toEqual(["event_attribute"]);
    expect(rules('<a href="javascript:alert(1)">x</a>')).toEqual(["script_link"]);
    // Hidden behind entities, case and spaces.
    expect(rules('<a href="jav&#x61;script&colon;alert(1)">x</a>')).toEqual(["script_link"]);
    expect(rules('<a href="  JaVaScRiPt:alert(1)">x</a>')).toEqual(["script_link"]);
    expect(rules('<div style="width: expression(alert(1))"></div>')).toEqual(["script_link"]);
    expect(rules("<svg><script>alert(1)</script></svg>")).toEqual(["element", "element"]);
    expect(checkSlideHtml("<script></script>")[0]?.message).toBe(
      "A slide runs no script: take out the <script>.",
    );
  });

  it("refuses embedded pages, forms and what sets the page around it", () => {
    for (const tag of ["iframe", "object", "embed", "form", "input", "button", "base", "meta"]) {
      expect(rules(`<${tag}>`), tag).toEqual(["element"]);
    }
  });

  it("refuses a picture or a font from anywhere but the media library and Google Fonts", () => {
    expect(rules('<img src="https://tracker.example/p.gif">')).toEqual(["outside_picture"]);
    expect(rules('<img src="data:image/svg+xml;base64,PHN2Zz4=">')).toEqual(["outside_picture"]);
    expect(rules('<img srcset="/api/media/m1 1x, https://x.example/a.png 2x">')).toEqual([
      "outside_picture",
    ]);
    expect(rules('<div style="background:url(https://x.example/a.png)"></div>')).toEqual([
      "outside_picture",
    ]);
    expect(rules('<link rel="stylesheet" href="https://x.example/a.css">')).toEqual([
      "outside_font",
    ]);
    expect(rules("<style>@import 'https://x.example/a.css';</style>")).toEqual(["outside_style"]);
    expect(checkSlideHtml('<img src="https://tracker.example/p.gif">')[0]?.message).toBe(
      "A slide shows pictures only from the media library, not https://tracker.example/p.gif.",
    );
  });

  it("refuses a slide that is too long", () => {
    expect(rules("x".repeat(40_001))).toEqual(["too_long"]);
  });

  it("is drawn under a policy that loads nothing else; a refused slide as its title alone", () => {
    const doc = slideDocument({ title: "Open day", html: "<h1>Hi</h1>" }, "https://desk.example");
    expect(doc).toContain(
      "default-src 'none'; script-src 'none'; img-src https://desk.example data:",
    );
    expect(doc).toContain("<h1>Hi</h1>");
    const refused = slideDocument(
      { title: "<b>Sale</b>", html: "<script>alert(1)</script>" },
      "https://desk.example",
    );
    expect(refused).not.toContain("<script>");
    expect(refused).toContain("&lt;b&gt;Sale&lt;/b&gt;");
  });

  it("draws a library picture from the screen's own copy, put in after the check (issue #851)", () => {
    const html =
      '<img src="/api/media/med_abc123?w=800"><div style="background:url(/api/media/med_def)">';
    expect(pictureIds({ slides: [{ html }, { html: "/api/v1/media/med_abc123" }] })).toEqual([
      "med_abc123",
      "med_def",
    ]);
    const copy = pictureAddress({ type: "image/webp", data: "AAAA" });
    // A copy longer than a slide may be still draws: the slide was checked as it is stored.
    const big = pictureAddress({ type: "image/webp", data: "A".repeat(60_000) });
    const doc = slideDocument(
      { title: "Hall", html },
      "https://desk.example",
      new Map([
        ["med_abc123", copy],
        ["med_def", big],
      ]),
    );
    expect(doc).toContain(`<img src="${copy}">`);
    expect(doc).toContain(`url(${big})`);
    expect(doc).not.toContain("/api/media/");
    // A picture it has no copy of keeps the host's address.
    expect(slideDocument({ title: "Hall", html }, "https://desk.example")).toContain(
      "/api/media/med_abc123?w=800",
    );
    // A refused slide is still its title alone, copies or not.
    const refused = slideDocument(
      { title: "Bad", html: '<script>1</script><img src="/api/media/med_abc123">' },
      "https://desk.example",
      new Map([["med_abc123", copy]]),
    );
    expect(refused).not.toContain(copy);
  });
});

describe("the slide tools", () => {
  it("refuse HTML a screen would never show, naming each reason, and save what passes", async () => {
    const h = host();
    await expect(
      h.runTool("slideCreate", {
        title: "Bad",
        html: '<script>x</script><img src="https://x.example/a.png">',
      }),
    ).rejects.toMatchObject({
      code: "invalid_input",
      details: {
        rule: "slide_html",
        problems: [{ rule: "element" }, { rule: "outside_picture" }],
      },
    });
    expect([...(h.records.get("signage.slide")?.values() ?? [])]).toHaveLength(0);
    const made = await h.runTool<{ id: string; enabled: boolean; problems: unknown[] }>(
      "slideCreate",
      { title: "Open day", html: "<h1>Open day</h1>" },
    );
    expect(made).toMatchObject({ enabled: false, problems: [] });
    await expect(
      h.runTool("slideUpdate", { id: made.id, html: "<iframe src=x></iframe>" }),
    ).rejects.toMatchObject({ details: { rule: "slide_html" } });
    const changed = await h.runTool<{ title: string; enabled: boolean }>("slideUpdate", {
      id: made.id,
      enabled: true,
      title: "Open day Saturday",
    });
    expect(changed).toMatchObject({ title: "Open day Saturday", enabled: true });
  });

  it("send a screen only the slides that are on and pass the check, in their turn", async () => {
    const h = createTestHost(signage, {
      records: {
        "signage.slide": [
          { id: "s1", title: "Second", html: "<p>2</p>", enabled: true, order: 20 },
          { id: "s2", title: "First", html: "<p>1</p>", enabled: true, order: 10, seconds: 8 },
          { id: "s3", title: "Draft", html: "<p>3</p>", enabled: false, order: 5 },
          // Written before the check, say: never sent.
          { id: "s4", title: "Old", html: "<script>x</script>", enabled: true, order: 1 },
        ],
      },
    });
    const view = await h.runTool<{ slides: { id: string; seconds: number | null }[] }>(
      "slidesView",
      {},
      { caller: { kind: "device", deviceId: "dev_1", name: "Front TV" } as never },
    );
    expect(view.slides.map((s) => s.id)).toEqual(["s2", "s1"]);
    expect(view.slides[0]?.seconds).toBe(8);
    const all = await h.runTool<{ slides: { id: string; problems: unknown[] }[] }>("slides", {});
    expect(all.slides.find((s) => s.id === "s4")?.problems).toHaveLength(1);
  });
});

describe("the views' reads, as a screen calls them", () => {
  const screen = { caller: { kind: "device", deviceId: "dev_1", name: "Front TV" } as never };

  it("homeView and idleView need nothing; messageView and timerView give back what shows", async () => {
    const h = host();
    expect(await h.runTool("homeView", {}, screen)).toEqual({});
    expect(await h.runTool("idleView", {}, screen)).toEqual({});
    expect(await h.runTool("messageView", { headline: "Showers closed" }, screen)).toEqual({
      headline: "Showers closed",
      sub: null,
    });
    const running = timerStart(setTimer(TIMER_DEFAULTS), "2026-12-09T09:00:00.000Z");
    expect(await h.runTool("timerView", running, screen)).toEqual(running);
  });
});

describe("the timer, counted by the screen", () => {
  const at = (s: number) => Date.parse("2026-12-09T09:00:00.000Z") + s * 1000;
  const iso = (s: number) => new Date(at(s)).toISOString();
  const tabata = {
    mode: "intervals" as const,
    workSeconds: 20,
    restSeconds: 10,
    rounds: 8,
    leadInSeconds: 3,
  };

  it("is set until it starts, then counts in, works, rests and finishes", () => {
    expect(computeTimer(tabata, at(0))).toMatchObject({
      status: "ready",
      displaySeconds: 20,
      round: 1,
    });
    const run = timerStart(tabata, iso(0));
    expect(computeTimer(run, at(1))).toMatchObject({ status: "leadin", displaySeconds: 2 });
    expect(computeTimer(run, at(3))).toMatchObject({ phase: "work", displaySeconds: 20, round: 1 });
    expect(computeTimer(run, at(24))).toMatchObject({ phase: "rest", displaySeconds: 9, round: 1 });
    expect(computeTimer(run, at(33))).toMatchObject({ phase: "work", round: 2 });
    // 8 rounds of 20 and 7 rests of 10, after the 3 second count-in.
    expect(computeTimer(run, at(3 + 230))).toMatchObject({ status: "finished", phase: "done" });
  });

  it("pauses and carries on where it was, and stops back to set", () => {
    const run = timerStart({ mode: "countdown", countdownSeconds: 60, leadInSeconds: 0 }, iso(0));
    const paused = timerPause(run, iso(10));
    expect(computeTimer(paused, at(100))).toMatchObject({ status: "paused", displaySeconds: 50 });
    const again = timerResume(paused, iso(100));
    expect(computeTimer(again, at(110))).toMatchObject({ status: "running", displaySeconds: 40 });
    expect(timerToggle(again, iso(110)).pausedAt).toBe(iso(110));
    // Stopped: the same settings, on the setup screen, as the gym's TV goes back to set.
    expect(timerStop(again)).toEqual({
      mode: "countdown",
      countdownSeconds: 60,
      leadInSeconds: 0,
      setup: true,
    });
  });

  it("keeps a stopwatch with no cap running", () => {
    const run = timerStart({ mode: "stopwatch", leadInSeconds: 0 }, iso(0));
    expect(computeTimer(run, at(3600))).toMatchObject({ status: "running", displaySeconds: 3600 });
    expect(setTimer(TIMER_DEFAULTS)).toMatchObject({ mode: "intervals", workSeconds: 40 });
  });
});

describe("the turn of the slides, the quiet hours and the menu", () => {
  it("shows each slide for its seconds, else the screen's", () => {
    const slides = [{ seconds: 5 }, { seconds: null }];
    expect(slideAt(slides, 15, 0, 4_000)?.index).toBe(0);
    expect(slideAt(slides, 15, 0, 6_000)).toEqual({ index: 1, until: 20_000 });
    expect(slideAt(slides, 15, 0, 21_000)?.index).toBe(0);
    expect(slideAt([], 15, 0, 0)).toBeNull();
  });

  it("shows a slide on its days only", () => {
    const slides = [
      { id: "a", startsOn: "2026-12-10", endsOn: null },
      { id: "b", startsOn: null, endsOn: "2026-12-08" },
      { id: "c", startsOn: null, endsOn: null },
    ];
    expect(slidesOn(slides, "2026-12-09").map((s) => s.id)).toEqual(["c"]);
  });

  it("is quiet between its hours in the business's zone, past midnight too", () => {
    const night = { from: "22:00", until: "05:00" };
    // 11 pm and 6 am in Sydney (UTC+11 in December).
    expect(inQuietHours(night, Date.parse("2026-12-09T12:00:00Z"), "Australia/Sydney")).toBe(true);
    expect(inQuietHours(night, Date.parse("2026-12-09T19:00:00Z"), "Australia/Sydney")).toBe(false);
    expect(inQuietHours(null, Date.now(), "UTC")).toBe(false);
  });

  it("lists the timer first and leaves home out of the menu", () => {
    const views = ["signage.home", "signage.slides", "signage.timer", "programs.class"].map(
      (key) => ({
        key,
        label: key,
      }),
    );
    expect(menuOrder(views).map((v) => v.key)).toEqual([
      "signage.timer",
      "programs.class",
      "signage.slides",
    ]);
  });

  it("reads a TV remote's keys", () => {
    expect(
      ["ArrowLeft", "Enter", "GoBack", "Escape", "MediaPlayPause", "a"].map(remoteKeyOf),
    ).toEqual(["left", "ok", "back", "back", "play", null]);
  });
});
