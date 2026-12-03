// The owner's gates, in Keep it moving (docs/factory/README.md, "Where the owner sees it"). A gate
// is a kim interview: the walkthrough's videos and scenes, or the designer's mockups, with one
// question whose answer becomes the item's next event. `factory reconcile` reads the answers.
// The page and the decision are pure functions here; factory.mjs talks to kim.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

export const GATES = {
  walkthrough: {
    prompt: "Is this ready to merge?",
    options: ["Approve", "Ask for changes"],
    approve: "walkthrough-approve",
    change: "walkthrough-comment",
  },
  mockup: {
    prompt: "Build this design?",
    options: ["Approve the pick", "Ask for changes"],
    approve: "mockup-approve",
    change: "mockup-change",
  },
};

export const CHANGES_PROMPT =
  "What should change? For a video, start each point with its time (0:42 the empty state).";

// One recorded run: the videos (desktop and phone), and each scene's words and findings.
export function readWalkthrough(dir) {
  if (!existsSync(dir)) return { videos: [], scenes: [] };
  const files = readdirSync(dir, { recursive: true }).map(String);
  const videos = files
    .filter((f) => f.endsWith(".mp4"))
    .map((f) => ({
      file: join(dir, f),
      width: /phone/.test(f) ? "phone" : "desktop",
      bytes: statSync(join(dir, f)).size,
    }));
  const scenes = files
    .filter((f) => /scene-\d+-\d+\.json$/.test(f))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
  return { videos, scenes };
}

// The page the owner watches. Videos are embedded (they are small: scenarios.mjs shrinks them).
export function walkthroughPage(item, { videos, scenes }, readVideo) {
  const vids = videos
    .map(
      (v) =>
        `<figure data-name="${v.width} video"><figcaption>${v.width === "phone" ? "Phone, 390 wide" : "Desktop, 1280 wide"}</figcaption><video controls preload="metadata" playsinline src="data:video/mp4;base64,${readVideo(v.file)}"></video></figure>`,
    )
    .join("");
  const rows = scenes
    .map(
      (s) =>
        `<li><b>${esc(s.example)}</b> <span class="w">${s.width}px</span>${s.findings?.length ? `<ul class="bad">${s.findings.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ' <span class="ok">checks pass</span>'}${s.known?.length ? ` <span class="w">(${s.known.length} known problem${s.known.length > 1 ? "s" : ""} on main)</span>` : ""}</li>`,
    )
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Walkthrough</title><style>
:root{--bg:#fff;--ink:#171717;--muted:#6b6b6b;--ok:#15803d;--bad:#b91c1c}
@media (prefers-color-scheme:dark){:root{--bg:#111;--ink:#eee;--muted:#a3a3a3;--ok:#4ade80;--bad:#f87171}}
body{margin:0;padding:16px;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 4px}p{color:var(--muted);margin:0 0 12px}
.videos{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}figure{margin:0}
figcaption{color:var(--muted);font-size:12px;margin-bottom:4px}
figure[data-name="desktop video"] video{width:min(960px,100%)}figure[data-name="phone video"] video{width:min(320px,100%)}
ol{padding-left:20px}li{margin:4px 0}.w{color:var(--muted);font-size:12px}.ok{color:var(--ok);font-size:12px}.bad{color:var(--bad)}
</style></head><body>
<h1>${esc(item.title)}</h1>
<p>${esc(item.id)}${item.pr ? ` · PR #${item.pr}` : ""} · the agreed examples, acted out at both widths. The design check passed it.</p>
<div class="videos">${vids || "<p>No video was recorded.</p>"}</div>
<h2>Scenes</h2><ol>${rows || "<li>No scenes recorded.</li>"}</ol>
</body></html>`;
}

// The owner's answer to a gate, from `kim session show`: null until the decision is answered.
export function decision(kind, questions) {
  const gate = GATES[kind];
  const text = (a) =>
    a == null ? "" : typeof a === "string" ? a : JSON.stringify(a.value ?? a.values ?? a);
  const pick = questions.find((q) => q.prompt === gate.prompt);
  if (!pick?.answer) return null;
  const chosen = text(pick.answer);
  const notes = text(questions.find((q) => q.prompt === CHANGES_PROMPT)?.answer).trim();
  const approved = chosen.includes(gate.options[0]) && !chosen.includes(gate.options[1]);
  const detail = [chosen.split(" — ")[1], notes].filter(Boolean).join("; ").replace(/^"|"$/g, "");
  return approved
    ? { type: gate.approve, detail: detail || undefined }
    : { type: gate.change, detail: detail || "changes asked (see the interview)" };
}
