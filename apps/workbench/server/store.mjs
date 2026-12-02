// The workbench's files, shared by the dev server's API (api.ts) and the command (bin/workbench.mjs).
//
// Committed:
//   scenarios/<layer>/<file>.tsx  what each part is drawn in
//   records/<layer>/<file>.json   the part's approval: the fingerprint the owner approved, when, and
//                                 the words the owner gave it in
//   review/<layer>/<file>.json    the comments on the part: threads pinned to what was drawn
// Not committed (.workbench/, gitignored):
//   events.jsonl                  what the owner did, in order: the agent's `wait` and hooks read it
//   review.json                   the review that is open: its cursor and the session it wakes
//   server.json                   the dev server this worktree runs: its port and process
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const WORKBENCH = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_ROOT = resolve(WORKBENCH, "../..");
export const STATE = join(WORKBENCH, ".workbench");
const APP_SRC = join(REPO_ROOT, "apps/app/src");

// ---------------------------------------------------------------- files

export function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temporary, file);
}

// ---------------------------------------------------------------- parts

/** Every part with scenarios: `ui/button`, `native/row`, `app/data-table`. */
export function partIds() {
  const root = join(WORKBENCH, "scenarios");
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((layer) => statSync(join(root, layer)).isDirectory())
    .flatMap((layer) =>
      readdirSync(join(root, layer))
        .filter((file) => file.endsWith(".tsx"))
        .map((file) => `${layer}/${file.replace(/\.tsx$/, "")}`),
    )
    .sort();
}

export function validPart(id) {
  return typeof id === "string" && /^(ui|native|app)\/[a-z0-9-]+$/.test(id);
}

export const scenarioFile = (id) => join(WORKBENCH, "scenarios", `${id}.tsx`);

/** What a scenario file says about its part, read from its text: name, source and scenarios. */
export function partInfo(id) {
  const text = readFileSync(scenarioFile(id), "utf8");
  const name = /\bname:\s*"([^"]+)"/.exec(text)?.[1] ?? id;
  const source = /\bsource:\s*"([^"]+)"/.exec(text)?.[1] ?? null;
  const category = /\bcategory:\s*"([^"]+)"/.exec(text)?.[1] ?? "Other";
  return { id, layer: id.split("/")[0], name, source, category };
}

// ---------------------------------------------------------------- fingerprints

const EXTENSIONS = [".tsx", ".ts", ".mjs", ".js", ".css", "/index.tsx", "/index.ts"];
// Swapped by the workbench's build (vite.config.ts): what is drawn comes from the swap.
const SWAPS = new Map([
  [join(APP_SRC, "server/call-operation.ts"), join(WORKBENCH, "src/fake/call-operation.ts")],
  [join(REPO_ROOT, "blocks/brand.ts"), join(WORKBENCH, "src/fake/brand.ts")],
]);

function withExtension(path) {
  if (existsSync(path) && statSync(path).isFile()) return path;
  for (const extension of EXTENSIONS) if (existsSync(path + extension)) return path + extension;
  return null;
}

/** The file an import names, if it is one of ours; packages from npm are not followed. */
function resolveImport(source, importer) {
  let target = null;
  if (source.startsWith(".")) target = withExtension(resolve(dirname(importer), source));
  else if (source.startsWith("#/")) target = withExtension(join(APP_SRC, source.slice(2)));
  else if (source === "@composable-os/ui/globals.css")
    target = join(REPO_ROOT, "packages/ui/src/styles/globals.css");
  else if (source.startsWith("@composable-os/ui/"))
    target = withExtension(
      join(REPO_ROOT, "packages/ui/src", source.slice("@composable-os/ui/".length)),
    );
  if (!target) return null;
  return SWAPS.get(target) ?? target;
}

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/g;

/** Every file of ours a part is drawn from: its scenario file and what it imports, transitively. */
export function partFiles(id) {
  const looks = [
    join(REPO_ROOT, "packages/ui/src/styles/globals.css"),
    join(REPO_ROOT, "templates/client/apps/web/src/styles.css"),
  ];
  const seen = new Set();
  const queue = [scenarioFile(id), ...(id.startsWith("native/") ? [] : looks)];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    if (!/\.(tsx?|mjs|js)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(IMPORT)) {
      if (match[1]) continue; // `import type`: nothing drawn
      const target = resolveImport(match[2], file);
      if (target && !target.includes("node_modules")) queue.push(target);
    }
  }
  return [...seen].map((file) => relative(REPO_ROOT, file)).sort();
}

/** sha256 over the files' paths and text (line endings ignored), sliced to 16: as apps/screens. */
export function fingerprint(id) {
  const hash = createHash("sha256");
  for (const file of partFiles(id)) {
    hash.update(`${file}\n`);
    hash.update(readFileSync(join(REPO_ROOT, file), "utf8").replace(/\r\n/g, "\n"));
    hash.update("\n");
  }
  return hash.digest("hex").slice(0, 16);
}

// ---------------------------------------------------------------- records

export const recordFile = (id) => join(WORKBENCH, "records", `${id}.json`);

export function readRecord(id) {
  return readJson(recordFile(id), null);
}

/** Whether the part is approved as it is now, approved at another fingerprint, or never. */
export function partStatus(id) {
  const info = partInfo(id);
  const print = fingerprint(id);
  const record = readRecord(id);
  const approval = record?.approval ?? null;
  const state = !approval ? "unapproved" : approval.fingerprint === print ? "approved" : "stale";
  const threads = readThreads(id);
  return {
    ...info,
    fingerprint: print,
    state,
    approval,
    open: threads.filter((t) => t.state !== "closed").length,
    comments: threads.length,
  };
}

export function allStatus() {
  return partIds().map(partStatus);
}

