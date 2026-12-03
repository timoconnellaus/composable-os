// The factory floor as a page, for Keep it moving (docs/factory/README.md, "Where the owner sees
// it"). `factory floor --init` makes a standing kim session holding this page; every change to the
// state redraws it. Pure: given the state, it returns the HTML. Nothing hidden (scenarios, briefs)
// is ever put in it.

import { order, STATIONS } from "./machine.mjs";

const LABEL = {
  queued: "Queued",
  contract: "Contract",
  mockup: "Mockup",
  build: "Build",
  verify: "Verify",
  design: "Design check",
  walkthrough: "Walkthrough",
  ci: "CI",
  "ci-fix": "CI fix",
  merge: "Merge",
};
const SHOWN = STATIONS.filter((s) => !["dropped"].includes(s));
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

function ago(iso, now) {
  const m = Math.round((now - new Date(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

function card(i, repo, now) {
  const last = i.history.at(-1);
  const pr = i.pr ? ` · <a href="https://github.com/${esc(repo)}/pull/${i.pr}">#${i.pr}</a>` : "";
  const counts = [
    i.bounces ? `${i.bounces} bounce${i.bounces > 1 ? "s" : ""}` : "",
    i.ciFixes ? `${i.ciFixes} CI fix${i.ciFixes > 1 ? "es" : ""}` : "",
    i.ownerRework ? `${i.ownerRework} change${i.ownerRework > 1 ? "s" : ""} asked` : "",
  ].filter(Boolean);
  const steps = i.history
    .slice(-6)
    .map(
      (h) =>
        `<li><span>${esc(h.event)}</span>${h.detail ? ` <em>${esc(String(h.detail).slice(0, 120))}</em>` : ""} <time>${ago(h.at, now)}</time></li>`,
    )
    .join("");
  return `<article class="card${i.waiting ? " waiting" : ""}" data-name="${esc(i.id)}">
  <header><b>${esc(i.title)}</b></header>
  <p class="meta">${esc(i.id)} · ${esc(i.kind)}${i.screens ? " · screens" : ""}${pr}</p>
  ${i.waiting ? `<p class="gate">Waiting for you: ${esc(i.waiting.reason)}${i.gate?.url ? ` · <a href="${esc(i.gate.url)}" target="_blank" rel="noopener">answer it</a>` : ""}</p>` : ""}
  ${counts.length ? `<p class="meta">${counts.join(" · ")}</p>` : ""}
  <p class="meta">${esc(last?.event)} ${ago(last?.at, now)}</p>
  <details><summary>History</summary><ul>${steps}</ul></details>
</article>`;
}

export function renderFloor(state, { repo = "", measures = null, now = Date.now() } = {}) {
  const items = Object.values(state.items ?? {});
  const live = order(
    items.filter((i) => !["done", "dropped"].includes(i.station)),
    state.ranking,
  );
  const waiting = live.filter((i) => i.waiting);
  const done = items
    .filter((i) => i.station === "done")
    .sort((a, b) => (b.history.at(-1)?.at ?? "").localeCompare(a.history.at(-1)?.at ?? ""))
    .slice(0, 8);
  const columns = SHOWN.filter((s) => s !== "done")
    .map((s) => [s, live.filter((i) => i.station === s)])
    .filter(([s, list]) => list.length || ["queued", "build", "verify", "ci"].includes(s));
  const m = measures
    ? `<p class="measures">Last ${measures.window} merged: escape rate ${esc(measures.escapeRate)} · first-pass yield ${esc(measures.firstPassYield)} · repeat causes ${esc(measures.repeatCauseRate)} · main green ${esc(measures.mainGreen)}</p>`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Factory floor</title>
<style>
:root{--bg:#fafafa;--card:#fff;--ink:#171717;--muted:#6b6b6b;--line:#e5e5e5;--gate:#b45309;--gate-bg:#fff7ed}
@media (prefers-color-scheme:dark){:root{--bg:#111;--card:#1b1b1b;--ink:#eee;--muted:#a3a3a3;--line:#2e2e2e;--gate:#fbbf24;--gate-bg:#2a1f0d}}
*{box-sizing:border-box}body{margin:0;padding:16px;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:20px 0 8px;color:var(--muted);font-weight:600}
.line{color:var(--muted);margin:0}.measures{color:var(--muted);margin:4px 0 0}
.stopped{color:var(--gate);font-weight:600}
.floor{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:12px;overflow-x:auto;padding-bottom:8px}
.col h3{font-size:13px;margin:0 0 8px}.col h3 span{color:var(--muted);font-weight:400}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:8px}
.card.waiting{border-color:var(--gate)}.card header{margin-bottom:2px}
.meta{color:var(--muted);margin:2px 0;font-size:12px}.gate{background:var(--gate-bg);color:var(--gate);border-radius:6px;padding:4px 8px;margin:6px 0;font-weight:600}
details{margin-top:6px;font-size:12px}ul{padding-left:16px;margin:4px 0}li span{font-weight:600}li em{color:var(--muted)}time{color:var(--muted)}
.empty{color:var(--muted);font-size:12px}a{color:inherit}
@media (max-width:640px){.floor{grid-auto-flow:row;grid-auto-columns:auto}}
</style></head><body>
<h1>Factory floor</h1>
<p class="line">${state.line === "running" ? "Running" : `<span class="stopped">Stopped: ${esc(state.line)}</span>`} · ${state.parallel} at a time · updated ${new Date(now).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
${m}
<h2>Waiting for you (${waiting.length})</h2>
${waiting.length ? waiting.map((i) => card(i, repo, now)).join("") : '<p class="empty">Nothing needs you.</p>'}
<h2>On the line</h2>
<div class="floor">${columns
    .map(
      ([s, list]) =>
        `<section class="col" data-name="${s}"><h3>${LABEL[s] ?? s} <span>${list.length}</span></h3>${list.length ? list.map((i) => card(i, repo, now)).join("") : '<p class="empty">Empty</p>'}</section>`,
    )
    .join("")}</div>
<h2>Merged recently</h2>
${done.length ? done.map((i) => card(i, repo, now)).join("") : '<p class="empty">None yet.</p>'}
</body></html>`;
}
