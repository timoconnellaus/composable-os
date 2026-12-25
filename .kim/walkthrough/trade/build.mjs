// Builds the Tradies walkthrough click-throughs from the trade mock-up pages.
//
//   node .kim/walkthrough/trade/build.mjs            write .kim/mockups/trade/walkthrough/*.html
//   node .kim/walkthrough/trade/build.mjs --check    also open each one and report links that found nothing
//   node .kim/walkthrough/trade/build.mjs --steps <dir>   also write each flow's recording steps as JSON
//   node .kim/walkthrough/trade/build.mjs --only 01,02    only the flows whose file starts with one of these
//
// A flow (flows.mjs) is a list of screens, each one a trade mock-up page, with links: the words on
// a control and the screen it opens. A change the owner asks for is an entry in a screen's `edits`
// (text to find, text to put), so the pages the code draws are never edited by hand.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { byCrew, FORMS, formMarks, helpers, messageWriter, TEXTS, usualHours } from "./dom.mjs";
import { flows } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const trade = resolve(root, ".kim/mockups/trade");
const out = resolve(trade, "walkthrough");
mkdirSync(out, { recursive: true });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const bodyOf = (html) => html.slice(html.indexOf(">", html.indexOf("<body")) + 1, html.lastIndexOf("</body>"));
const read = (src) => readFileSync(resolve(trade, `${src}.html`), "utf8");

// The Build link is off for the Tradies product (the owner, 2026-12-22), so no screen shows it.
const BUILD_LINK = /<(button|a)\b[^<>]*>(?:<svg\b[^>]*>(?:(?!<\/svg>)[\s\S])*<\/svg>)?(?:<span[^<>]*>)?Build(?:<\/span>)?<\/\1>/g;
// Ask AI is off too until it is drawn for Tradies (my pick on the owner's choice 11, not his).
const ASK_AI =  /<(button|a)\b[^<>]*>(?:<svg\b[^>]*>(?:(?!<\/svg>)[\s\S])*<\/svg>)?(?:<span[^<>]*>)?Ask AI(?:<kbd\b[^>]*>[^<]*<\/kbd>)?(?:<\/span>)?<\/\1>/g;

let browser;
const WORDS = [
  [">Fix the number<", ">Fix the mobile number<"],
  [">An amount<", ">A fixed amount<"],
  [">Approve<", ">Approve time off<"],
  [">Kind<", ">Type of time off<"],
  [">Cover<", ">Covered by<"],
  [">Getting in<", ">Access notes<"],
  ["are told in 5 seconds.", "will be told in 5 seconds."],
  ["4 h of it is overtime, in the pay run on Wed 9 Dec.", "4 h of it is overtime."],
];
const TEXT_ON = />(?:Second text|Text) to [A-Z]|\bw-66 rounded/;
// The message writer's own styles, and how its conversation sits in a Tradies panel or sheet.
const WRITER_CSS = `${readFileSync(resolve(here, "messages/message-writer.css"), "utf8")}
.wt-chat{border:1px solid var(--border);border-radius:calc(var(--radius) - 2px);overflow:hidden}
.wt-chat .mw-chat{height:auto}
.wt-chat .mw-thread{overflow:visible}\n.wt-phone .wt-chat .mw-writer{padding:.5rem}\n.wt-phone .wt-chat .mw-tool{width:2rem;height:2rem}\n.wt-phone .wt-chat .mw-tally{padding:0 .375rem;font-size:.6875rem}
.wt-chat .mw-thread:empty{display:none}
.mt-next{display:flex;align-items:center;gap:.75rem;font-size:.8125rem}
.mt-next span{flex:1}
.c-select{position:relative;display:inline-flex}`;
// A screen with `dom` is redrawn in a browser: each function there changes the page with the
// helpers in dom.mjs (window.H), and may take parts from the pages named in `uses`.
async function redraw(screen) {
  const require = createRequire(resolve(root, "apps/app/package.json"));
  browser ??= await require("@playwright/test").chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(`file://${resolve(trade, `${screen.src}.html`)}`);
  const pages = Object.fromEntries((screen.uses ?? []).map((src) => [src, bodyOf(read(src))]));
  await p.evaluate(`(${helpers.toString()})(${JSON.stringify(pages)})`);
  // An entry is a function, or [function, what to give it].
  if (screen.texts) for (const f of ["kit.js", "base.js", "message-writer.js"]) await p.addScriptTag({ path: resolve(here, "messages", f) });
  for (const entry of screen.dom) {
    const [fn, arg] = Array.isArray(entry) ? entry : [entry];
    await p.evaluate(`(${fn.toString()})(${JSON.stringify(arg ?? null)})`).catch((e) => {
      throw new Error(`${screen.id} (${screen.src}), ${fn.name}: ${e.message.split("\n")[0]}`);
    });
  }
  // A desk page carries a second copy of its parts for a phone's width, hidden at this width.
  // The click-through is only shown at the desk's width, so the copy is left out to keep it small.
  await p.evaluate(() => {
    for (const e of document.querySelectorAll('[class~="md:hidden"]')) if (e.getClientRects().length === 0) e.remove();
  });
  const body = await p.evaluate(() => document.body.innerHTML);
  await p.close();
  return body;
}

