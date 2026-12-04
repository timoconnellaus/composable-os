#!/usr/bin/env node
// The factory's control (docs/factory/README.md). Run `factory <command>` (on the PATH after `pnpm factory install`).
//
//   queue                 ready stage steps and factory issues not yet items, in order
//   add <stage>.<step> | issue <n> | brief <id> --title <t> --file <md>   [--kind bug|change|factory] [--screens] [--mockup-agreed] [--builder opus|fable] [--urgent]
//   next                  the item to start next (respects the stopped line and parallelism)
//   start <id>            create the item's Orca workspace and launch its contract session
//   launch <id>           launch the session for the item's current station
//   event <id> <type>     [--sha <sha>] [--pr <n>] [--detail <text>]   (machine.mjs lists the types;
//                         built and fixed run the API contract guard first, contract.mjs)
//   scenarios <id> [--sha <sha>] [--walkthrough]   run the hidden scenarios from a clean checkout
//   reconcile             check every open item against GitHub
//   watch [--merge] [--feed] [--poll [--every <s>]]   the heartbeat: waits on kim's events (the
//                         owner's decisions, ranking and line, GitHub's CI and merges) and
//                         reconciles after each batch and every 30 minutes; --merge merges what is
//                         ready, --feed starts the next; --poll reconciles every <s> (120) instead
//   feed [--dry-run]      start the next item when the line has room (ranked stages, pulled steps)
//   parallel <n>          how many items are worked at once
//   browsers <n>          how many browser runs (e2e, pictures, scenario runs) at once
//   screens proved|wait   whether feed may take screen steps
//   merge <id>            merge, if the verdict and green CI are both for the PR's latest commit
//   rework <id> --by <#> --cause <class>   record rework on a merged item (a bug, a follow-up, a revert)
//   action <class> --fix <text>             record a retro's fix for a cause
//   retro <id> --cause <class> [--issue <n>]   the quick retro's verdict on an item
//   measures [--json]     escape rate, repeat-cause rate, first-pass yield, main health
//   rank <stage> ...      set the owner's stage ranking
//   line stop|run         stop or restart the whole line (a red main stops it)
//   kim [--init | push | events --file <batch.json>]   the factory in Keep it moving: its link;
//                         --init makes it and its GitHub webhook (once); push sends the state now;
//                         events applies a batch from `kim factory wait` (watch does this)
//   browser e2e|shoot|docs [args] [--checks]  from an item's workspace: e2e tests, the
//                         pictures or the docs, run by the factory under its own sandbox
//   status [<id>] [--json] the items on the line; with an id, its history; --json the state file
//   install               copy the guard hook into the factory's home
//   automations [--dry-run]  the Factory bot's standing GitHub automations (FACTORY_BOT names it)
//   where <path>          the item and role for a path

import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { readSpecs, summarise } from "../stage-status.mjs";
import { flags } from "./args.mjs";
import { browserCommand } from "./browser.mjs";
import { contractProblem } from "./contract.mjs";
import {
  closeGate,
  decisionGate,
  gateEvent,
  gateId,
  mockupGate,
  mockupRound,
  readWalkthrough,
  walkthroughGate,
  walkthroughParts,
} from "./gates.mjs";
import { gateFiles, ownerEvent, toSnapshot } from "./kim.mjs";
import {
  apply,
  NEEDS_SUMMARY,
  newItem,
  noteLast,
  order,
  role,
  TransitionError,
  troubles,
  verifierModel,
} from "./machine.mjs";
import { measures, reworkLinks } from "./measures.mjs";
import { effectiveRanking, looksLikeScreens, pulls } from "./plan.mjs";
import {
  readManifest,
  registerScriptTests,
  runScenarios,
  walkthroughProblem,
} from "./scenarios.mjs";
import { standIn } from "./session.mjs";
import { takeSlot } from "./slots.mjs";
import { browserSlots, home, itemAt, load, paths, save, shared } from "./store.mjs";

// The checkout the factory reads specs, roles and docs from. The installed copy (`factory install`)
// is told it by the shim, so item workspaces branched from an older main still get today's rules.
const ROOT = resolve(process.env.FACTORY_REPO ?? join(import.meta.dirname, "../.."));
const MODELS = {
  opus: "claude-opus-5-5",
  fable: "claude-fable-5-2",
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
};
function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  });
}

// The first absolute "path" in Orca's JSON reply, wherever its shape puts it.
function findPath(v) {
  if (!v || typeof v !== "object") return null;
  if (typeof v.path === "string" && v.path.startsWith("/")) return v.path;
  for (const x of Object.values(v)) {
    const p = findPath(x);
    if (p) return p;
  }
  return null;
}

function stepId(stage, step) {
  return `s${stage}-${step}`;
}

function readySteps(stages = summarise(readSpecs(ROOT)).stages) {
  return stages.flatMap((s) =>
    s.next
      .filter((st) => /^\d+$/.test(String(st.id)))
      .map((st) => ({
        stage: s.stage,
        step: Number(st.id),
        title: `${s.name}: ${st.text.split(/(?<=[.:;])\s/)[0].replace(/[.:;]$/, "")}`,
        text: st.text,
        file: s.file,
      })),
  );
}

// The order the factory works in (plan.mjs): the owner's ranking with started stages first, and
// the steps a ranked stage waits on pulled forward. A stage is started when some of its steps
// are built or are items.
function stagePlan(s) {
  const { stages } = summarise(readSpecs(ROOT));
  const ranked = new Set(s.ranking);
  const started = new Set(
    [
      ...stages.filter((x) => x.built > 0 || x.inProgress > 0).map((x) => x.stage),
      ...Object.values(s.items).map((i) => i.source?.stage),
    ].filter((x) => ranked.has(x)),
  );
  const finished = new Set(stages.filter((x) => x.built >= x.total).map((x) => x.stage));
  const ranking = effectiveRanking(
    s.ranking.filter((x) => !finished.has(x)),
    started,
  );
  return { stages, ranking, pulls: pulls(stages, ranking), ready: readySteps(stages) };
}

function factoryIssues() {
  try {
    const raw = sh("gh", [
      "issue",
      "list",
      "--state",
      "open",
      "--label",
      "factory",
      "--json",
      "number,title,labels",
      "--limit",
      "100",
    ]);
    return JSON.parse(raw).map((i) => ({
      issue: i.number,
      title: i.title,
      kind: i.labels.some((l) => l.name === "bug")
        ? "bug"
        : i.labels.some((l) => l.name === "factory-fix")
          ? "factory"
          : "change",
      // `screens`: the item changes a screen, so it gets the design check and a walkthrough.
      // `mockup-agreed`: a small screen fix that needs no mockup round.
      screens: i.labels.some((l) => l.name === "screens"),
      mockupAgreed: i.labels.some((l) => l.name === "mockup-agreed"),
    }));
  } catch {
    return [];
  }
}

// The measures for kim's floor, read from GitHub at most every 15 minutes (a push follows every
// change). Best effort: without gh, the last measures read, or none.
function floorMeasures(s) {
  const file = join(shared(), "kim", "measures.json");
  const cached = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  if (cached && Date.now() - new Date(cached.at) < 15 * 60_000) return cached.measures;
  try {
    const m = gatherMeasures(s);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), measures: m }));
    return m;
  } catch {
    return cached?.measures ?? null;
  }
}

// kim holds the floor (README, "Where the owner sees it"): after every change the whole state goes
// to the factory in kim, with the open gates' videos and mockups as files (`kim factory push`
// uploads each once). Best effort: a push that fails never stops the line, but says so.
function pushKim(s) {
  if (!s.kim?.id) return;
  try {
    if (syncDecisions(s)) save(s);
    const snapshot = toSnapshot(s, {
      plan: stagePlan(s),
      measures: floorMeasures(s),
      repo: s.kim.repo,
    });
    // A gate whose files are gone (its item's workspace cleaned up) is left out, not the push.
    snapshot.gates = snapshot.gates.filter((g) => gateFiles(g).every((f) => existsSync(f)));
    const live = new Set(snapshot.gates.map((g) => g.id));
    for (const i of snapshot.items)
      if (i.waiting?.gate && !live.has(i.waiting.gate)) i.waiting.gate = null;
    for (const i of snapshot.items)
      for (const h of i.history) h.links = h.links.filter((l) => !l.gate || live.has(l.gate));
    const file = join(shared(), "kim", "state.json");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`);
    sh("kim", ["factory", "push", s.kim.id, "--file", file]);
  } catch (err) {
    console.error(
      `(the floor in kim wasn't updated at ${new Date().toISOString()}: ${(err.stderr || err.message).trim().split("\n")[0]})`,
    );
  }
}

// A walkthrough video is cut into parts of about 1.25 MB (about six minutes at its normal quality),
// so the owner's page loads one part at a time rather than one long file.
const VIDEO_BUDGET = 1_250_000;
const duration = (file) =>
  Number(
    sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]),
  );
