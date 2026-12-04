import { existsSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { scene } from "./factory-scene.ts";

// Issue #731: a walkthrough holds on each scene's result long enough to read it. In walkthrough
// mode (FACTORY_VIDEO=1) a scene's caption is on screen about 2 s before it acts, and its result
// stays on screen, under its caption, about 2.5 s after it acts, before the next caption. Outside
// walkthrough mode a scene adds no wait. The same file runs in each mode; each test runs only in
// its own (the manifest runs it plain, with FACTORY_CHECKS=1, and with FACTORY_VIDEO=1).
const MODE =
  process.env.FACTORY_VIDEO === "1"
    ? "walkthrough"
    : process.env.FACTORY_CHECKS === "1"
      ? "checks"
      : "plain";

// A small page of its own, so the timings are the scene's and not the app's.
const ADDRESS = "http://factory-i731.test/";
const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>Walkthrough pace</title>
<style>
body { margin: 0; font: 18px/1.5 system-ui, sans-serif; color: #111; background: #fff; }
main { padding: 24px; }
button { min-height: 44px; padding: 8px 16px; font: inherit; }
</style>
</head>
<body>
<main>
<h1>Walkthrough pace</h1>
<p id="status" role="status">No steps done yet</p>
<button type="button" id="next">Do the next step</button>
</main>
<script>
let n = 0;
document.getElementById("next").addEventListener("click", () => {
  n += 1;
  document.getElementById("status").textContent = "Step " + n + " of 8 done";
});
</script>
</body>
</html>`;

type Timeline = { captions: { t: number; text: string }[]; shown: { t: number; shown: boolean }[] };

async function open(page: Page) {
  // Watch the caption from inside the page: when its words change (it sits in a closed shadow
  // root, so catch the root as it is made) and when it is hidden or shown again (the checks hide
  // it while they read the screen).
  await page.addInitScript(() => {
    const w = window as unknown as { __i731: Timeline };
    w.__i731 = { captions: [], shown: [] };
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init: ShadowRootInit) {
      const root = attach.call(this, init);
      const host = this as HTMLElement;
      new MutationObserver(() =>
        w.__i731.captions.push({ t: Date.now(), text: root.textContent ?? "" }),
      ).observe(root, { subtree: true, childList: true, characterData: true });
      new MutationObserver(() =>
        w.__i731.shown.push({ t: Date.now(), shown: host.style.display !== "none" }),
      ).observe(host, { attributes: true, attributeFilter: ["style"] });
      return root;
    };
  });
  await page.route(ADDRESS, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: PAGE }),
  );
  await page.goto(ADDRESS);
  await expect(page.getByRole("status")).toHaveText("No steps done yet");
}

const timeline = (page: Page) =>
  page.evaluate(() => (window as unknown as { __i731: Timeline }).__i731);

type Timing = { example: string; start: number; actStart: number; actEnd: number; end: number };

// Runs one scene whose act presses the button once, timing it.
async function timed(page: Page, k: number, total: number): Promise<Timing> {
  const example = `Scene ${k} of ${total}: when the step is done, the page says Step ${k} of 8 done`;
  const t: Timing = { example, start: Date.now(), actStart: 0, actEnd: 0, end: 0 };
  await scene(page, example, async () => {
    t.actStart = Date.now();
    await page.getByRole("button", { name: "Do the next step" }).click();
    await expect(page.getByRole("status")).toHaveText(`Step ${k} of 8 done`);
    t.actEnd = Date.now();
  });
  t.end = Date.now();
  return t;
}

// How long, between `from` and `to`, the caption was on screen (not hidden by the checks).
function captionShownFor(tl: Timeline, from: number, to: number) {
  let shown = true;
  for (const s of tl.shown) if (s.t <= from) shown = s.shown;
  let total = 0;
  let at = from;
  for (const s of tl.shown.filter((x) => x.t > from && x.t < to)) {
    if (shown) total += s.t - at;
    shown = s.shown;
    at = s.t;
  }
  if (shown) total += to - at;
  return total;
}

test("walkthrough mode: an 8-scene walkthrough gives each caption time and holds each result", {
  tag: "@phone",
}, async ({ page }) => {
  test.skip(MODE !== "walkthrough", "runs only with FACTORY_VIDEO=1");
  test.setTimeout(240_000);
  await open(page);
  const timings: Timing[] = [];
  for (let k = 1; k <= 8; k++) timings.push(await timed(page, k, 8));
  const tl = await timeline(page);
  const width = page.viewportSize()?.width ?? 0;
  const report = timings.map((t, i) => {
    const shownAt = tl.captions.find((c) => c.text === t.example)?.t ?? Number.NaN;
    return {
      scene: i + 1,
      lead: t.actStart - shownAt,
      hold: captionShownFor(tl, t.actEnd, t.end),
      captionShownAt: shownAt,
    };
  });
  test.info().annotations.push({ type: "timings", description: JSON.stringify(report) });

  await test.step("Given walkthrough mode, when the first scene starts, then its caption is on screen about 2 s (at least 1.8 s, at most 3.5 s) before the scene acts", async () => {
    expect.soft(report[0].captionShownAt, "the first caption was never shown").not.toBeNaN();
    expect.soft(report[0].lead).toBeGreaterThanOrEqual(1800);
    expect.soft(report[0].lead).toBeLessThanOrEqual(3500);
  });

  await test.step("Given walkthrough mode, when the second and later scenes start (the caption is reused), then each caption is on screen about 2 s (at least 1.8 s, at most 3.5 s) before its scene acts", async () => {
    for (const r of report.slice(1)) {
      expect.soft(r.captionShownAt, `scene ${r.scene}'s caption was never shown`).not.toBeNaN();
      expect.soft(r.lead, `scene ${r.scene}: caption before acting`).toBeGreaterThanOrEqual(1800);
      expect.soft(r.lead, `scene ${r.scene}: caption before acting`).toBeLessThanOrEqual(3500);
    }
  });

  await test.step("Given walkthrough mode, when a scene has acted, then its final screen stays on show, under its caption, for at least 2 s before the next caption", async () => {
    for (const r of report.slice(0, -1)) {
      expect
        .soft(r.hold, `scene ${r.scene}: result on show after acting`)
        .toBeGreaterThanOrEqual(2000);
    }
    // The next caption comes only after that.
    for (let i = 1; i < report.length; i++)
      expect.soft(report[i].captionShownAt).toBeGreaterThanOrEqual(timings[i - 1].end);
  });

  await test.step("Given walkthrough mode, when the last of 8 scenes has acted, then its final screen also stays on show for at least 2 s before the test ends", async () => {
    expect
      .soft(report[7].hold, "the last scene: result on show after acting")
      .toBeGreaterThanOrEqual(2000);
  });

  await test.step("Given walkthrough mode, when a scene has acted, then the hold is about 2.5 s, not a long stall: the result is on show under its caption at most 5 s", async () => {
    for (const r of report)
      expect
        .soft(r.hold, `scene ${r.scene}: result on show after acting`)
        .toBeLessThanOrEqual(5000);
  });

  await test.step("Given walkthrough mode, when the walkthrough holds on each result, then the screen checks still run on every one of the 8 scenes", async () => {
    for (let k = 1; k <= 8; k++) {
      const file = test.info().outputPath(`scene-${String(k).padStart(2, "0")}-${width}.json`);
      expect(existsSync(file), `scene ${k}'s checks wrote ${file}`).toBe(true);
    }
  });
});

