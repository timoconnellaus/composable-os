// MOCK-UP ONLY: draws the named previews to PNG files. node scripts/zz-mock.mjs <outDir> <name[@width]>...
import { join } from "node:path";
const [out, ...names] = process.argv.slice(2);
const ROOT = join(import.meta.dirname, "../../..");
const { createServer } = await import("vite");
const { chromium } = await import("@playwright/test");
const server = await createServer({ configFile: join(ROOT, "apps/screens/vite.config.ts"), root: join(ROOT, "apps/screens"), server: { port: 0, strictPort: false, hmr: false, watch: null }, logLevel: "warn" });
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}`;
const browser = await chromium.launch();
try {
  for (const spec of names) {
    const [name, w] = spec.split("@");
    const native = name.includes("-native-");
    const width = Number(w) || 1280;
    const context = await browser.newContext({ viewport: native ? { width: 390, height: 844 } : { width, height: 900 }, deviceScaleFactor: 2, timezoneId: "Australia/Sydney", locale: "en-AU", reducedMotion: "reduce" });
    const page = await context.newPage();
    page.on("pageerror", (e) => console.log("pageerror", String(e)));
    await page.clock.setFixedTime(new Date("2026-03-01T19:30:00Z"));
    await page.goto(`${base}/?block=${encodeURIComponent(name)}`);
    await page.waitForFunction(() => document.body.dataset.ready === "1" || (globalThis.__screenProblems?.length ?? 0) > 0, null, { timeout: 30000 });
    const problems = await page.evaluate(() => globalThis.__screenProblems ?? []);
    if (problems.length) console.log(name, problems);
    await page.waitForTimeout(400);
    const frame = page.locator("#frame");
    await frame.screenshot({ path: join(out, `${name}${w ? `-${w}` : ""}.png`) });
    await context.close();
    console.log("drawn", spec);
  }
} finally {
  await browser.close();
  await server.close();
}