function splitVideo(file, dir) {
  const size = statSync(file).size;
  if (size <= VIDEO_BUDGET) return [file];
  mkdirSync(dir, { recursive: true });
  const seconds = duration(file);
  const per = Math.floor((seconds * VIDEO_BUDGET * 0.85) / size);
  const stem = join(dir, basename(file, ".mp4"));
  // Re-encoded so each part starts on a keyframe; the parts stay at the walkthrough's quality.
  sh("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    file,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "30",
    "-pix_fmt",
    "yuv420p",
    "-force_key_frames",
    `expr:gte(t,n_forced*${per})`,
    "-f",
    "segment",
    "-segment_time",
    String(per),
    "-reset_timestamps",
    "1",
    "-movflags",
    "+faststart",
    "-an",
    `${stem}-part%02d.mp4`,
  ]);
  return readdirSync(dir)
    .filter((f) => f.startsWith(`${basename(stem)}-part`))
    .sort()
    .map((f) => join(dir, f));
}

// A gate for the owner in kim (gates.mjs): the walkthrough's recording, or the designer's options.
// Kept in the engine's state (`s.gates`), since every push replaces kim's copy; the item points at
// it while it waits there. The files are copied to the factory's shared folder, so what the owner
// decides on can't change under them and outlives the item's workspace until it is cleaned up.
function openWalkthroughGate(s, item) {
  const run = readWalkthrough(item.scenarioRun?.videos ?? "");
  const previous = s.gates?.[gateId(item, "walkthrough")] ?? null;
  const round = previous ? previous.round + 1 : 1;
  const dir = join(shared(), "gates", item.id, `walkthrough-${round}`);
  const videos = run.videos.flatMap((v, n) => {
    const files = splitVideo(v.file, join(dir, String(n + 1)));
    return files.map((file, k) => ({
      file,
      source: v.source,
      width: v.width,
      seconds: duration(file),
      part: k + 1,
      of: files.length,
    }));
  });
  const gate = walkthroughGate(item, {
    parts: walkthroughParts(videos),
    scenes: run.scenes,
    previous,
    now: new Date().toISOString(),
  });
  s.gates = { ...s.gates, [gate.id]: gate };
  console.log(
    `walkthrough gate for ${item.id}: round ${gate.round}, ${gate.video.parts.length} part(s)`,
  );
  return gate.id;
}

// The folder the designer leaves a round's options in, inside the item's workspace (git ignores
// it): the mockups and `mockup.json` beside them (roles/designer.md).
const mockupDir = (item, round) => join(item.worktree, ".factory", "mockup", `round-${round}`);
const mockupRoundOf = (item) => item.history.filter((h) => h.event === "mockup-ready").length + 1;

function openMockupGate(s, item, round) {
  const from = mockupDir(item, round);
  const manifest = join(from, "mockup.json");
  if (!existsSync(manifest))
    throw new TransitionError(`no ${manifest}: leave the options and mockup.json there first`);
  const dir = join(shared(), "gates", item.id, `mockup-${round}`);
  rmSync(dir, { recursive: true, force: true });
  cpSync(from, dir, { recursive: true });
  const json = JSON.parse(readFileSync(join(dir, "mockup.json"), "utf8"));
  const previous = s.gates?.[gateId(item, "mockup")] ?? null;
  let r;
  try {
    r = mockupRound(json, { round, request: item.mockupRequest ?? null, dir });
  } catch (err) {
    throw new TransitionError(`mockup.json: ${err.message}`);
  }
  for (const o of r.options)
    if (!existsSync(o.file))
      throw new TransitionError(`option ${o.id}'s file ${o.file} is missing`);
  const gate = mockupGate(item, {
    round: r,
    why: json.why,
    previous,
    now: new Date().toISOString(),
  });
  s.gates = { ...s.gates, [gate.id]: gate };
  console.log(`mockup gate for ${item.id}: round ${round}, ${r.options.length} option(s)`);
  return gate.id;
}

// An item held for the owner with no open gate gets a decision gate (gates.mjs, decisionGate: send
// it back, try again, drop it); an item that no longer waits has its decision gate closed. Says
// whether anything changed.
function syncDecisions(s) {
  const now = new Date().toISOString();
  let changed = false;
  for (const item of open(s)) {
    const gate = s.gates?.[item.gate] ?? null;
    if (gate?.type === "decision" && gate.status === "open" && !item.waiting) {
      s.gates[gate.id] = closeGate(gate, now);
      s.items[item.id] = { ...item, gate: null };
      changed = true;
    } else if (item.waiting && gate?.status !== "open") {
      const previous = s.gates?.[gateId(item, "decision")] ?? null;
      const next = decisionGate(item, { previous, now });
      if (!next) continue;
      s.gates = { ...s.gates, [next.id]: next };
      s.items[item.id] = { ...item, gate: next.id };
      changed = true;
    }
  }
  return changed;
}

// A factory-fix issue for a factory problem a session hit. The repository is public, so the issue
// carries only the summary and where to read the rest (`factory status`), never the detail, which
// may quote a hidden scenario or a private brief. Null when it couldn't be filed.
function factoryIssue(item, summary) {
  try {
    const url = sh("gh", [
      "issue",
      "create",
      "--label",
      "factory-fix",
      "--title",
      `Factory: ${summary ?? `a session on ${item.id} was blocked`}`.slice(0, 200),
      "--body",
      [
        `The ${item.station} session on factory item ${item.id} was blocked by the factory itself, not by the item.`,
        "",
        `> ${summary ?? "(no summary)"}`,
        "",
        `The full report is in the item's history: \`factory status ${item.id}\`.`,
      ].join("\n"),
    ]).trim();
    return Number(url.split("/").at(-1)) || null;
  } catch (err) {
    console.error(`(couldn't file the factory-fix issue: ${err.message.split("\n")[0]})`);
    return null;
  }
}

// The owner's decision on a gate, from kim (`gate.decided`): the item's next event, the gate
// closed, and the session for the item's next station launched, as reconcile does.
function decideGate(s, payload) {
  const gate = s.gates?.[payload.gate];
  const item = s.items[payload.item ?? gate?.item];
  const e = gateEvent(gate, payload);
  if (!e || !item || item.gate !== gate.id) {
    console.log(`(a decision on ${payload.gate}, round ${payload.round}, no longer applies)`);
    return null;
  }
  const now = new Date().toISOString();
  let next = { ...apply(item, { type: e.type, detail: e.detail }), gate: null };
  if (e.option)
    next = {
      ...next,
      mockup: {
        round: gate.round,
        option: e.option.id,
        label: e.option.label,
        title: e.option.title,
        file: e.option.file,
      },
      mockupRequest: null,
    };
  if (e.request !== undefined) next = { ...next, mockupRequest: e.request };
  s.gates[gate.id] = closeGate(gate, now);
  // Passing the design check over its finding goes to the walkthrough the check recorded.
  if (next.waiting?.reason === "watch the walkthrough")
    next = { ...next, gate: openWalkthroughGate(s, next) };
  s.items[item.id] = next;
  console.log(print(next));
  return { before: item, after: next };
}

// A finished item (merged or dropped) gives back its Orca workspace and branch, and its hidden
// scenarios (once merged, they are regression tests in the repo) and scenario runs. Its brief and
// its walkthroughs stay for the retro, and so do the sessions' transcripts (Claude keeps them).
function cleanUp(item) {
  try {
    sh("orca", [
      "worktree",
      "rm",
      "--worktree",
      `path:${item.worktree}`,
      "--force",
      "--delete-branch",
      "--json",
    ]);
  } catch (err) {
    if (existsSync(item.worktree)) {
      console.error(`(couldn't remove ${item.id}'s workspace: ${err.message.split("\n")[0]})`);
      return item;
    }
  }
  rmSync(paths.scenarios(item.id), { recursive: true, force: true });
  rmSync(join(shared(), "gates", item.id), { recursive: true, force: true });
  rmSync(join(shared(), "gates", `${item.id}.html`), { force: true });
  const runs = join(home(), "runs");
  if (existsSync(runs))
    for (const f of readdirSync(runs).filter((f) => f.startsWith(`${item.id}-`)))
      rmSync(join(runs, f), { recursive: true, force: true });
  console.log(`cleaned up ${item.id}: its workspace, branch and scenarios`);
  return {
    ...item,
    worktree: null,
    workspaceWas: item.worktree,
    cleanedAt: new Date().toISOString(),
  };
}