// ---------------------------------------------------------------- threads

export const reviewFile = (id) => join(WORKBENCH, "review", `${id}.json`);

export function readThreads(id) {
  return readJson(reviewFile(id), { threads: [] }).threads;
}

function writeThreads(id, threads) {
  writeJson(reviewFile(id), { part: id, threads });
}

/** A thread's id: its part and its number, `ui/button#3`. */
export function splitThreadId(threadId) {
  const at = threadId.lastIndexOf("#");
  if (at < 0) throw new Error(`Not a comment id: ${threadId} (they look like ui/button#3)`);
  return { part: threadId.slice(0, at), n: Number(threadId.slice(at + 1)) };
}

export function findThread(threadId) {
  const { part } = splitThreadId(threadId);
  const thread = readThreads(part).find((t) => t.id === threadId);
  if (!thread) throw new Error(`No comment ${threadId}`);
  return thread;
}

export function updateThread(threadId, change) {
  const { part } = splitThreadId(threadId);
  const threads = readThreads(part);
  const thread = threads.find((t) => t.id === threadId);
  if (!thread) throw new Error(`No comment ${threadId}`);
  change(thread);
  thread.updatedAt = new Date().toISOString();
  writeThreads(part, threads);
  return thread;
}

/** The owner pins a comment to a drawing (or to the part as a whole). */
export function addThread(part, { scenario, width, look, target, text }) {
  const threads = readThreads(part);
  const n = threads.reduce((max, t) => Math.max(max, splitThreadId(t.id).n), 0) + 1;
  const at = new Date().toISOString();
  const thread = {
    id: `${part}#${n}`,
    part,
    scenario: scenario ?? null,
    width: width ?? null,
    look: look ?? null,
    target: target ?? null,
    state: "open",
    createdAt: at,
    updatedAt: at,
    messages: [{ by: "owner", at, text }],
  };
  threads.push(thread);
  writeThreads(part, threads);
  appendEvent({ kind: "comment", thread: thread.id, part });
  return thread;
}

export function addMessage(threadId, by, text) {
  const thread = updateThread(threadId, (t) => {
    t.messages.push({ by, at: new Date().toISOString(), text });
    if (by === "owner" && t.state !== "open") t.state = "open";
  });
  if (by === "owner") appendEvent({ kind: "message", thread: threadId, part: thread.part });
  return thread;
}

/** States: open (new or reopened) → seen (the agent has it) → fixed (the agent says done) →
 *  closed (the owner agrees). Only the owner closes or reopens. */
export function setState(threadId, by, state) {
  const thread = updateThread(threadId, (t) => {
    t.state = state;
  });
  if (by === "owner")
    appendEvent({
      kind: state === "closed" ? "closed" : "reopened",
      thread: threadId,
      part: thread.part,
    });
  return thread;
}

// ---------------------------------------------------------------- events and the review

const eventsFile = join(STATE, "events.jsonl");
export const reviewStateFile = join(STATE, "review.json");
export const serverFile = join(STATE, "server.json");

export function readEvents() {
  if (!existsSync(eventsFile)) return [];
  return readFileSync(eventsFile, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

export function appendEvent(event) {
  mkdirSync(STATE, { recursive: true });
  const seq = readEvents().length + 1;
  appendFileSync(
    eventsFile,
    `${JSON.stringify({ seq, at: new Date().toISOString(), ...event })}\n`,
  );
}

/** Owner asks: the shell's "Ask for approval" and "Message the agent" (a review-wide message). */
export function addReviewMessage(text) {
  appendEvent({ kind: "review-message", text });
}

/**
 * The conversation about the review as a whole: the owner's messages (with whether the agent has
 * taken them yet) and the agent's `say`s, oldest first.
 */
export function conversation() {
  const review = readReview();
  const cursor = review?.cursor ?? 0;
  const owner = readEvents()
    .filter((e) => e.kind === "review-message")
    .map((e) => ({
      by: "owner",
      at: e.at,
      text: e.text,
      delivered: Boolean(review) && e.seq <= cursor,
    }));
  const agent = (review?.said ?? []).map((s) => ({
    by: "agent",
    at: s.at,
    text: s.text,
    delivered: true,
  }));
  return [...owner, ...agent].sort((a, b) => a.at.localeCompare(b.at)).slice(-30);
}

export function readReview() {
  return readJson(reviewStateFile, null);
}

export function writeReview(review) {
  writeJson(reviewStateFile, review);
}

/**
 * What the owner did since the cursor, as the agent reads it: new and reopened comments and new
 * messages (each the whole thread), comments the owner closed, and messages about the whole review.
 */
export function batchSince(cursor) {
  const events = readEvents().filter((e) => e.seq > cursor);
  const touched = new Map();
  const closed = [];
  const messages = [];
  for (const event of events) {
    if (event.kind === "review-message") messages.push(event.text);
    else if (event.kind === "closed") closed.push(event.thread);
    else touched.set(event.thread, event.kind);
  }
  const comments = [];
  for (const [threadId, kind] of touched) {
    try {
      const thread = findThread(threadId);
      if (thread.state === "closed") continue;
      comments.push({ ...thread, why: kind });
    } catch {
      // A comment whose file was removed.
    }
  }
  const last = events.at(-1)?.seq ?? cursor;
  return { cursor: last, comments, closed: closed.filter((id) => !touched.has(id)), messages };
}

export const batchEmpty = (batch) =>
  !batch.comments.length && !batch.closed.length && !batch.messages.length;

// ---------------------------------------------------------------- the dev server

/** The worktree's own port, from its path, so worktrees side by side never fight over one. */
export function portFor(path = REPO_ROOT) {
  const n = createHash("sha256").update(path).digest().readUInt16BE(0);
  return 4400 + (n % 500);
}
