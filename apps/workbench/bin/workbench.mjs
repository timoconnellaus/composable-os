#!/usr/bin/env node
// The workbench's command: the dev server, the review the owner comments in, and the records.
// Run from the repository as `pnpm workbench <command>`. `pnpm workbench help` lists them.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as store from "../server/store.mjs";

const HELP = `workbench: every shared part drawn in every scenario, width and look (stage 88)

The dev server
  serve                       run it here, in the foreground
  start                       run it in the background (if it isn't already); prints its url
  stop                        stop the background server

Reviewing (comments the owner pins in the workbench reach you as kim's do)
  review start                start the server and a review; prints {"reviewId", "url"}.
                              While it's open, the hooks hand you new comments and keep you
                              waiting for more when you end your turn.
  review stop                 close it (the comments stay in review/)
  review status
  wait [--timeout S]          what the owner did since you last looked (default: 600s)
  comments [<part>] [--all]   the open comments (all of them with --all)
  show <comment>              one comment's thread (ids look like ui/button#3)
  seen <comment>…             you picked these up
  fixed <comment>… [--reply <text>]   the change is in; the owner closes or reopens it
  reply <comment> <text>      a message on a comment
  say <text>                  a message about the whole review (shown in the workbench)

Checking
  verify [<part>…] [--all-looks]   draw every scenario headless; report crashes and console errors

Records
  status [--json] [<part>]    each part: approved, stale (changed since) or unapproved
  approve <part>… --words "<what the owner said>"
  approve --all --words "<what the owner said>"
                              Only when the owner has said so, in any words ("yep", "approve them
                              all"). Quote the owner's words. Records the part's fingerprint now.
  fingerprint <part> [--files]
`;

const args = process.argv.slice(2);
const [command, ...rest] = args;

function flag(name) {
  const at = rest.indexOf(name);
  if (at < 0) return undefined;
  const value = rest[at + 1];
  rest.splice(at, 2);
  return value ?? "";
}
function bool(name) {
  const at = rest.indexOf(name);
  if (at < 0) return false;
  rest.splice(at, 1);
  return true;
}
const print = (value) =>
  process.stdout.write(`${typeof value === "string" ? value : JSON.stringify(value, null, 2)}\n`);
const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

// ---------------------------------------------------------------- the server

const port = Number(process.env.WORKBENCH_PORT ?? store.portFor());
const url = `http://localhost:${port}/`;

async function responds() {
  try {
    const res = await fetch(`${url}api/status`, { signal: AbortSignal.timeout(20000) });
    return res.ok;
  } catch {
    return false;
  }
}

function vite(detached) {
  const bin = join(store.WORKBENCH, "node_modules/.bin/vite");
  const options = { cwd: store.WORKBENCH, env: { ...process.env } };
  const viteArgs = ["--port", String(port), "--strictPort", "--host", "127.0.0.1"];
  if (!detached) return spawn(bin, viteArgs, { ...options, stdio: "inherit" });
  mkdirSync(store.STATE, { recursive: true });
  const log = openSync(join(store.STATE, "server.log"), "a");
  const child = spawn(bin, viteArgs, { ...options, detached: true, stdio: ["ignore", log, log] });
  child.unref();
  return child;
}

async function ensureServer() {
  if (await responds()) return;
  const child = vite(true);
  store.writeJson(store.serverFile, { pid: child.pid, port, startedAt: new Date().toISOString() });
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (await responds()) return;
  }
  fail(`The workbench did not start; see ${join(store.STATE, "server.log")}`);
}

function stopServer() {
  const server = store.readJson(store.serverFile, null);
  if (server?.pid) {
    try {
      process.kill(-server.pid);
    } catch {
      try {
        process.kill(server.pid);
      } catch {}
    }
  }
  rmSync(store.serverFile, { force: true });
}

// ---------------------------------------------------------------- comments, as the agent reads them

function compact(thread) {
  const where = [thread.scenario, thread.width && `${thread.width}px`, thread.look]
    .filter(Boolean)
    .join(" · ");
  return {
    id: thread.id,
    state: thread.state,
    ...(thread.why ? { why: thread.why } : {}),
    where: where || "the part as a whole",
    ...(thread.target
      ? {
          element: {
            tag: thread.target.tag,
            text: thread.target.text,
            selector: thread.target.selector,
          },
        }
      : {}),
    source: store.partInfo(thread.part).source,
    scenarioFile: `apps/workbench/scenarios/${thread.part}.tsx`,
    frame: thread.scenario
      ? `${url}frame.html?part=${encodeURIComponent(thread.part)}&scenario=${encodeURIComponent(thread.scenario)}&look=${thread.look ?? "app-light"}`
      : undefined,
    messages: thread.messages.map((m) => `${m.by}: ${m.text}`),
  };
}