// The quick retro after an item that had trouble (docs/factory/roles/retro.md, "After an item").
// It runs in one standing workspace on main, kept for retros, since the item's own is removed.
function retroWorkspace(s) {
  if (s.retroWorktree && existsSync(s.retroWorktree)) {
    try {
      sh("git", ["fetch", "--quiet", "origin", "main"], { cwd: s.retroWorktree });
      sh("git", ["checkout", "--quiet", "--detach", "origin/main"], { cwd: s.retroWorktree });
    } catch {
      // A stale checkout still holds the docs the retro reads.
    }
    return s.retroWorktree;
  }
  const out = JSON.parse(
    sh("orca", [
      "worktree",
      "create",
      "--repo",
      `path:${repoRoot()}`,
      "--name",
      "factory-retro",
      "--branch",
      "factory/retro",
      "--base-branch",
      "origin/main",
      "--no-parent",
      "--json",
    ]),
  );
  const path = findPath(out);
  if (!path) throw new Error("orca worktree create returned no path for the retro workspace");
  return path;
}

function launchRetro(s, item) {
  const worktree = retroWorkspace(s);
  s.retroWorktree = worktree;
  guardWorkspace(worktree, { role: "retro", id: "retro" });
  const file = join(ROOT, "docs/factory/roles/retro.md");
  const record = { ...item, troubles: troubles(item) };
  const prompt = [
    `You are the retro for factory item ${item.id}: ${item.title}. Do the quick retro ("After an item") in your role below.`,
    `Read ${join(ROOT, "docs/factory/README.md")} first. \`factory\` is a command on your PATH; run it as a plain command.`,
    `Its workspace was ${item.worktree ?? item.workspaceWas}; its sessions' transcripts are under $CLAUDE_CONFIG_DIR/projects/ (or ~/.claude/projects/), in the folder named from that path with every / and . turned into -.`,
    `When you finish, run \`factory retro ${item.id} --cause <class> [--issue <n>]\` and stop.`,
    "",
    "The item's record:",
    "```json",
    JSON.stringify(record, null, 2),
    "```",
    "",
    existsSync(file) ? readFileSync(file, "utf8") : "",
  ].join("\n");
  sh("orca", [
    "agent",
    "launch",
    "--agent",
    "claude",
    "--worktree",
    `path:${worktree}`,
    "--model",
    MODELS.opus,
    "--prompt",
    prompt,
    "--json",
  ]);
  console.log(`launched the retro for ${item.id}: ${record.troubles.join("; ")}`);
  return { ...item, retro: { launchedAt: new Date().toISOString(), troubles: record.troubles } };
}