async function screenParts(screen) {
  const html = read(screen.src);
  const css = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
  // Any screen with a form is redrawn so its fields say required or optional (dom.mjs, formMarks).
  const form = html.includes('data-slot="field-label"') || screen.dom;
  // Any screen that writes or shows a text is redrawn with the shared message writer.
  const texts = screen.texts !== false && TEXT_ON.test(html);
  // The schedule is by crew on every screen that shows it.
  const crews = html.includes(">Day by person<");
  const hours = /\bRoster(ed)?\b/.test(html);
  let body = form || texts || crews || hours ? await redraw({ ...screen, texts, dom: [...(hours ? [[usualHours, screen.hours ?? {}]] : []), ...(screen.dom ?? []), ...(crews ? [byCrew] : []), ...(texts ? [[messageWriter, { ...TEXTS, ...screen.textsWith }]] : []), ...(screen.after ?? []), [formMarks, { ...FORMS, src: screen.src }]] }) : bodyOf(html);
  body = body.replace(BUILD_LINK, "");
  body = body.replace(ASK_AI, "");
  // The wording pass of 22 Dec (the ux-writing skill and U38 to U41): the same thing has the same
  // word on every screen. A whole label is given between > and <; a part of a sentence as it is.
  for (const [was, now] of WORDS) body = body.split(was).join(now);
  for (const [find, put] of screen.edits ?? []) {
    if (!body.includes(find)) throw new Error(`${screen.src}: edit text not found: ${find}`);
    body = body.split(find).join(put);
  }
  return { css, body };
}