function formatBatch(batch) {
  return {
    comments: batch.comments.map(compact),
    ...(batch.closed.length ? { closed: batch.closed } : {}),
    ...(batch.messages.length ? { messages: batch.messages } : {}),
  };
}

const INTRO =
  'Workbench: the owner\'s comments. Act on each: mark it `pnpm workbench seen <id>` when you pick it up and `pnpm workbench fixed <id> --reply "<what you changed>"` when the change is in (the workbench redraws by itself); only the owner closes or reopens one. Never approve a part unless the owner says so.';

/** Takes what arrived since the review's cursor, moving the cursor on. */
function take() {
  const review = store.readReview();
  if (!review) return null;
  const batch = store.batchSince(review.cursor ?? 0);
  if (store.batchEmpty(batch)) return null;
  store.writeReview({ ...store.readReview(), cursor: batch.cursor });
  return batch;
}

// ---------------------------------------------------------------- hooks

async function stdinJson() {
  if (process.stdin.isTTY) return {};
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    return {};
  }
}

const waiterFile = join(store.STATE, "stop.waiter");

async function hook(event) {
  const payload = await stdinJson();
  const sessionId = payload.session_id ?? "";
  const empty = () => process.stdout.write("{}\n");
  let review = store.readReview();
  if (event === "post-tool-use") {
    const raw = payload.tool_input?.command;
    const commandText = Array.isArray(raw) ? raw.join(" ") : typeof raw === "string" ? raw : "";
    // A session that starts (or works on) the review is the one it wakes.
    if (review && /workbench(?:\.mjs)?\s+review\s+start\b/.test(commandText) && sessionId) {
      review = { ...review, sessionId };
      store.writeReview(review);
    }
  }
  if (!review || !sessionId) return empty();
  if (review.sessionId && review.sessionId !== sessionId) return empty();
  if (!review.sessionId) {
    review = { ...review, sessionId };
    store.writeReview(review);
  }
  // A subagent shares its parent's session: comments wait for the parent's own next hook.
  if (payload.agent_id) return empty();
  if (event === "user-prompt-submit") rmSync(waiterFile, { force: true });
  if (event === "session-end") {
    store.writeReview({ ...review, sessionId: null });
    return empty();
  }
  if (event === "stop") return stopHook();
  const batch = take();
  if (!batch) return empty();
  process.stdout.write(
    `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: event === "post-tool-use" ? "PostToolUse" : "UserPromptSubmit",
        additionalContext: `${INTRO}\n${JSON.stringify(formatBatch(batch))}`.slice(0, 9500),
      },
    })}\n`,
  );
}