// Orca knows the repository by its main checkout, not by any worktree of it.
const repoRoot = () =>
  dirname(
    sh("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: ROOT }).trim(),
  );

const open = (s) => Object.values(s.items).filter((i) => !["done", "dropped"].includes(i.station));

// The measures (measures.mjs), with what they need from GitHub.
function gatherMeasures(s) {
  const prs = JSON.parse(
    sh("gh", [
      "pr",
      "list",
      "--state",
      "all",
      "--search",
      "Reworks in:body",
      "--json",
      "number,body,createdAt",
      "--limit",
      "200",
    ]),
  );
  const mainRuns = JSON.parse(
    sh("gh", [
      "run",
      "list",
      "--branch",
      "main",
      "--workflow",
      "ci.yml",
      "--limit",
      "20",
      "--json",
      "conclusion",
    ]),
  );
  return measures({
    items: Object.values(s.items),
    rework: s.rework,
    actions: s.actions,
    reworkPrs: reworkLinks(prs),
    mainRuns,
  });
}

// A batch of kim's events (`kim factory wait`): the owner's decisions on gates, their ranking and
// line, and GitHub's (which need only the reconcile the heartbeat runs after the batch). Each event
// on its own, so one that fails is logged and the rest still apply; then the cursor, so the next
// wait acknowledges the batch.
function applyEvents(s, batch) {
  const before = Object.fromEntries(open(s).map((i) => [i.id, i]));
  const again = new Set();
  let github = 0;
  for (const e of batch.events ?? []) {
    try {
      if (e.type === "gate.decided") {
        const d = decideGate(s, e.payload ?? {});
        if (d && d.after.station === d.before.station) again.add(d.after.id);
      } else if (["ranking.changed", "line.stopped", "line.running"].includes(e.type)) {
        Object.assign(s, ownerEvent(s, e));
        console.log(
          e.type === "ranking.changed"
            ? `ranking: ${s.ranking.join(", ") || "(none)"}`
            : `line ${s.line}`,
        );
      } else if (e.type.startsWith("github.")) github++;
      else console.log(`(an event factory doesn't know: ${e.type})`);
    } catch (err) {
      console.error(`(event ${e.id} ${e.type} failed: ${err.message.split("\n")[0]})`);
    }
  }
  if (github) console.log(`${github} GitHub event(s): reconciling`);
  if (batch.cursor != null) s.kim = { ...s.kim, cursor: batch.cursor };
  save(s);
  launchMoved(s, before, again);
  // A walkthrough approved goes to CI, which the bot (when there is one) watches.
  for (const item of open(s))
    if (item.station === "ci" && before[item.id] && before[item.id].station !== "ci")
      try {
        watchCi(item);
      } catch (err) {
        console.error(`(couldn't watch ${item.id}'s CI: ${err.message.split("\n")[0]})`);
      }
}

// How long the heartbeat waits on kim before it reconciles anyway (the owner's choice, 2026-12-03).
const WAIT_MS = 30 * 60_000;

// Each open item that moved to a station with a session (a CI fix, a build after the owner's
// comments, another round of mockups) gets its session, as `event` does. `before` maps ids to the
// items as they were; `again` names items to launch even at the same station.
function launchMoved(s, before, again = new Set()) {
  for (const item of open(s)) {
    const was = before[item.id];
    if (!was || item.waiting) continue;
    if (was.station === item.station && !again.has(item.id)) continue;
    if (["idle", null].includes(role(item))) continue;
    try {
      const l = launch(item);
      console.log(`launched ${l.role} for ${item.id} on ${l.model}`);
    } catch (err) {
      console.error(`(couldn't launch ${item.id}'s session: ${err.message.split("\n")[0]})`);
    }
  }
}

function print(item) {
  const wait = item.waiting ? `  ⏸ ${item.waiting.reason}` : "";
  const pr = item.pr ? ` #${item.pr}` : "";
  return `${item.id.padEnd(8)} ${item.station.padEnd(11)} ${item.title}${pr}${wait}`;
}

function rolePrompt(item, r) {
  const file = join(ROOT, "docs/factory/roles", `${r}.md`);
  const brief = existsSync(file) ? readFileSync(file, "utf8") : "";
  const src = item.source?.stage
    ? `Stage ${item.source.stage} step ${item.source.step} (docs/stages/, its Status section).`
    : item.source?.issue
      ? `GitHub issue #${item.source.issue}.`
      : "";
  // A private item's brief is kept in the factory's home, never on GitHub; it goes in the prompt.
  const own = item.source?.brief && existsSync(paths.brief(item.id));
  const request = own
    ? [
        "",
        "The item's brief (private: describe the change plainly in the PR, but don't paste the brief into a PR, an issue or a commit message):",
        "",
        readFileSync(paths.brief(item.id), "utf8").trim(),
        "",
      ]
    : [];
  const last = item.history.at(-1);
  // Where the designer leaves this round's options, and the mockup the owner agreed.
  const design =
    r === "designer"
      ? [
          "",
          `Leave this round's options (round ${mockupRoundOf(item)}) and their mockup.json in ${mockupDir(item, mockupRoundOf(item))}/ (step 4 of your role).`,
        ]
      : item.mockup?.file && ["builder", "verifier", "design"].includes(r)
        ? [
            "",
            `The mockup the owner agreed: option ${item.mockup.label} (${item.mockup.title}), round ${item.mockup.round}: ${item.mockup.file}`,
          ]
        : [];
  return [
    `You are the ${r} for factory item ${item.id}: ${item.title}. ${src}`,
    `Read ${join(ROOT, "docs/factory/README.md")} and your role below before anything else. When you`,
    `finish, run the event your role names (factory event ${item.id} <type> ...) and stop. If you`,
    `can't finish your station, don't just stop: run factory event ${item.id} blocked --detail "<why, and what you need>".`,
    `\`factory\` is a command on your PATH; this workspace's branch may not have the factory's files. Run it as a plain command (no cd, pipe, redirect or $(...)): only a plain call runs outside the sandbox. It takes your commit from HEAD, and \`--sha main\` for main.`,
    ...request,
    ...design,
    ...(last?.detail ? ["", `Why you were called: ${last.event}: ${last.detail}`] : []),
    "",
    brief,
  ].join("\n");
}

const ROLE_EVENTS = {
  contract: ["contract-ok", "contract-drift", "blocked"],
  designer: ["mockup-ready", "blocked"],
  builder: ["built", "blocked"],
  verifier: ["verify-pass", "verify-fail", "blocked"],
  design: ["design-pass", "design-fail", "blocked"],
  "ci-fixer": ["fixed", "blocked"],
};

const ROLE_MODEL = (item, r) =>
  ({
    contract: "opus",
    designer: "fable",
    builder: item.builderModel,
    verifier: verifierModel(item),
    design: "fable",
    "ci-fixer": "sonnet",
  })[r];

function launch(item, { dryRun } = {}) {
  const r = role(item);
  if (!r || r === "idle") throw new Error(`${item.id} at ${item.station} has no session to launch`);
  if (!item.worktree) throw new Error(`${item.id} has no workspace yet: run start`);
  const model = MODELS[ROLE_MODEL(item, r)];
  const args = [
    "agent",
    "launch",
    "--agent",
    "claude",
    "--worktree",
    `path:${item.worktree}`,
    "--model",
    model,
    "--prompt",
    rolePrompt(item, r),
    "--json",
  ];
  if (dryRun) return { role: r, model, args };
  guardWorkspace(item.worktree, { role: r, id: item.id });
  sh("orca", args);
  return { role: r, model };
}

// After the verdict, the verified scenarios join the PR as regression tests. That commit adds only
// the scenario files, exactly as run, so the verdict moves to it; anything else means verifying again.
function adoptScenarios(item) {
  const m = readManifest(item.id);
  const git = (...a) => sh("git", a, { cwd: item.worktree }).trim();
  if (
    git("rev-parse", "HEAD") !== item.verdict.sha &&
    !git("rev-parse", "HEAD").startsWith(item.verdict.sha)
  )
    throw new Error(`${item.worktree} is not at the verified commit ${item.verdict.sha}`);
  if (git("status", "--porcelain")) throw new Error(`${item.worktree} has uncommitted changes`);
  for (const f of m.files) {
    mkdirSync(dirname(join(item.worktree, f.to)), { recursive: true });
    copyFileSync(join(paths.scenarios(item.id), f.from), join(item.worktree, f.to));
  }
  const targets = m.files.map((f) => f.to);
  // A script test runs in CI only if `pnpm lint` names it.
  const pkgFile = join(item.worktree, "package.json");
  const pkg = existsSync(pkgFile)
    ? registerScriptTests(readFileSync(pkgFile, "utf8"), targets)
    : null;
  if (pkg) writeFileSync(pkgFile, pkg);
  // Formatted as the repo formats, so the copy matches what the builder formatted.
  try {
    sh("pnpm", ["exec", "biome", "format", "--write", ...targets], { cwd: item.worktree });
  } catch {
    // A file Biome doesn't format stays as it is.
  }
  git("add", ...targets, ...(pkg ? ["package.json"] : []));
  // Already there, as on a second verify after a CI fix: the verdict stands as it is.
  if (!git("status", "--porcelain"))
    return { ...item, verdict: { ...item.verdict, scenariosAdded: true } };
  git(
    "commit",
    "-m",
    `Factory ${item.id}: the agreed scenarios as regression tests`,
    "-m",
    `Factory-Item: ${item.id}`,
  );
  git("push", "origin", "HEAD");
  const sha = git("rev-parse", "HEAD");
  const changed = git("diff", "--name-only", `${item.verdict.sha}..${sha}`)
    .split("\n")
    .filter(Boolean)
    .sort();
  const expected = [...targets, ...(pkg ? ["package.json"] : [])].sort();
  if (JSON.stringify(changed) !== JSON.stringify(expected))
    throw new Error(`the scenario commit changed ${changed.join(", ")}`);
  return { ...item, verdict: { ...item.verdict, sha, scenariosAdded: true } };
}

// GitHub's ci_finished event follows one PR, so each item waiting on CI gets a one-off automation
// that wakes the bot when its checks finish. Without a bot (FACTORY_BOT), run reconcile instead.
function watchCi(item) {
  const bot = process.env.FACTORY_BOT;
  if (!bot || !item.pr) return;
  const repo = sh("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim();
  sh("orca", [
    "automations",
    "create",
    "--bot",
    bot,
    "--name",
    `CI for ${item.id} (#${item.pr})`,
    "--once",
    "--on",
    `github.ci_finished subject=${repo}#${item.pr}`,
    "--prompt",
    `CI finished on factory item ${item.id}. Run factory reconcile, then act on factory status (docs/factory/roles/coordinator.md).`,
  ]);
  console.log(`the bot will wake when CI finishes on #${item.pr}`);
}

// The bot's standing automations. Run once, with the owner's agreement, after the bot exists.
// Orca starts nothing on the owner's own labels or comments (the bot acts as them), so these wake
// the bot for other people's issues, CI results and merges; the owner asks the bot in its chat.
const STANDING = (repo) => [
  [
    "Factory: new request",
    `github.labeled in=${repo} label=factory`,
    "An issue was labelled factory. Read it; if its examples are agreed, add it (factory add issue <n>), otherwise interview the owner.",
  ],
  [
    "Factory: bug filed",
    `github.labeled in=${repo} label=bug`,
    "A bug was filed. Trace it and take it through intake as a bug (docs/factory/roles/coordinator.md).",
  ],
  [
    "Factory: main went red",
    `github.ci_failed in=${repo}`,
    "CI failed. If it is on main and not flaky, stop the line (factory line stop). If it is a factory item's PR, run factory reconcile.",
  ],
  [
    "Factory: PR merged",
    `github.pr_merged in=${repo}`,
    "A PR merged. Run factory reconcile, then factory next.",
  ],
];

// Every session in an item's workspace runs the guard (scripts/factory/guard.mjs) before each tool
// call. It goes in the workspace's local Claude settings, which git ignores, so it needs nothing on
// the branch and no change to the repo's shared settings.
function guardWorkspace(worktree, { role: r, id } = {}) {
  const guard = join(shared(), "bin", "guard.mjs");
  if (!existsSync(guard)) throw new Error("the guard isn't installed: run factory install");
  const file = join(worktree, ".claude", "settings.local.json");
  const current = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const tilde = (p) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p);
  const homeRel = tilde(home());
  // Written again before each session, for its role: only the contract session may write its own
  // item's scenarios (the narrower allow wins over the home's deny).
  const own = r === "contract" && id ? tilde(paths.scenarios(id)) : null;
  // Three layers: the OS sandbox denies every Bash process the factory's home (globs, python and
  // node included); permission rules cover the Read, Grep and Glob tools and this file; the guard
  // hook checks every tool call against the item's role. Only the `factory` command runs outside
  // the sandbox, and it checks the caller's role itself.
  current.sandbox = {
    enabled: true,
    failIfUnavailable: true,
    allowUnsandboxedCommands: false,
    autoAllowBashIfSandboxed: true,
    excludedCommands: ["factory *", "gh *"],
    // Tests need local servers: workerd, the dev server for e2e and the screen checks.
    network: { allowLocalBinding: true },
    filesystem: {
      denyRead: [homeRel],
      ...(own ? { allowRead: [own], allowWrite: [own] } : {}),
    },
  };
  const hidden = own ? [`${homeRel}/briefs`, `${homeRel}/runs`] : [homeRel];
  const deny = [...hidden.flatMap((h) => [`Read(${h}/**)`, `Edit(${h}/**)`]), "Edit(.claude/**)"];
  // Permission rules are rewritten whole each time (the previous role's are not kept), and
  // `factory` runs without a prompt, so a session can't stall waiting for one.
  current.permissions = { allow: ["Bash(factory *)"], deny };
  current.hooks = {
    ...current.hooks,
    PreToolUse: [
      { matcher: "*", hooks: [{ type: "command", command: `node ${JSON.stringify(guard)}` }] },
    ],
  };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`);
  const exclude = join(
    sh("git", ["rev-parse", "--git-common-dir"], { cwd: worktree }).trim(),
    "info",
    "exclude",
  );
  const lines = existsSync(exclude) ? readFileSync(exclude, "utf8") : "";
  // The guard's settings and the designer's mockups (`.factory/`) stay out of every commit.
  const add = [".claude/settings.local.json", ".factory/"].filter(
    (l) => !lines.split("\n").includes(l),
  );
  if (add.length) writeFileSync(exclude, `${lines}\n${add.join("\n")}\n`);
}

const commands = {
  queue(f) {
    const s = load();
    const have = new Set(Object.keys(s.items));
    const plan = stagePlan(s);
    const steps = plan.ready
      .filter((x) => !have.has(stepId(x.stage, x.step)))
      .map((x) => ({
        ...newItem({
          id: stepId(x.stage, x.step),
          kind: "step",
          title: x.title,
          source: { stage: x.stage, step: x.step },
        }),
      }));
    const issues = f["no-gh"]
      ? []
      : factoryIssues()
          .filter((x) => !have.has(`i${x.issue}`))
          .map((x) =>
            newItem({
              id: `i${x.issue}`,
              kind: x.kind,
              title: x.title,
              source: { issue: x.issue },
              screens: x.screens,
              mockupAgreed: x.mockupAgreed,
            }),
          );
    const all = order([...issues, ...steps], plan.ranking, plan.pulls);
    if (f.json) return console.log(JSON.stringify(all, null, 2));
    for (const i of all) {
      const pulled = i.source?.stage && plan.pulls[`${i.source.stage}.${i.source.step}`];
      console.log(
        `${i.id.padEnd(8)} ${i.kind.padEnd(7)} ${i.title}${pulled ? `  (pulled forward: stage ${pulled} waits on it)` : ""}`,
      );
    }
    console.log(`\nworking order: ${plan.ranking.join(", ") || "(no ranking: factory rank)"}`);
    console.log(`\n${all.length} not yet items. Add one: factory add <stage>.<step> | issue <n>`);
  },

  add(f) {
    const s = load();
    const [what, n] = f._;
    let item;
    if (what === "brief") {
      // A private item: its brief stays in the factory's home (a security fix, say).
      if (!/^[a-z0-9-]{2,24}$/.test(n ?? "")) throw new Error("add brief <id> needs a short id");
      if (!f.title || !f.file) throw new Error("add brief <id> needs --title and --file");
      mkdirSync(dirname(paths.brief(n)), { recursive: true });
      copyFileSync(f.file, paths.brief(n));
      item = newItem({
        id: n,
        kind: f.kind ?? "change",
        title: f.title,
        source: { brief: true },
        screens: !!f.screens,
        mockupAgreed: !!f["mockup-agreed"],
        builderModel: f.builder,
      });
    } else if (what === "issue") {
      const issue = Number(n);
      const { title, labels } = JSON.parse(
        sh("gh", ["issue", "view", String(issue), "--json", "title,labels"]),
      );
      const has = (name) => labels.some((l) => l.name === name);
      item = newItem({
        id: `i${issue}`,
        kind: f.kind ?? (has("bug") ? "bug" : has("factory-fix") ? "factory" : "change"),
        title,
        source: { issue },
        screens: !!f.screens || has("screens"),
        mockupAgreed: !!f["mockup-agreed"] || has("mockup-agreed"),
        builderModel: f.builder,
      });
    } else {
      const [stage, step] = (what ?? "").split(".").map(Number);
      const ready = readySteps().find((x) => x.stage === stage && x.step === step);
      if (!ready)
        throw new Error(`stage ${stage} step ${step} is not ready (pnpm stage:status --next)`);
      item = newItem({
        id: stepId(stage, step),
        kind: f.kind ?? "step",
        title: ready.title,
        source: { stage, step },
        screens: !!f.screens,
        mockupAgreed: !!f["mockup-agreed"],
        builderModel: f.builder,
      });
    }
    if (s.items[item.id]) throw new Error(`${item.id} is already an item`);
    item.urgent = !!f.urgent;
    s.items[item.id] = item;
    save(s);
    console.log(print(item));
  },

  next() {
    const s = load();
    if (s.line !== "running")
      return console.log(`The line is stopped (${s.line}). factory line run`);
    const busy = open(s).filter((i) => i.station !== "queued");
    if (busy.length >= s.parallel)
      return console.log(
        `At capacity (${busy.length}/${s.parallel}): ${busy.map((i) => i.id).join(", ")}`,
      );
    const plan = stagePlan(s);
    const [first] = order(
      open(s).filter((i) => i.station === "queued"),
      plan.ranking,
      plan.pulls,
    );
    console.log(first ? print(first) : "Nothing queued. factory queue lists what can be added.");
  },

  // Keep the line supplied: when there is room, start the next queued item, or else add and
  // start the next ready step of a ranked stage. Screen steps wait until screens are proved
  // (`factory screens proved`); bugs and factory fixes come in through `add`.
  feed(f) {
    const s = load();
    if (s.line !== "running") return console.log(`The line is stopped (${s.line}).`);
    const busy = open(s).filter((i) => i.station !== "queued");
    if (busy.length >= s.parallel)
      return console.log(`At capacity (${busy.length}/${s.parallel}).`);
    const plan = stagePlan(s);
    let [item] = order(
      open(s).filter((i) => i.station === "queued"),
      plan.ranking,
      plan.pulls,
    );
    if (!item) {
      const ranked = new Set(plan.ranking);
      const candidates = plan.ready
        .filter((x) => !s.items[stepId(x.stage, x.step)])
        .filter((x) => ranked.has(x.stage) || plan.pulls[`${x.stage}.${x.step}`] !== undefined)
        .filter((x) => s.screensProved || !looksLikeScreens(x.text))
        .map((x) =>
          newItem({
            id: stepId(x.stage, x.step),
            kind: "step",
            title: x.title,
            source: { stage: x.stage, step: x.step },
          }),
        );
      // Open factory issues (bugs, the retros' factory fixes) go before stage steps.
      const issues = f["no-gh"]
        ? []
        : factoryIssues()
            .filter((x) => !s.items[`i${x.issue}`])
            .map((x) =>
              newItem({
                id: `i${x.issue}`,
                kind: x.kind,
                title: x.title,
                source: { issue: x.issue },
                screens: x.screens,
                mockupAgreed: x.mockupAgreed,
              }),
            );
      [item] = order([...issues, ...candidates], plan.ranking, plan.pulls);
      if (!item) return console.log("Nothing to feed: no ready step in a ranked stage.");
      if (f["dry-run"]) return console.log(`would add and start ${item.id}: ${item.title}`);
      s.items[item.id] = item;
      save(s);
      console.log(`added ${item.id}: ${item.title}`);
    } else if (f["dry-run"]) return console.log(`would start ${item.id}: ${item.title}`);
    commands.start({ _: [item.id] });
  },

  // Browser work a session's sandbox can't do (browser.mjs): the factory runs it in the caller's
  // workspace, outside that sandbox but inside its own, which hides the factory's home just as the
  // session's does. Only the commands in BROWSER_COMMANDS, with their arguments as given.
  browser() {
    const item = itemAt(load(), process.cwd());
    if (!item) throw new TransitionError("factory browser runs in an item's workspace");
    const run = browserCommand(rest, { home: home() });
    // Chromium runs take one of the owner's browser slots (slots.mjs); each slot has its own
    // e2e port, so two runs never meet on one dev server.
    const slot = run.browser
      ? takeSlot(browserSlots(), load().browsers ?? 2, { label: item.id })
      : null;
    console.log(`running ${run.show} (the factory's home stays hidden)`);
    try {
      const r = spawnSync(run.command, run.args, {
        cwd: item.worktree,
        stdio: "inherit",
        env: {
          ...process.env,
          ...run.env,
          ...(slot ? { E2E_PORT: String(5200 + slot.index) } : {}),
          PATH: `${dirname(process.execPath)}:${process.env.PATH}`,
        },
      });
      process.exitCode = r.status ?? 1;
    } finally {
      slot?.release();
    }
  },

  // How many items are worked at once, and how many of their browser runs (e2e, pictures,
  // scenario runs) may run at once: `factory parallel 10`, `factory browsers 2`.
  parallel(f) {
    const n = Number(f._[0]);
    if (!Number.isInteger(n) || n < 1) throw new Error("factory parallel <n>, n at least 1");
    const s = load();
    s.parallel = n;
    save(s);
    console.log(`${n} items at a time; browser runs ${s.browsers ?? 2} at a time`);
  },

  browsers(f) {
    const n = Number(f._[0]);
    if (!Number.isInteger(n) || n < 1) throw new Error("factory browsers <n>, n at least 1");
    const s = load();
    s.browsers = n;
    save(s);
    console.log(`browser runs ${n} at a time; ${s.parallel} items at a time`);
  },

  screens(f) {
    const s = load();
    s.screensProved = f._[0] === "proved";
    save(s);
    console.log(`screen steps ${s.screensProved ? "may be fed" : "wait for small fixes first"}`);
  },

  start(f) {
    const s = load();
    const item = s.items[f._[0]];
    if (!item) throw new Error(`no item ${f._[0]}`);
    const branch = `factory/${item.id}`;
    let worktree = f.worktree;
    if (!worktree && !f["dry-run"]) {
      // Under the Factory bot's home when it is set, so the bot owns every item's workspace.
      const parent = process.env.FACTORY_PARENT_WORKTREE
        ? ["--parent-worktree", process.env.FACTORY_PARENT_WORKTREE]
        : ["--no-parent"];
      const out = JSON.parse(
        sh("orca", [
          "worktree",
          "create",
          "--repo",
          `path:${repoRoot()}`,
          "--name",
          `factory-${item.id}`,
          "--branch",
          branch,
          "--base-branch",
          "origin/main",
          "--setup",
          "run",
          ...parent,
          "--json",
        ]),
      );
      worktree = findPath(out);
      if (!worktree)
        throw new Error(
          `orca worktree create returned no path: ${JSON.stringify(out).slice(0, 300)}`,
        );
    }
    s.items[item.id] = apply(item, {
      type: "start",
      branch,
      worktree: worktree ?? `<worktree for ${item.id}>`,
    });
    if (!f["dry-run"]) {
      guardWorkspace(s.items[item.id].worktree, { role: "contract", id: item.id });
      save(s);
    }
    const l = launch(s.items[item.id], { dryRun: f["dry-run"] });
    console.log(`${print(s.items[item.id])}\nlaunched ${l.role} on ${l.model}`);
  },

  launch(f) {
    const item = load().items[f._[0]];
    if (!item) throw new Error(`no item ${f._[0]}`);
    const l = launch(item, { dryRun: f["dry-run"] });
    console.log(f["dry-run"] ? JSON.stringify(l, null, 2) : `launched ${l.role} on ${l.model}`);
  },

  event(f) {
    const s = load();
    const [id, type] = f._;
    const item = s.items[id];
    if (!item) throw new Error(`no item ${id}`);
    // A session in an item's workspace may send only its own role's events: a builder cannot
    // declare its own work verified. The owner and the bot, outside item workspaces, may send any.
    const caller = itemAt(s, process.cwd());
    if (caller) {
      const r = role(caller);
      if (caller.id !== id || !ROLE_EVENTS[r]?.includes(type))
        throw new TransitionError(
          `the ${r} of ${caller.id} may send only: ${(ROLE_EVENTS[r] ?? []).join(", ") || "nothing"}`,
        );
    }
    // A commit defaults to the caller's HEAD, so no session needs `$(git rev-parse HEAD)`, which
    // would keep the call in the sandbox.
    if (["built", "verify-pass", "fixed"].includes(type) && !f.sha && caller)
      f.sha = sh("git", ["rev-parse", "HEAD"], { cwd: process.cwd() }).trim();
    if (type === "contract-ok" && item.screens) {
      const problem = walkthroughProblem(readManifest(id));
      if (problem) throw new TransitionError(`not yet: ${problem}`);
    }
    if (type === "verify-pass") {
      const ran = item.scenarioRun;
      if (!ran || ran.sha !== f.sha || !ran.passed)
        throw new TransitionError(
          `no passing scenario run for ${f.sha}: factory scenarios ${id} first`,
        );
    }
    // A flag given with no words is no words (a bare `--detail` reads as true).
    const words = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
    const summary = words(f.summary);
    if (caller && NEEDS_SUMMARY.includes(type) && !summary)
      throw new TransitionError(
        `${type} needs --summary "<one plain sentence for the owner: what is wrong, no paths or ids>"`,
      );
    const round = type === "mockup-ready" ? mockupRoundOf(item) : null;
    let next = apply(item, {
      type,
      sha: f.sha,
      pr: f.pr ? Number(f.pr) : undefined,
      detail: words(f.detail),
      repeat: f.repeat === true,
    });
    next = noteLast(next, { summary: summary?.slice(0, 500) });
    // A build or a CI fix is refused while the committed API contract is stale (contract.mjs,
    // issue #710). Checked after `apply`, so an event the item's station refuses costs no run.
    // Only the owner, outside item workspaces, may skip it (`--no-contract`).
    if (["built", "fixed"].includes(type) && !(f["no-contract"] && !caller)) {
      if (!item.worktree || !existsSync(item.worktree))
        throw new TransitionError(`${id} has no workspace to check the API contract in`);
      console.log("checking the committed API contract (takes under a minute)");
      const problem = contractProblem({
        home: home(),
        git: (...a) => sh("git", a, { cwd: item.worktree }),
        run: (command, args) => {
          // sandbox-exec exists only on macOS, where the factory runs; elsewhere (CI runs the
          // factory's tests on Linux) the guard runs plainly, since there is no home to hide.
          const plain = () => args.slice(2);
          if (command === "sandbox-exec" && process.platform !== "darwin")
            [command, ...args] = plain();
          // Node's own folder goes after the caller's PATH, never ahead of it: it may hold a
          // pnpm too (Homebrew, corepack), which would shadow the one the caller chose.
          const go = (c, a) => {
            const r = spawnSync(c, a, {
              cwd: item.worktree,
              encoding: "utf8",
              maxBuffer: 64 * 1024 * 1024,
              env: { ...process.env, PATH: `${process.env.PATH}:${dirname(process.execPath)}` },
            });
            return { status: r.status ?? 1, output: `${r.stdout ?? ""}${r.stderr ?? ""}` };
          };
          // A sandbox can't be applied inside another: when the factory itself already runs in
          // one (a session's sandbox, as when its tests run in a session), sandbox-exec exits 71
          // with sandbox_apply. That sandbox already hides the factory's home, so the guard runs
          // plainly there. Whether a sandbox can be applied is decided by a probe the workspace
          // can't touch (the same profile, /usr/bin/true, outside the workspace), never by the
          // guard's own run: its status and output are the workspace's code (a .pnpmfile.cjs can
          // print sandbox_apply and exit 71), and a plain run again would show it the home.
          if (command === "sandbox-exec") {
            const probe = spawnSync(
              "/usr/bin/sandbox-exec",
              [...args.slice(0, 2), "/usr/bin/true"],
              {
                cwd: "/",
                encoding: "utf8",
              },
            );
            if (probe.status === 71 && /sandbox_apply/.test(`${probe.stdout}${probe.stderr}`))
              [command, ...args] = plain();
            else command = "/usr/bin/sandbox-exec";
          }
          return go(command, args);
        },
      });
      if (problem) throw new TransitionError(`not yet: ${problem}`);
    }
    // A session blocked by the factory itself (its tools, sandbox or manifest), not by the item:
    // a factory-fix issue, which goes first in the queue, and the owner told it is the factory's.
    if (type === "blocked" && f.factory === true) {
      const issue = factoryIssue(next, summary);
      next = noteLast(next, { factory: true, issue });
      next = {
        ...next,
        waiting: {
          ...next.waiting,
          reason: `factory problem: ${summary ?? "see the session"}${issue ? ` (#${issue})` : ""}`,
        },
      };
    }
    if (type === "verify-pass") next = adoptScenarios(next);
    // The owner's gates open in kim; the push after this command shows them.
    if (next.waiting?.reason === "watch the walkthrough")
      next = { ...next, gate: openWalkthroughGate(s, next) };
    if (type === "mockup-ready") next = { ...next, gate: openMockupGate(s, next, round) };
    s.items[id] = next;
    save(s);
    console.log(print(next));
    // Moving to a station with a session launches it, unless the item is held for the owner.
    if (
      !next.waiting &&
      next.station !== item.station &&
      !["idle", null].includes(role(next)) &&
      !f["no-launch"]
    ) {
      const l = launch(next);
      console.log(`launched ${l.role} on ${l.model}`);
    }
    if (next.station === "ci" && item.station !== "ci" && !f["no-launch"]) watchCi(next);
  },

  scenarios(f) {
    const s = load();
    const item = s.items[f._[0]];
    if (!item) throw new Error(`no item ${f._[0]}`);
    if (f.sha === "main") {
      sh("git", ["fetch", "-q", "origin", "main"], { cwd: ROOT });
      f.sha = sh("git", ["rev-parse", "origin/main"], { cwd: ROOT }).trim();
    }
    const sha =
      f.sha ??
      (item.pr
        ? JSON.parse(sh("gh", ["pr", "view", String(item.pr), "--json", "headRefOid"])).headRefOid
        : null);
    if (!sha) throw new Error("no --sha and the item has no PR");
    console.log(
      `running ${item.id}'s scenarios at ${sha} from a clean checkout (installs first; takes a while)`,
    );
    const result = runScenarios({ id: item.id, sha, repoRoot: ROOT, walkthrough: !!f.walkthrough });
    const fresh = load();
    fresh.items[item.id] = { ...fresh.items[item.id], scenarioRun: result };
    save(fresh);
    // The log may quote the scenarios; print only its tail, as CI would show a failing test.
    const tail = readFileSync(result.log, "utf8").split("\n").slice(-40).join("\n");
    console.log(result.passed ? `PASS at ${sha}` : `FAIL at ${sha}\n${tail}`);
    if (result.videos) console.log(`walkthrough videos saved for the owner`);
    if (!result.passed) process.exitCode = 1;
  },

  reconcile() {
    const s = load();
    const before = Object.fromEntries(open(s).map((i) => [i.id, i]));
    for (const item of open(s).filter((i) => i.pr)) {
      const pr = JSON.parse(
        sh("gh", [
          "pr",
          "view",
          String(item.pr),
          "--json",
          "state,headRefOid,statusCheckRollup,mergeCommit,mergeable",
        ]),
      );
      let next = item;
      if (pr.state === "MERGED" && item.station !== "done")
        next = {
          ...apply({ ...item, station: "merge" }, { type: "merged", sha: pr.mergeCommit?.oid }),
        };
      else if (pr.state === "OPEN") {
        next = apply(next, { type: "head-moved", sha: pr.headRefOid });
        if (
          ["ci", "merge"].includes(next.station) &&
          !next.waiting &&
          pr.mergeable === "CONFLICTING"
        )
          next = apply(next, {
            type: "conflict",
            detail: "the PR conflicts with main, so CI can't run: merge origin/main and resolve it",
          });
        else if (next.station === "ci" && !next.waiting) {
          const checks = pr.statusCheckRollup ?? [];
          const done =
            checks.length > 0 && checks.every((c) => (c.status ?? "COMPLETED") === "COMPLETED");
          const failed = checks.some((c) =>
            ["FAILURE", "TIMED_OUT", "CANCELLED", "ERROR"].includes(c.conclusion ?? c.state),
          );
          const since = Date.now() - new Date(next.history.at(-1)?.at ?? Date.now());
          if (checks.length === 0 && since > 30 * 60_000)
            next = apply(next, {
              type: "ci-silent",
              detail: `no check started in ${Math.round(since / 60_000)} min`,
            });
          else if (done && failed) next = apply(next, { type: "ci-failed", sha: pr.headRefOid });
          else if (done) next = apply(next, { type: "ci-passed", sha: pr.headRefOid });
        }
      }
      if (next !== item) {
        s.items[item.id] = next;
        console.log(print(next));
      }
    }
    save(s);
    // An item that moved to a station with a session (a CI fix, a build after the owner's
    // comments) gets its session, as `event` does.
    launchMoved(s, before);
  },

  // The heartbeat (README, "Using it"): waits on kim for events (the owner's decisions, ranking
  // and line, GitHub's CI results and merges), applies them, then reconciles, merges and feeds;
  // when nothing happens for 30 minutes it does the same anyway. Each step runs in its own
  // process, so a failure never ends the loop. --poll reconciles every --every seconds instead,
  // for when kim can't be reached.
  watch(f) {
    const step = (...args) => {
      const r = spawnSync(process.execPath, [process.argv[1], ...args], {
        stdio: "inherit",
        cwd: ROOT,
      });
      if (r.status) console.error(`(factory ${args[0]} failed at ${new Date().toISOString()})`);
    };
    const tick = () => {
      step("reconcile");
      // With --merge, an item whose verdict and green CI are for its latest commit merges.
      if (f.merge)
        for (const i of open(load()).filter((i) => i.station === "merge" && !i.waiting))
          step("merge", i.id);
      // With --feed, a free line takes its next item.
      if (f.feed) step("feed");
    };
    const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    if (f.poll || !load().kim?.id) {
      const every = Number(f.every ?? 120) * 1000;
      if (!f.poll) console.log("no factory in kim yet (factory kim --init): polling instead");
      console.log(`reconciling every ${every / 1000}s; Ctrl-C to stop`);
      for (;;) {
        tick();
        sleep(every);
      }
    }
    console.log("waiting on kim's events (30 minutes at most between reconciles); Ctrl-C to stop");
    const batchFile = join(shared(), "kim", "events.json");
    for (;;) {
      const { kim } = load();
      const r = spawnSync(
        "kim",
        [
          "factory",
          "wait",
          kim.id,
          "--timeout",
          String(WAIT_MS),
          ...(kim.cursor != null ? ["--ack", String(kim.cursor)] : []),
        ],
        { cwd: ROOT, encoding: "utf8", timeout: WAIT_MS + 5 * 60_000, maxBuffer: 64 << 20 },
      );
      let batch = null;
      try {
        if (r.status === 0) batch = JSON.parse(r.stdout);
      } catch {}
      if (!batch) {
        console.error(
          `(kim factory wait failed at ${new Date().toISOString()}: ${(r.stderr || r.error?.message || "").trim().split("\n")[0]}; again in 60s)`,
        );
        sleep(60_000);
        continue;
      }
      const events = batch.events ?? [];
      if (events.length) {
        console.log(
          `${new Date().toISOString()} ${events.length} event(s): ${[...new Set(events.map((e) => e.type))].join(", ")}`,
        );
        mkdirSync(dirname(batchFile), { recursive: true });
        writeFileSync(batchFile, JSON.stringify(batch));
        step("kim", "events", "--file", batchFile);
        // Not applied (the cursor didn't move): they come again on the next wait, in a minute.
        if (load().kim?.cursor !== batch.cursor) sleep(60_000);
      } else {
        // The backstop: nothing came in 30 minutes. The cursor stays as it was.
        const s = load();
        if (batch.cursor != null && s.kim.cursor == null) {
          s.kim.cursor = batch.cursor;
          save(s);
        }
      }
      tick();
    }
  },

  merge(f) {
    const s = load();
    const item = s.items[f._[0]];
    if (!item) throw new Error(`no item ${f._[0]}`);
    if (s.line !== "running") throw new Error("the line is stopped");
    if (item.station !== "merge") throw new Error(`${item.id} is at ${item.station}, not merge`);
    const pr = JSON.parse(
      sh("gh", ["pr", "view", String(item.pr), "--json", "headRefOid,statusCheckRollup"]),
    );
    if (item.verdict?.sha !== pr.headRefOid)
      throw new Error(
        `the verdict is for ${item.verdict?.sha}, the PR is at ${pr.headRefOid}: verify again`,
      );
    const bad = (pr.statusCheckRollup ?? []).filter(
      (c) => !["SUCCESS", "SKIPPED", "NEUTRAL"].includes(c.conclusion ?? c.state),
    );
    if (bad.length)
      throw new Error(
        `CI is not green on ${pr.headRefOid}: ${bad.map((c) => c.name ?? c.context).join(", ")}`,
      );
    if (f["dry-run"]) return console.log(`would merge #${item.pr} at ${pr.headRefOid}`);
    // --match-head-commit makes GitHub refuse if anything was pushed since the check above.
    sh("gh", [
      "pr",
      "merge",
      String(item.pr),
      "--squash",
      "--auto",
      "--match-head-commit",
      pr.headRefOid,
    ]);
    console.log(`#${item.pr} queued to merge at ${pr.headRefOid}`);
  },

  rework(f) {
    const s = load();
    const item = s.items[f._[0]];
    if (!item) throw new Error(`no item ${f._[0]}`);
    if (!f.by || !f.cause) throw new Error("rework needs --by <PR or issue> and --cause <class>");
    s.rework = [
      ...(s.rework ?? []),
      {
        item: item.id,
        pr: item.pr,
        by: Number(String(f.by).replace("#", "")),
        cause: f.cause,
        at: new Date().toISOString(),
      },
    ];
    save(s);
    const seen = (s.actions ?? []).some((a) => a.cause === f.cause);
    console.log(
      `rework on ${item.id} (${f.cause})${seen ? ": a REPEAT, a retro already acted on this cause" : ""}`,
    );
  },

  action(f) {
    const s = load();
    if (!f._[0] || !f.fix) throw new Error("action needs a cause and --fix <what changed>");
    s.actions = [...(s.actions ?? []), { cause: f._[0], fix: f.fix, at: new Date().toISOString() }];
    save(s);
    console.log(`fix recorded for ${f._[0]}`);
  },

  // The quick retro's verdict on one item: the cause class, and the factory-fix issue it opened.
  retro(f) {
    const s = load();
    const item = s.items[f._[0]];
    if (!item) throw new Error(`no item ${f._[0]}`);
    if (!f.cause) throw new Error("retro needs --cause <class> (or --cause none)");
    s.items[item.id] = {
      ...item,
      retro: {
        ...item.retro,
        doneAt: new Date().toISOString(),
        cause: f.cause,
        issue: f.issue ? Number(String(f.issue).replace("#", "")) : undefined,
        detail: f.detail,
      },
    };
    save(s);
    console.log(`retro recorded for ${item.id}: ${f.cause}${f.issue ? ` (#${f.issue})` : ""}`);
  },

  measures(f) {
    const m = gatherMeasures(load());
    if (f.json) return console.log(JSON.stringify(m, null, 2));
    console.log(`Last ${m.window} merged items
  escape rate        ${m.escapeRate}  (merged items needing any fix within 30 days)${m.escaped.length ? ` ${m.escaped.join(", ")}` : ""}
  repeat-cause rate  ${m.repeatCauseRate}  (rework whose cause a retro had already fixed)
  first-pass yield   ${m.firstPassYield}  (no bounce, no CI fix, no change asked, no drift stop)
  bounces ${m.bounces} · CI fixes ${m.ciFixes} · drift stops ${m.contractStops}
main: ${m.mainGreen} of the last finished CI runs green`);
  },

  rank(f) {
    const s = load();
    s.ranking = f._.map(Number);
    save(s);
    console.log(`ranking: ${s.ranking.join(", ") || "(none)"}`);
  },

  line(f) {
    const s = load();
    s.line = f._[0] === "run" ? "running" : `stopped${f.detail ? `: ${f.detail}` : ""}`;
    s.lineSince = new Date().toISOString();
    save(s);
    console.log(`line ${s.line}`);
  },

  // The factory in Keep it moving. `--init` makes it (one a repo: asking again returns it) and
  // registers its GitHub webhook; `push` sends the state now (every change does this itself);
  // `events --file` applies a batch from `kim factory wait`, as the heartbeat does.
  kim(f) {
    const s = load();
    if (f.init) {
      const repo = sh("gh", [
        "repo",
        "view",
        "--json",
        "nameWithOwner",
        "-q",
        ".nameWithOwner",
      ]).trim();
      const created = JSON.parse(sh("kim", ["factory", "create"], { cwd: ROOT }));
      // The hook's address and secret go to GitHub; neither is printed or kept here.
      sh("kim", ["factory", "webhook", created.id, "--register", "--repo", repo], { cwd: ROOT });
      s.kim = { id: created.id, url: created.url, repo, cursor: s.kim?.cursor ?? null };
      delete s.floor;
      save(s);
      return console.log(`The factory is at ${s.kim.url} (the state goes there after this)`);
    }
    if (!s.kim?.id) throw new Error("no factory in kim yet: factory kim --init");
    if (f._[0] === "push") {
      pushKim(s);
      return console.log(`pushed to ${s.kim.url}`);
    }
    if (f._[0] === "events") {
      if (!f.file) throw new Error("kim events needs --file <batch.json>");
      return applyEvents(s, JSON.parse(readFileSync(f.file, "utf8")));
    }
    console.log(s.kim.url);
  },

  status(f) {
    const s = load();
    if (f.json) return console.log(JSON.stringify({ ...s, home: paths.state() }, null, 2));
    // One item: its line, then its history, each event with its summary and detail.
    if (f._[0]) {
      const item = s.items[f._[0]];
      if (!item) throw new Error(`no item ${f._[0]}`);
      console.log(print(item));
      for (const h of item.history ?? []) {
        console.log(`\n${h.at}  ${h.event}${h.station ? ` (${h.station})` : ""}`);
        if (h.summary) console.log(`  ${h.summary}`);
        if (h.detail) console.log(h.detail.replace(/^/gm, "    "));
      }
      return;
    }
    console.log(
      `line ${s.line} · ${s.parallel} at a time · browsers ${s.browsers ?? 2} at a time · ranking ${s.ranking.join(", ") || "none"}`,
    );
    const items = order(open(s), s.ranking);
    if (!items.length) console.log("No open items.");
    for (const i of items) console.log(print(i));
  },

  // Copies the guard into the factory's home, where the hook runs it from. A builder could edit
  // the guard in its own checkout; it cannot edit this copy (the guard closes the home to it).
  // Installs the factory outside every checkout: its scripts in the factory's home, and a
  // `factory` command on the PATH. Sessions run that command, so an item's workspace needs nothing
  // from the branch it was cut from, and a builder can't edit the guard or the rules it runs under.
  install() {
    const bin = join(shared(), "bin");
    mkdirSync(bin, { recursive: true });
    for (const f of readdirSync(import.meta.dirname).filter(
      (f) => f.endsWith(".mjs") && !f.endsWith(".test.mjs"),
    ))
      copyFileSync(join(import.meta.dirname, f), join(bin, f));
    copyFileSync(
      join(import.meta.dirname, "../stage-status.mjs"),
      join(shared(), "stage-status.mjs"),
    );
    const shim = join(homedir(), ".local/bin/factory");
    mkdirSync(dirname(shim), { recursive: true });
    writeFileSync(
      shim,
      `#!/bin/sh\nFACTORY_REPO=${JSON.stringify(ROOT)} exec node ${JSON.stringify(join(bin, "factory.mjs"))} "$@"\n`,
      { mode: 0o755 },
    );
    // The stand-in claude (session.mjs): in effect once its folder is ahead of the real claude on
    // the PATH Orca reads (README, "Sessions in kim").
    const standInDir = join(shared(), "shim");
    mkdirSync(standInDir, { recursive: true });
    writeFileSync(
      join(standInDir, "claude"),
      standIn({ relay: join(bin, "relay.mjs"), state: paths.state() }),
      { mode: 0o755 },
    );
    console.log(`installed: ${bin}, the factory command (${shim}), reading the rules from ${ROOT}`);
    console.log(
      `the stand-in claude is in ${standInDir}: put it first on the PATH (export PATH="${standInDir}:$PATH" last in ~/.zshrc), then restart Orca`,
    );
  },

  automations(f) {
    const bot = process.env.FACTORY_BOT;
    if (!bot) throw new Error("set FACTORY_BOT to the bot's name");
    const repo = sh("gh", [
      "repo",
      "view",
      "--json",
      "nameWithOwner",
      "-q",
      ".nameWithOwner",
    ]).trim();
    for (const [name, on, prompt] of STANDING(repo)) {
      const args = [
        "automations",
        "create",
        "--bot",
        bot,
        "--name",
        name,
        "--on",
        on,
        "--prompt",
        `${prompt} Read docs/factory/roles/coordinator.md first.`,
      ];
      if (f["dry-run"]) console.log(`orca ${args.map((a) => JSON.stringify(a)).join(" ")}`);
      else {
        sh("orca", args);
        console.log(`created: ${name}`);
      }
    }
  },

  // Writes the sandbox, permission rules and guard hook into a workspace (start does this itself).
  "guard-workspace"(f) {
    guardWorkspace(resolve(f._[0] ?? process.cwd()));
    console.log(`guarded ${resolve(f._[0] ?? process.cwd())}`);
  },

  where(f) {
    const item = itemAt(load(), f._[0] ?? process.cwd());
    console.log(
      JSON.stringify(item ? { id: item.id, station: item.station, role: role(item) } : null),
    );
  },
};

const [cmd, ...rest] = process.argv.slice(2);
if (!commands[cmd]) {
  const lines = readFileSync(new URL(import.meta.url), "utf8")
    .split("\n")
    .slice(1);
  console.log(
    lines
      .slice(
        0,
        lines.findIndex((l) => !l.startsWith("//")),
      )
      .map((l) => l.slice(3))
      .join("\n"),
  );
  process.exit(cmd ? 1 : 0);
}
// From inside an item's workspace (where `factory` runs outside the sandbox), each role may use only
// the subcommands it needs. Running the scenarios is for the roles that judge, never the builder.
const ROLE_COMMANDS = {
  contract: ["event", "scenarios", "status", "where"],
  designer: ["event", "status", "where"],
  builder: ["event", "browser", "status", "where"],
  verifier: ["event", "scenarios", "status", "where"],
  design: ["event", "browser", "scenarios", "status", "where"],
  "ci-fixer": ["event", "browser", "status", "where"],
  idle: ["status", "where"],
};
try {
  const here = load();
  const caller = itemAt(here, process.cwd());
  const inRetro =
    here.retroWorktree && resolve(process.cwd()).startsWith(resolve(here.retroWorktree));
  if (inRetro && !["retro", "rework", "status", "measures", "where"].includes(cmd))
    throw new TransitionError(
      "the retro may run only: factory retro, rework, status, measures, where",
    );
  if (caller && !(ROLE_COMMANDS[role(caller)] ?? []).includes(cmd))
    throw new TransitionError(
      `the ${role(caller)} of ${caller.id} may run only: factory ${(ROLE_COMMANDS[role(caller)] ?? []).join(", ")}`,
    );
  const before = JSON.stringify(load());
  commands[cmd](flags(rest));
  const after = load();
  const finished = Object.values(after.items).filter(
    (i) => ["done", "dropped"].includes(i.station) && i.worktree && !i.worktree.startsWith("<"),
  );
  if (finished.length && !caller && !inRetro) {
    for (const i of finished) {
      after.items[i.id] = cleanUp(i);
      // Its gates' files went with it (cleanUp), so its gates leave the floor too.
      if (!after.items[i.id].worktree)
        for (const [id, g] of Object.entries(after.gates ?? {}))
          if (g.item === i.id) delete after.gates[id];
    }
    save(after);
  }
  // An item that finished with trouble gets its quick retro, once.
  const needRetro = Object.values(after.items).filter(
    (i) => ["done", "dropped"].includes(i.station) && !i.retro && troubles(i).length,
  );
  if (needRetro.length && !caller && !inRetro && !process.env.FACTORY_NO_RETRO) {
    for (const i of needRetro) {
      try {
        after.items[i.id] = launchRetro(after, i);
      } catch (err) {
        console.error(`(couldn't launch ${i.id}'s retro: ${err.message.split("\n")[0]})`);
      }
    }
    save(after);
  }
  // Every change goes to kim's floor (best effort).
  if (JSON.stringify(after) !== before) pushKim(after);
} catch (err) {
  console.error(
    err instanceof TransitionError ? `refused: ${err.message}` : `factory ${cmd}: ${err.message}`,
  );
  process.exit(1);
}
