// Writes .kim/mockups/messages/kit.js: the gym and Tradies staff shells and the shared parts' own classes, taken
// from mock-up pages the code drew (design/tools/mockups.mjs), so the message mock-ups are made of the
// same parts and never restyle one. Icons are lucide's, as the parts use.
//
//   node .kim/walkthrough/messages/kit.mjs
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const require = createRequire(resolve(root, "apps/app/package.json"));
const { chromium } = require("@playwright/test");

const ICONS = [
  "users", "square-kanban", "megaphone", "inbox", "settings", "credit-card", "chart-column", "house", "plus", "x",
  "check", "chevron-down", "chevron-right", "chevron-left", "grip-vertical", "ellipsis", "phone", "mail",
  "message-circle", "at-sign", "zap", "search", "arrow-up", "arrow-down", "trash", "calendar-check", "clock",
  "id-card", "user", "send", "smartphone", "panel-left", "bell", "hammer", "sparkles", "lock", "link", "undo-2",
  "smile", "braces", "bookmark", "image", "check-check", "triangle-alert", "arrow-left", "flask-conical", "wrench",
  "clipboard-list", "calendar", "file-text", "map-pin", "boxes", "info", "rotate-cw", "user-round", "message-square-text",
];

async function icon(name) {
  const dir = globSync(resolve(root, "node_modules/.pnpm/lucide-react@*/node_modules/lucide-react/dist/esm/icons"))[0];
  // A name may be an alias: its file only points at the icon's own file.
  let file = resolve(dir, `${name}.mjs`);
  const alias = readFileSync(file, "utf8").match(/export \{ default \} from '\.\/(.+?)';/);
  if (alias) file = resolve(dir, alias[1]);
  const { node } = (await import(file)).__iconData;
  const kids = node
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}></${tag}>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-${name}" aria-hidden="true">${kids}</svg>`;
}

const browser = await chromium.launch();
const page = await browser.newPage();

// Each part's classes, by slot, variant, size and state.
const cls = {};
const pages = [...globSync(resolve(root, ".kim/mockups/gym/staff/*.html")), ...globSync(resolve(root, ".kim/mockups/trade/*/*.html"))].sort();
for (const f of pages) {
  await page.goto("file://" + f);
  const got = await page.evaluate(() => {
    const r = {};
    for (const el of document.querySelectorAll("[data-slot]")) {
      const state = el.dataset.state && !["open", "closed"].includes(el.dataset.state) ? el.dataset.state : "";
      const k = [el.dataset.slot, el.dataset.variant || "", el.dataset.size || "", state].filter(Boolean).join("/");
      if (el.getAttribute("aria-invalid") || el.closest(".bg-topbar")) continue;
      (r[k] ??= []).push(el.getAttribute("class"));
    }
    return r;
  });
  for (const [k, list] of Object.entries(got)) for (const v of list) ((cls[k] ??= {})[v] = (cls[k][v] ?? 0) + 1);
}
// A part's own classes are the ones every instance carries; what a screen adds to place one (a width,
// phone:hidden) is on some and not others, so it drops out.
for (const k of Object.keys(cls)) {
  const all = Object.keys(cls[k]).map((c) => c.split(/\s+/).filter(Boolean));
  cls[k] = all[0].filter((t) => all.every((list) => list.includes(t))).join(" ");
}

// A staff shell: the top bar, the slices and the sidebar around an empty page.
async function shellOf(o) {
  await page.goto("file://" + resolve(root, o.file));
  return page.evaluate((o) => {
    const frame = document.querySelector("#frame");
    frame.setAttribute("style", "width:100%;height:100vh;overflow:hidden;display:flex;flex-direction:column;background:var(--background)");
    const out = {};
    const text = (words) => [...frame.querySelectorAll("span,button,a")].find((e) => e.childElementCount === 0 && e.textContent.trim() === words);
    // The Build link is off for the Tradies product (the owner, 2026-12-22).
    if (o.noBuild) for (const b of frame.querySelectorAll("button,a")) if (b.textContent.trim() === "Build") b.remove();
    text(o.business).textContent = "{{business}}";
    const current = text(o.current).parentElement;
    const other = text(o.other).parentElement;
    current.querySelector("div")?.remove();
    text(o.current).textContent = "{{label}}";
    text(o.other).textContent = "{{label}}";
    out.sliceCurrent = current.outerHTML;
    out.slice = other.outerHTML;
    current.parentElement.innerHTML = "{{slices}}";
    const side = frame.querySelector("[data-slot=sidebar-menu-button]");
    const group = side.parentElement;
    side.querySelector("svg").outerHTML = "{{icon}}";
    side.querySelector("span").textContent = "{{label}}";
    side.setAttribute("data-active", "{{active}}");
    out.side = side.outerHTML;
    group.innerHTML = "{{side}}";
    for (const b of frame.querySelectorAll("[data-slot=sidebar-menu-button]")) if (b.textContent.trim() === "People") b.remove();
    const who = [...frame.querySelectorAll("button")].find((b) => b.textContent.trim().endsWith(o.user));
    who.querySelector("[data-slot=avatar-fallback]").textContent = "{{initials}}";
    who.lastChild.textContent = "{{user}}";
    const nav = frame.querySelector("nav");
    const main = nav.parentElement.parentElement.parentElement;
    nav.querySelector("[role=tablist]").innerHTML = "{{tabs}}";
    out.tabsBar = nav.parentElement.outerHTML;
    main.innerHTML = "{{main}}";
    main.setAttribute("data-kit", "main");
    main.style.overflow = "auto";
    out.frame = frame.outerHTML;
    return out;
  }, o);
}
const shell = await shellOf({ file: ".kim/mockups/gym/staff/at-the-door.html", business: "Ghetto Movement", current: "Classes", other: "Programs", user: "Dana Whitlock" });
const trade = await shellOf({ file: ".kim/mockups/trade/arrange-access/visits-to-arrange.html", business: "Marsh Plumbing & Gas", current: "Jobs", other: "Stock", user: "Jo Marsh", noBuild: true });
shell.trade = trade;
// The page header, with its count and its actions.
await page.goto("file://" + resolve(root, ".kim/mockups/trade/work-orders/work-orders.html"));
shell.header = await page.evaluate(() => {
  const h = document.querySelector("header[data-slot=page-header]").cloneNode(true);
  h.className = h.className.replace(/\bmax-md:hidden\b|\bmd:hidden\b/g, "").trim();
  h.querySelector("h1").textContent = "{{title}}";
  const count = h.querySelector("[data-slot=page-count]");
  if (count) count.outerHTML = "{{count}}";
  else h.querySelector("h1").insertAdjacentText("afterend", "{{count}}");
  const actions = h.querySelector(".ml-auto");
  if (actions) actions.innerHTML = "{{actions}}";
  else h.firstElementChild.insertAdjacentHTML("beforeend", '<div class="ml-auto flex shrink-0 items-center justify-end gap-2 self-start">{{actions}}</div>');
  return h.outerHTML;
});
await browser.close();

const icons = Object.fromEntries(await Promise.all(ICONS.map(async (n) => [n, await icon(n)])));
const out = resolve(root, ".kim/mockups/messages/kit.js");
writeFileSync(out, `// Written by .kim/walkthrough/messages/kit.mjs from the mock-up pages the code drew. Not edited by hand.\nwindow.KIT = ${JSON.stringify({ cls, shell, icons }, null, 1)};\n`);
console.log(`${Object.keys(cls).length} parts, ${ICONS.length} icons, ${Math.round(readFileSync(out).length / 1024)} KB`);
console.log(Object.keys(cls).join("  "));