/** Ending a turn while a review is open: wait (in the background) for the owner, then wake. */
async function stopHook() {
  mkdirSync(store.STATE, { recursive: true });
  const token = randomBytes(8).toString("hex");
  writeFileSync(waiterFile, token);
  const until = Date.now() + 60 * 60 * 1000;
  while (Date.now() < until) {
    let mine = false;
    try {
      mine = readFileSync(waiterFile, "utf8") === token;
    } catch {}
    if (!mine || !store.readReview()) return process.exit(0);
    const batch = take();
    if (batch) {
      process.stderr.write(`${INTRO}\n${JSON.stringify(formatBatch(batch))}\n`, () =>
        process.exit(2),
      );
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  process.exit(0);
}

// ---------------------------------------------------------------- records

function gitHead() {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: store.REPO_ROOT })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function approve(ids, words) {
  if (!words?.trim())
    fail(
      'Say what the owner said: --words "<what the owner said>". Approve only when the owner has told you to.',
    );
  const at = new Date().toISOString();
  const done = [];
  for (const id of ids) {
    if (!store.validPart(id) || !existsSync(store.scenarioFile(id))) fail(`No part ${id}`);
    const info = store.partInfo(id);
    const record = store.readRecord(id) ?? {};
    store.writeJson(store.recordFile(id), {
      part: id,
      name: info.name,
      source: info.source,
      approval: { fingerprint: store.fingerprint(id), by: "owner", at, commit: gitHead(), words },
      ...(record.history || record.approval
        ? {
            history: [
              ...(record.history ?? []),
              ...(record.approval ? [record.approval] : []),
            ].slice(-10),
          }
        : {}),
    });
    done.push(id);
  }
  return done;
}

// ---------------------------------------------------------------- commands

async function main() {
  switch (command) {
    case undefined:
    case "help":
    case "--help":
      return print(HELP);
    case "serve":
      store.writeJson(store.serverFile, {
        pid: process.pid,
        port,
        startedAt: new Date().toISOString(),
      });
      vite(false).on("exit", (code) => process.exit(code ?? 0));
      return;
    case "start":
      await ensureServer();
      return print({ url });
    case "stop":
      stopServer();
      return print({ stopped: true });
    case "review": {
      const action = rest.shift();
      if (action === "start") {
        await ensureServer();
        const existing = store.readReview();
        const review = existing ?? {
          reviewId: `wb-${Date.now().toString(36)}`,
          startedAt: new Date().toISOString(),
          cursor: store.readEvents().at(-1)?.seq ?? 0,
          sessionId: null,
        };
        store.writeReview({ ...review, url });
        const open = store.allStatus().reduce((n, p) => n + p.open, 0);
        return print({ reviewId: review.reviewId, url, openComments: open });
      }
      if (action === "stop") {
        rmSync(store.reviewStateFile, { force: true });
        rmSync(waiterFile, { force: true });
        return print({ stopped: true });
      }
      if (action === "status") return print(store.readReview() ?? { review: null });
      return fail("review start | stop | status");
    }
    case "wait": {
      if (!store.readReview()) fail("No review is open: `pnpm workbench review start`.");
      const timeout = Number(flag("--timeout") ?? 600) * 1000;
      const until = Date.now() + timeout;
      while (Date.now() < until) {
        const batch = take();
        if (batch) return print(formatBatch(batch));
        await new Promise((r) => setTimeout(r, 1000));
      }
      return print({ comments: [], note: "Nothing new yet." });
    }
    case "comments": {
      const all = bool("--all");
      const parts = rest[0] ? [rest[0]] : store.partIds();
      const threads = parts
        .flatMap((id) => store.readThreads(id))
        .filter((t) => all || t.state !== "closed");
      return print(threads.map(compact));
    }
    case "show":
      return print(compact(store.findThread(rest[0] ?? "")));
    case "seen":
      for (const id of rest) store.setState(id, "agent", "seen");
      return print({ seen: rest });
    case "fixed": {
      const reply = flag("--reply");
      for (const id of rest) {
        if (reply) store.addMessage(id, "agent", reply);
        store.setState(id, "agent", "fixed");
      }
      return print({ fixed: rest });
    }
    case "reply": {
      const [id, ...words] = rest;
      store.addMessage(id, "agent", words.join(" "));
      return print({ replied: id });
    }
    case "say": {
      const review = store.readReview() ?? {};
      const said = [
        ...(review.said ?? []),
        { at: new Date().toISOString(), text: rest.join(" ") },
      ].slice(-20);
      store.writeReview({ ...review, said });
      return print({ said: true });
    }
    case "status": {
      const json = bool("--json");
      const parts = rest[0] ? [store.partStatus(rest[0])] : store.allStatus();
      if (json) return print(parts);
      const lines = parts.map(
        (p) =>
          `${p.state.padEnd(10)} ${p.id.padEnd(32)} ${p.fingerprint}${p.open ? `  ${p.open} open comment${p.open === 1 ? "" : "s"}` : ""}`,
      );
      const count = (s) => parts.filter((p) => p.state === s).length;
      lines.push(
        `\n${count("approved")} approved, ${count("stale")} stale, ${count("unapproved")} unapproved`,
      );
      return print(lines.join("\n"));
    }
    case "approve": {
      const words = flag("--words");
      const all = bool("--all");
      const ids = all
        ? store
            .allStatus()
            .filter((p) => p.state !== "approved")
            .map((p) => p.id)
        : rest;
      if (!ids.length) fail("Name the parts, or --all.");
      return print({ approved: approve(ids, words) });
    }
    case "fingerprint": {
      const files = bool("--files");
      const id = rest[0];
      return print(
        files
          ? { fingerprint: store.fingerprint(id), files: store.partFiles(id) }
          : store.fingerprint(id),
      );
    }
    case "hook":
      return hook(rest[0]);
    case "verify": {
      await ensureServer();
      const { runVerify } = await import("./verify.mjs");
      const failed = await runVerify(url, rest);
      process.exitCode = failed ? 1 : 0;
      return;
    }
    default:
      fail(`Unknown command ${command}.\n\n${HELP}`);
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
