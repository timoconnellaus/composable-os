// Prints the words a person sees on mock-up pages (and, with --shot <dir>, a picture of each).
// Within one run a line already printed for an earlier page is left out, so a state shows only what it adds.
// Usage: node .kim/walkthrough/trade/look.mjs [--shot dir] <page.html>...
import { createRequire } from "node:module";
import { resolve, basename, dirname } from "node:path";
const require = createRequire(resolve("apps/app/package.json"));
const { chromium } = require("@playwright/test");
const args = process.argv.slice(2);
let shot = null;
if (args[0] === "--shot") { args.shift(); shot = args.shift(); }
const SHELL = new Set(["Marsh Plumbing & Gas","Today","Jobs","Stock","Team","Search or jump to…","⌘K","Build","Ask AI","⌘J","JM","Jo Marsh","Home","Work orders","Schedule","Invoices","Properties","Jobs settings","ACROSS THE BUSINESS","People","Payments","Reports","Settings","Transfers","Stocktakes","Stock settings","Roster","Time","Time off","Team settings"]);
const seen = new Set();
const browser = await chromium.launch();
for (const f of args) {
  const page = await browser.newPage();
  await page.goto("file://" + resolve(f));
  const size = await page.evaluate(() => { const r = document.querySelector("#frame").getBoundingClientRect(); return [r.width, r.height]; });
  await page.setViewportSize({ width: size[0], height: size[1] });
  const text = await page.evaluate(() => document.body.innerText);
  const all = text.split("\n").map((s) => s.trim()).filter(Boolean);
  const lines = all.filter((l) => !seen.has(l) && !SHELL.has(l)); all.forEach((l) => seen.add(l));
  const i = 0;
  const buttons = await page.evaluate(() => [...document.querySelectorAll("button, a, [role=tab]")].filter((b) => b.offsetParent).map((b) => (b.innerText || b.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ")).filter(Boolean));
  console.log(`\n### ${f.replace(".kim/mockups/trade/", "")} (${size.join("x")})\n${lines.slice(i).join(" | ")}\nBUTTONS: ${[...new Set(buttons)].filter((b) => !SHELL.has(b) && !/^(Menu|Notifications|Search or jump|Ask AI|JM Jo)/.test(b)).join(" ; ")}`);
  if (shot) await page.screenshot({ path: resolve(shot, basename(dirname(f)) + "--" + basename(f, ".html") + ".png") });
  await page.close();
}
await browser.close();
