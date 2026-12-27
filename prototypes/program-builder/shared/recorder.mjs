// Drives a prototype with real clicks and keys, and counts what a hand would do.
// Times are the keystroke-level model's (average typist), NOT an agent's and NOT a real coach's.
//   key 0.28 s, point 1.1 s, click 0.2 s, drag 1.1 + 0.4 s, hand between keyboard and mouse 0.4 s,
//   a decision 1.35 s before every click, every run of typing and every shortcut (a repeat of the
//   same key or shortcut straight after is one decision).
// import { open } from ".../recorder.mjs"; const t = await open(file, {width,height,scheme});
// t.job("name"); await t.click(target); await t.type("5x5"); await t.key("Meta+z", times); ... t.done("yes"|"partly"|"no", note)
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire("/Users/tim/orca/workspaces/composable-os/program-builder-five-designs/apps/app/package.json");
const { chromium } = require("@playwright/test");
export async function open(file, { width = 1440, height = 900, scheme = "light", phone = false } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, hasTouch: phone, isMobile: phone });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(pathToFileURL(file).href);
  await page.waitForTimeout(400);
  let j = null, hand = "mouse", last = "";
  const results = [];
  const go = (h) => { if (hand !== h) { j.seconds += 0.4; hand = h; } };
  // A target: visible text, a CSS selector (starts with . # [ or css=), {x,y}, or a Playwright locator.
  const find = async (t) => {
    if (t && typeof t === "object" && "x" in t) return t;
    let l = t;
    if (typeof t === "string") l = /^(css=|[.#[])/.test(t) ? page.locator(t) : page.getByText(t, { exact: true });
    l = l.first();
    await l.scrollIntoViewIfNeeded({ timeout: 3000 });
    const b = await l.boundingBox();
    if (!b) throw new Error(`not on the screen: ${t}`);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const t = {
    page, errors, results,
    job(name) { j = { job: name, keys: 0, clicks: 0, drags: 0, decisions: 0, seconds: 0, mistakes: [] }; hand = "mouse"; last = ""; },
    async click(target, o = {}) { const p = await find(target); go("mouse"); j.clicks++; j.decisions++; j.seconds += 1.35 + 1.1 + 0.2 * (o.clickCount ?? 1); last = "";
      for (const m of o.modifiers ?? []) await page.keyboard.down(m);
      await page.mouse.click(p.x, p.y, { button: o.button, clickCount: o.clickCount });
      for (const m of o.modifiers ?? []) await page.keyboard.up(m);
      await page.waitForTimeout(60); },
    async drag(from, to) { const a = await find(from), b = await find(to); go("mouse"); j.drags++; j.decisions++; j.seconds += 1.35 + 1.1 + 1.1 + 0.4; last = "";
      await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 }); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(80); },
    async type(text) { go("keys"); j.keys += text.length; j.decisions++; j.seconds += 1.35 + 0.28 * text.length; last = ""; await page.keyboard.type(text, { delay: 5 }); await page.waitForTimeout(60); },
    async key(k, times = 1) { go("keys"); if (last !== k) { j.decisions++; j.seconds += 1.35; } last = k; const n = k.split("+").length; j.keys += n * times; j.seconds += 0.28 * n * times;
      for (let i = 0; i < times; i++) { await page.keyboard.press(k); await page.waitForTimeout(25); } },
    mistake(what) { j.mistakes.push(what); },
    done(result, note = "") { const r = { ...j, seconds: Math.round(j.seconds), result, note }; results.push(r); console.log(JSON.stringify(r)); },
    text: () => page.evaluate(() => document.body.innerText),
    shot: (path) => page.screenshot({ path }),
    fresh: async () => { await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} }); await page.reload(); await page.waitForTimeout(400); },
    close: () => browser.close(),
  };
  return t;
}