async function page(flow) {
  const cssSeen = [];
  const templates = [];
  for (const screen of flow.screens) {
    const { css, body } = await screenParts(screen);
    for (const href of css) if (!cssSeen.includes(href)) cssSeen.push(href);
    let b = body;
    templates.push(`<template data-screen="${screen.id}">${b}</template>`);
  }
  const data = {
    order: flow.screens.map((s) => s.id),
    names: Object.fromEntries(flow.screens.map((s) => [s.id, s.name])),
    links: Object.fromEntries(flow.screens.map((s) => [s.id, s.links ?? []])),
  };
  const size = flow.frame === "phone" ? "390x756" : "1280x800";
  return `<!doctype html>
<html lang="en" data-brand="Tradies" class="">
<head>
<meta charset="utf-8">
<title>${esc(flow.title)}</title>
<meta name="kim-frame" content="${size}">
${cssSeen.map((h) => `<link rel="stylesheet" href="${h.replace("../../shared/", "../../shared/")}">`).join("\n")}
<style>
html,body{margin:0}
/* The screen sits in a box under the bar, so a sheet or toast fixed to the window stays inside it. */
#wt-view{position:fixed;top:28px;left:0;right:0;bottom:0;transform:translateZ(0)}
#wt-stage{position:absolute;inset:0;overflow:auto}
.wt-bar{position:fixed;top:0;left:0;right:0;z-index:1000;height:28px;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:0 10px;background:#0d0d0d;color:#d8d8d8;font:12px/1 system-ui,sans-serif;white-space:nowrap;overflow:hidden}
.wt-bar b{font-weight:600;color:#fff}
.wt-bar button{all:unset;cursor:pointer;min-width:18px;height:18px;border-radius:9px;text-align:center;line-height:18px;background:#2a2a2a;color:#bbb;font-size:11px}
.wt-bar button[aria-current=true]{background:#e2f030;color:#111}
.wt-bar .wt-dots{display:flex;gap:3px}
@media (max-width:500px){.wt-bar b{display:none}.wt-bar{gap:6px;padding:0 6px}.wt-bar button{min-width:16px}}
[data-go]{cursor:pointer}
${WRITER_CSS}
/* The phone pages hold a sheet at the start of its slide up, below the screen; this puts it where it ends. */
.wt-phone #wt-stage > div:not([id]) > div{transform:none!important;animation:none!important}
</style>
</head>
<body data-ready="1" class="${flow.frame === "phone" ? "wt-phone" : "wt-desk"}">
<nav class="wt-bar" data-name="walkthrough bar"><b>${esc(flow.title)}</b><span class="wt-dots">${flow.screens
    .map((s, i) => `<button type="button" data-jump="${s.id}" title="${esc(s.name)}" aria-label="Screen ${i + 1}: ${esc(s.name)}">${i + 1}</button>`)
    .join("")}</span><span id="wt-name"></span></nav>
<div id="wt-view"><div id="wt-stage"></div></div>
${templates.join("\n")}
<script>
const WT = ${JSON.stringify(data)};${templates.some((t) => t.includes("data-wt-")) ? `\n${readFileSync(resolve(here, "forms.js"), "utf8")}` : ""}
const stage = document.getElementById("wt-stage");
const norm = (s) => (s || "").replace(/\\u2011/g, "-").replace(/\\u00a0/g, " ").replace(/\\s+/g, " ").trim();
const seen = (el) => el.getClientRects().length > 0;
const CLICKABLE = "button,a,[role=tab],[role=button],[role=row],tr,li,[tabindex]";
function find(words, nth) {
  if (words.startsWith("css:")) return stage.querySelectorAll(words.slice(4))[nth || 0] || null;
  const want = norm(words);
  const all = [...stage.querySelectorAll("*")].filter((el) => seen(el) && norm(el.textContent) === want);
  // Keep the deepest element of each match, so one control counts once.
  const deepest = all.filter((el) => !all.some((o) => o !== el && el.contains(o)));
  let el = deepest[nth || 0];
  if (!el) return null;
  const control = el.closest(CLICKABLE);
  if (control && stage.contains(control)) return control;
  // A row with no control of its own: climb to the row, which is the first ancestor of a row's
  // height that sits beside others like it, and never past one small block of words.
  const rowLike = (x) => x.getBoundingClientRect().height >= 30 && [...x.parentElement.children].some((o) => o !== x && o.className === x.className);
  while (!rowLike(el) && el.parentElement && el.parentElement !== stage && norm(el.parentElement.textContent).length < 170) el = el.parentElement;
  return el;
}
function show(id) {
  const tpl = document.querySelector('template[data-screen="' + id + '"]');
  if (!tpl) return;
  stage.replaceChildren(tpl.content.cloneNode(true));
  stage.dataset.screen = id;
  stage.scrollTo(0, 0);
  const missing = [];
  (WT.links[id] || []).forEach(([words, to, nth], k) => {
    const el = find(words, nth);
    if (!el) return missing.push(words);
    el.dataset.go = to;
    el.dataset.k = String(k);
    // The phone pages draw their rows as buttons that are switched off; a link switches its own on.
    el.removeAttribute("disabled");
    el.removeAttribute("aria-disabled");
    el.style.pointerEvents = "auto";
  });
  document.body.dataset.missing = missing.join(" | ");
  document.getElementById("wt-name").textContent = WT.names[id];
  document.querySelectorAll("[data-jump]").forEach((b) => b.setAttribute("aria-current", String(b.dataset.jump === id)));
  history.replaceState(null, "", "#" + id);
}
document.addEventListener("click", (e) => {
  const jump = e.target.closest("[data-jump]");
  if (jump) return show(jump.dataset.jump);
  const go = e.target.closest("[data-go]");
  if (go) { e.preventDefault(); show(go.dataset.go); }
}, true);
document.addEventListener("keydown", (e) => {
  // Page Down and Page Up scroll an open panel's own contents, or the screen when none is open.
  if (e.key === "PageDown" || e.key === "PageUp") {
    const box = [...stage.querySelectorAll("[role=dialog] *")].find((x) => x.scrollHeight > x.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(x).overflowY)) || stage;
    box.scrollBy({ top: (e.key === "PageDown" ? 0.8 : -0.8) * box.clientHeight, behavior: "smooth" });
    e.preventDefault();
    return;
  }
  const i = WT.order.indexOf(stage.dataset.screen);
  if (e.key === "ArrowRight" && i < WT.order.length - 1) show(WT.order[i + 1]);
  if (e.key === "ArrowLeft" && i > 0) show(WT.order[i - 1]);
});
show(WT.order.includes(location.hash.slice(1)) ? location.hash.slice(1) : WT.order[0]);
</script>
</body>
</html>
`;
}

