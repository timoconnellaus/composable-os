import { readFileSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test } from "@playwright/test";
import { machineryText } from "./machinery-text.ts";

// The factory's screen checks (docs/factory/roles/design.md), run after every scene of a
// walkthrough. Each scene leaves a screenshot, its visible text and the findings in the test's
// output folder, which the walkthrough copies for the design check. A finding fails the scene,
// naming it, so the builder sees exactly what to fix.

export const checksOn = () =>
  process.env.FACTORY_VIDEO === "1" || process.env.FACTORY_CHECKS === "1";

const consoleErrors = new WeakMap<Page, string[]>();

// Start collecting console errors for a page (once).
export function watchConsole(page: Page) {
  if (consoleErrors.has(page)) return;
  const errors: string[] = [];
  consoleErrors.set(page, errors);
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
}

type Layout = {
  sidewaysScroll: number;
  clipped: string[];
  smallTargets: { name: string; part: string; w: number; h: number }[];
};

// Runs in the page: what doesn't fit at this width.
function probeLayout(): Layout {
  const name = (el: Element) =>
    (
      el.getAttribute("aria-label") ||
      // biome-ignore lint/performance/useDomNodeTextContent: the words as shown, not hidden text
      (el as HTMLElement).innerText ||
      el.getAttribute("data-name") ||
      el.tagName.toLowerCase()
    )
      .trim()
      .slice(0, 60);
  // Seen by a sighted user: not hidden, and not clipped away for screen readers only (sr-only).
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return false;
    for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.visibility === "hidden" || s.display === "none" || s.opacity === "0") return false;
      if (s.clip.startsWith("rect(") || s.clipPath.startsWith("inset(50%")) return false;
    }
    return true;
  };
  const doc = document.scrollingElement ?? document.documentElement;
  const clipped: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("body *")) {
    if (el.id === "factory-caption" || !visible(el)) continue;
    const s = getComputedStyle(el);
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
    if (
      hasText &&
      s.overflowX !== "visible" &&
      s.overflowX !== "auto" &&
      s.overflowX !== "scroll" &&
      s.textOverflow !== "ellipsis" &&
      el.scrollWidth > el.clientWidth + 1
    )
      clipped.push(name(el));
  }
  const smallTargets: Layout["smallTargets"] = [];
  for (const el of document.querySelectorAll(
    "a[href], button, input, select, textarea, [role=button], [role=link], [role=tab], [role=checkbox], [role=switch]",
  )) {
    if (!visible(el)) continue;
    // Links inside a sentence are exempt (WCAG 2.5.8).
    if (el.tagName === "A" && getComputedStyle(el).display === "inline") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 24)
      smallTargets.push({
        name: name(el),
        part: el.getAttribute("data-slot") ?? el.tagName.toLowerCase(),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
  }
  return {
    sidewaysScroll: Math.max(0, doc.scrollWidth - window.innerWidth),
    clipped,
    smallTargets,
  };
}

// The app scrolls inside its own panel, so a full-page screenshot stops at the first screen.
// Take the first screen, then page down the tallest scrolling panel (at most 4 pictures).
async function picture(page: Page, path: (part: string) => string) {
  await page.screenshot({ path: path("") });
  const pages = await page.evaluate(() => {
    let best: HTMLElement | null = null;
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const s = getComputedStyle(el);
      if (!/(auto|scroll)/.test(s.overflowY) || el.scrollHeight <= el.clientHeight + 4) continue;
      if (!best || el.clientHeight * el.clientWidth > best.clientHeight * best.clientWidth)
        best = el;
    }
    if (!best) return 0;
    best.setAttribute("data-factory-scroller", "");
    return Math.min(3, Math.ceil(best.scrollHeight / best.clientHeight) - 1);
  });
  for (let n = 1; n <= pages; n++) {
    await page.evaluate((n) => {
      const el = document.querySelector<HTMLElement>("[data-factory-scroller]");
      if (el) el.scrollTop = n * el.clientHeight * 0.9;
    }, n);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path(`-${String.fromCharCode(97 + n)}`) });
  }
  if (pages)
    await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("[data-factory-scroller]");
      if (el) {
        el.scrollTop = 0;
        el.removeAttribute("data-factory-scroller");
      }
    });
}

const LOADING = '[data-slot="skeleton"], [aria-busy="true"], .animate-pulse';

// Problems already on main (factory-known.json), listed so they don't fail every item's
// walkthrough; each is a factory item to fix, and comes off the list when fixed. A finding is
// known when it contains every string in an entry's `match`.
const KNOWN: string[][] = JSON.parse(
  readFileSync(new URL("./factory-known.json", import.meta.url), "utf8"),
).map((k: { match: string[] }) => k.match);

export async function checkScene(page: Page, example: string, n: number) {
  const info = test.info();
  // Check the screen as the user ends up seeing it, not while it loads.
  await page.waitForLoadState("networkidle").catch(() => {});
  const settled = await page
    .locator(LOADING)
    .first()
    .waitFor({ state: "hidden", timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  const width = page.viewportSize()?.width ?? 0;
  const base = `scene-${String(n).padStart(2, "0")}-${width}`;
  // Hide the caption so it isn't read or pictured as part of the screen.
  await page.evaluate(() => {
    const el = document.getElementById("factory-caption");
    if (el) el.style.display = "none";
  });
  // biome-ignore lint/performance/useDomNodeTextContent: Playwright's visible text, which is the point
  const text = await page.locator("body").innerText();
  await picture(page, (part) => info.outputPath(`${base}${part}.png`));

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("#factory-caption")
    .analyze();
  const layout = await page.evaluate(probeLayout);
  const errors = consoleErrors.get(page)?.splice(0) ?? [];

  const all = [
    ...(settled ? [] : ["loading: the screen was still loading after 10 seconds"]),
    ...machineryText(text).map((f) => `machinery text: ${f.rule}: "${f.text}"`),
    ...axe.violations.flatMap((v) =>
      v.nodes.map(
        (x) => `accessibility: ${v.id}: ${v.help}: ${x.html.replace(/\s+/g, " ").slice(0, 160)}`,
      ),
    ),
    ...(layout.sidewaysScroll
      ? [`layout: the page scrolls sideways by ${layout.sidewaysScroll}px`]
      : []),
    ...layout.clipped.map((c) => `layout: text is cut off: "${c}"`),
    ...layout.smallTargets.map(
      (t) => `layout: too small to tap (${t.w}×${t.h}px, under 24px): ${t.part} "${t.name}"`,
    ),
    ...errors.map((e) => `console error: ${e.slice(0, 200)}`),
  ];
  const known = all.filter((f) => KNOWN.some((m) => m.every((s) => f.includes(s))));
  const findings = all.filter((f) => !known.includes(f));

  writeFileSync(info.outputPath(`${base}.txt`), `${example}\n\n${text}`);
  writeFileSync(
    info.outputPath(`${base}.json`),
    JSON.stringify({ example, width, findings, known }, null, 2),
  );
  await page.evaluate(() => {
    const el = document.getElementById("factory-caption");
    if (el) el.style.display = "";
  });
  if (findings.length)
    throw new Error(`Screen checks, "${example}" at ${width}px:\n- ${findings.join("\n- ")}`);
}
