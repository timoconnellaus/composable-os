// `pnpm workbench verify [<part>…] [--all-looks]`: opens every scenario of every part (or those
// named) in a headless browser, at 390px in the first look (every look with --all-looks), and
// reports what failed to draw: a part that threw, a page error, a console error, a frame that never
// settled. It also prints what the frames measured (sideways scroll, small tap targets).
import { createRequire } from "node:module";
import * as store from "../server/store.mjs";

const require = createRequire(import.meta.url);

export async function verify(base, ids, { allLooks = false, width = 390 } = {}) {
  const { chromium } = require("@playwright/test");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const results = [];
  const LOOKS = {
    ui: ["app-light", "app-dark", "client"],
    app: ["app-light", "app-dark"],
    native: ["light", "dark"],
  };
  for (const id of ids) {
    const page = await context.newPage();
    await page.goto(`${base}frame.html?part=${encodeURIComponent(id)}&list=1`);
    let names = [];
    try {
      await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 60000 });
      names = JSON.parse((await page.evaluate(() => document.body.dataset.scenarios)) ?? "[]");
    } catch (error) {
      const text = await page
        .evaluate(() => (document.body.textContent ?? "").slice(0, 500))
        .catch(() => "");
      results.push({
        id,
        scenario: "(loading the file)",
        problems: [text || String(error).slice(0, 300)],
      });
      await page.close();
      continue;
    }
    await page.close();
    const looks = allLooks ? LOOKS[id.split("/")[0]] : LOOKS[id.split("/")[0]].slice(0, 1);
    for (const scenario of names)
      for (const look of looks) {
        const p = await context.newPage();
        const problems = [];
        p.on("pageerror", (e) => problems.push(`page error: ${e.message}`.slice(0, 400)));
        p.on("console", (m) => {
          if (m.type() === "error") problems.push(`console: ${m.text()}`.slice(0, 400));
        });
        let checks = [];
        await p.exposeFunction("__noop", () => {});
        await p.goto(
          `${base}frame.html?part=${encodeURIComponent(id)}&scenario=${encodeURIComponent(scenario)}&look=${look}`,
        );
        try {
          await p.waitForSelector("body[data-ready]", { state: "attached", timeout: 30000 });
          checks = await p.evaluate(async () => {
            const { measure } = await import("/src/frame/checks.ts");
            return measure();
          });
        } catch {
          problems.push("never settled (a query still loading, or the part threw before drawing)");
        }
        const crash = await p.evaluate(
          () => document.querySelector("[data-workbench-crash]")?.textContent ?? null,
        );
        if (crash) problems.unshift(crash.slice(0, 600));
        results.push({ id, scenario, look, problems: [...new Set(problems)], checks });
        await p.close();
      }
  }
  await browser.close();
  return results;
}

export async function runVerify(base, args) {
  const allLooks = args.includes("--all-looks");
  const named = args.filter((a) => !a.startsWith("--"));
  const ids = named.length ? named : store.partIds();
  const results = await verify(base, ids, { allLooks });
  let failed = 0;
  for (const r of results) {
    const measured = (r.checks ?? []).map((c) => c.message).join("; ");
    if (r.problems.length) {
      failed++;
      process.stdout.write(
        `✗ ${r.id} · ${r.scenario}${r.look ? ` · ${r.look}` : ""}\n    ${r.problems.join("\n    ")}\n`,
      );
    } else
      process.stdout.write(
        `✓ ${r.id} · ${r.scenario}${r.look ? ` · ${r.look}` : ""}${measured ? `   (${measured})` : ""}\n`,
      );
  }
  process.stdout.write(`\n${results.length - failed} drew, ${failed} failed\n`);
  return failed;
}