// A recording's steps name a control by its words; this turns them into the page's own marks.
function steps(flow, rec) {
  let at = rec.start ?? flow.screens[0].id;
  const byId = Object.fromEntries(flow.screens.map((s) => [s.id, s]));
  const before = rec.start && rec.start !== flow.screens[0].id ? [{ click: `css:[data-jump="${rec.start}"]` }] : undefined;
  const list = rec.steps.map((step) => {
    // A step that moves on by the screen's own script says where it lands (`at`).
    if (!step.go) {
      if (!step.at) return step;
      at = step.at;
      const { at: _, ...kept } = step;
      return kept;
    }
    const links = byId[at].links ?? [];
    const k = links.findIndex(([words, , nth]) => words === step.go && (step.nth ?? 0) === (nth ?? 0));
    if (k < 0) throw new Error(`${flow.file} "${rec.name}": no link "${step.go}" on screen ${at}`);
    at = links[k][1];
    const { go, nth, ...rest } = step;
    return { click: `css:[data-k="${k}"]`, ...rest };
  });
  return { name: rec.name, description: rec.description, ...(rec.size ? { size: rec.size } : {}), ...(before ? { before } : {}), steps: list };
}

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
for (const flow of flows) {
  if (only && !only.some((o) => flow.file.startsWith(o))) continue;
  const html = await page(flow);
  writeFileSync(resolve(out, `${flow.file}.html`), html);
  const kb = Math.round(html.length / 1024);
  console.log(`${flow.file}.html  ${flow.screens.length} screens  ${kb} KB${kb > 1350 ? "  TOO BIG for the library (1.4 MB)" : ""}`);
}
if (args.includes("--steps")) {
  const dir = resolve(args[args.indexOf("--steps") + 1]);
  mkdirSync(dir, { recursive: true });
  for (const flow of flows) if (!only || only.some((o) => flow.file.startsWith(o))) writeFileSync(resolve(dir, `${flow.file}.json`), JSON.stringify((flow.recordings ?? []).map((r) => steps(flow, r)), null, 2));
}
if (args.includes("--check")) {
  const require = createRequire(resolve(root, "apps/app/package.json"));
  browser ??= await require("@playwright/test").chromium.launch();
  for (const flow of flows) {
    if (only && !only.some((o) => flow.file.startsWith(o))) continue;
    const p = await browser.newPage({ viewport: flow.frame === "phone" ? { width: 390, height: 756 } : { width: 1280, height: 800 } });
    await p.goto(`file://${resolve(out, `${flow.file}.html`)}`);
    for (const s of flow.screens) {
      await p.click(`[data-jump="${s.id}"]`);
      const missing = await p.evaluate(() => document.body.dataset.missing);
      if (missing) console.log(`  ${flow.file} / ${s.id}: no control for: ${missing}`);
      if (args.includes("--shots")) await p.screenshot({ path: resolve(args[args.indexOf("--shots") + 1], `${flow.file}--${s.id}.png`) });
    }
    // Each recording's presses are taken in turn, to see that every one lands on the screen it should.
    for (const rec of flow.recordings ?? []) {
      let at = rec.start ?? flow.screens[0].id;
      await p.click(`[data-jump="${at}"]`);
      for (const step of rec.steps) {
        if (!step.go) {
          if (step.at) { at = step.at; await p.click(`[data-jump="${at}"]`); }
          continue;
        }
        const links = flow.screens.find((s) => s.id === at).links;
        const k = links.findIndex(([words, , nth]) => words === step.go && (step.nth ?? 0) === (nth ?? 0));
        at = links[k][1];
        const ok = await p.click(`[data-k="${k}"]`, { timeout: 3000 }).then(() => true, () => false);
        const now = await p.evaluate(() => document.getElementById("wt-stage").dataset.screen);
        if (!ok || now !== at) { console.log(`  ${flow.file} "${rec.name}": "${step.go}" did not open ${at} (on ${now})`); break; }
      }
    }
    await p.close();
  }
}
await browser?.close();