test("plain e2e: a scene adds no caption and no wait", async ({ page }) => {
  test.skip(MODE !== "plain", "runs only without FACTORY_VIDEO and FACTORY_CHECKS");
  await open(page);
  const timings: Timing[] = [];
  for (let k = 1; k <= 3; k++) timings.push(await timed(page, k, 3));
  const tl = await timeline(page);
  test.info().annotations.push({ type: "timings", description: JSON.stringify(timings) });

  await test.step("Given an ordinary e2e run (no FACTORY_VIDEO), when a scene starts, then it acts at once (within 0.5 s) and no caption is shown", async () => {
    for (const t of timings) expect(t.actStart - t.start, t.example).toBeLessThan(500);
    expect(tl.captions).toEqual([]);
    await expect(page.locator("#factory-caption")).toHaveCount(0);
  });

  await test.step("Given an ordinary e2e run (no FACTORY_VIDEO), when a scene has acted, then the next scene starts at once (within 0.5 s), so the run takes no longer than before", async () => {
    for (const t of timings) expect(t.end - t.actEnd, t.example).toBeLessThan(500);
  });
});

test("checks without video: a scene is checked but not held", async ({ page }) => {
  test.skip(MODE !== "checks", "runs only with FACTORY_CHECKS=1 and no FACTORY_VIDEO");
  test.setTimeout(120_000);
  await open(page);
  const timings: Timing[] = [];
  for (let k = 1; k <= 3; k++) timings.push(await timed(page, k, 3));
  const tl = await timeline(page);
  const width = page.viewportSize()?.width ?? 0;
  test.info().annotations.push({ type: "timings", description: JSON.stringify(timings) });

  await test.step("Given the screen checks on without a walkthrough (FACTORY_CHECKS=1, no FACTORY_VIDEO), when a scene runs, then it shows no caption, acts at once (within 0.5 s) and is not held after its checks (under 2 s from acting to the next scene)", async () => {
    expect(tl.captions).toEqual([]);
    for (const t of timings) {
      expect(t.actStart - t.start, t.example).toBeLessThan(500);
      expect(t.end - t.actEnd, t.example).toBeLessThan(2000);
    }
    for (let k = 1; k <= 3; k++) {
      const file = test.info().outputPath(`scene-${String(k).padStart(2, "0")}-${width}.json`);
      expect(existsSync(file), `scene ${k}'s checks wrote ${file}`).toBe(true);
    }
  });
});
