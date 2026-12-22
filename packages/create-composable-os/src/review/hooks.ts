// `cos review`'s Claude Code hooks (stage 105 decision 17, step 4), installed in the checkout's
// `.claude/settings.json` beside whatever else is there, as kim installs its own; only the entries
// that run `review hook` are ever changed or removed.
//
//   PostToolUse  after each tool call, what a person changed since the agent last looked (new
//                comments, answers, reopened and done ones), as the hook's added context.
//   Stop         when the agent ends its turn: first the comments it has not moved to fixed,
//                handed back once; then, in the background (asyncRewake), it waits for the next
//                change and wakes the agent with it.
//
// Both start with a shell test for `.cos/review/review.json`: with no review open in this checkout
// they exit at once, without starting Node. Whatever goes wrong in a hook, the agent's work goes
// on: the PostToolUse hook prints `{}` and the Stop hook lets it stop; the error is kept for
// `cos review status`.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { changesSince, notFixed, WAIT_SECONDS } from "./changes.ts";
import type { AgentHost } from "./connection.ts";
import { changesText, listLine } from "./format.ts";
import { pictureFiles } from "./pictures.ts";
import { type ReviewState, STATE_DIR } from "./state.ts";

export const HOOK_EVENTS = { PostToolUse: "post-tool-use", Stop: "stop" } as const;
type HookEvent = keyof typeof HOOK_EVENTS;

/** Seconds Claude Code gives the PostToolUse hook; it gives up on the host well before. */
const POST_TOOL_TIMEOUT_S = 10;
/** How long the PostToolUse hook waits for the host before it says nothing. */
export const POST_TOOL_BUDGET_MS = 4_000;
/** The Stop hook's timeout: it waits in the background, up to a day. */
const STOP_TIMEOUT_S = 24 * 60 * 60;
/** It wakes the agent this long before its timeout, to say it is still waiting. */
const STOP_MARGIN_MS = 15 * 60_000;

const OURS = / review hook (post-tool-use|stop)$/;

/** How a hook runs this CLI, from the checkout's root: as it runs now, if it lives in the checkout. */
export function cliCommand(root: string, script: string | undefined): string {
  if (script && isAbsolute(script)) {
    const rel = relative(root, resolve(script));
    if (rel && !rel.startsWith("..") && !isAbsolute(rel)) {
      return `node "$CLAUDE_PROJECT_DIR/${rel.split(sep).join("/")}"`;
    }
  }
  if (existsSync(join(root, "node_modules", ".bin", "cos"))) {
    return `"$CLAUDE_PROJECT_DIR/node_modules/.bin/cos"`;
  }
  return "cos";
}

/** The command a hook runs: the open-review test in the shell, then the CLI. */
export function hookCommand(event: HookEvent, cli: string): string {
  const open = `"$CLAUDE_PROJECT_DIR/${STATE_DIR.split(sep).join("/")}/review.json"`;
  return `[ -f ${open} ] || exit 0; exec ${cli} review hook ${HOOK_EVENTS[event]}`;
}

interface Handler {
  type: string;
  command?: string;
  [key: string]: unknown;
}
interface Group {
  matcher?: string;
  hooks?: Handler[];
  [key: string]: unknown;
}
type Settings = { hooks?: Record<string, Group[]> } & Record<string, unknown>;

/** The matcher group `cos review hooks install` adds for an event. */
export function hookEntry(event: HookEvent, cli: string): Group {
  const command = hookCommand(event, cli);
  if (event === "PostToolUse") {
    return { hooks: [{ type: "command", command, timeout: POST_TOOL_TIMEOUT_S }] };
  }
  return {
    hooks: [
      {
        type: "command",
        command,
        asyncRewake: true,
        timeout: STOP_TIMEOUT_S,
        rewakeMessage: "From the review:",
        rewakeSummary: "cos review: a reviewer's change",
      },
    ],
  };
}

const ours = (handler: Handler) =>
  typeof handler.command === "string" && OURS.test(handler.command.trim());

export const settingsFile = (root: string) => join(root, ".claude", "settings.json");

function readSettings(file: string): { settings: Settings; indent: string } {
  if (!existsSync(file)) return { settings: {}, indent: "  " };
  const text = readFileSync(file, "utf8");
  if (!text.trim()) return { settings: {}, indent: "  " };
  let settings: unknown;
  try {
    settings = JSON.parse(text);
  } catch {
    throw new Error(`${file} is not valid JSON; fix it, then try again`);
  }
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new Error(`${file} is not a JSON object; fix it, then try again`);
  }
  const hooks = (settings as Settings).hooks;
  if (hooks !== undefined && (typeof hooks !== "object" || Array.isArray(hooks))) {
    throw new Error(`${file} has a "hooks" that is not an object`);
  }
  return { settings: settings as Settings, indent: /^[ \t]+(?=")/m.exec(text)?.[0] ?? "  " };
}

function writeSettings(file: string, settings: Settings, indent: string) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(settings, null, indent)}\n`);
  renameSync(temporary, file);
}

/** `settings` without our handlers, dropping groups and events left empty. */
function withoutOurs(settings: Settings): Settings {
  if (!settings.hooks) return settings;
  const hooks: Record<string, Group[]> = {};
  for (const [event, groups] of Object.entries(settings.hooks)) {
    if (!Array.isArray(groups)) {
      hooks[event] = groups;
      continue;
    }
    const kept = groups.flatMap((group) => {
      if (!Array.isArray(group?.hooks) || !group.hooks.some(ours)) return [group];
      const rest = group.hooks.filter((handler) => !ours(handler));
      return rest.length ? [{ ...group, hooks: rest }] : [];
    });
    if (kept.length) hooks[event] = kept;
  }
  if (Object.keys(hooks).length) return { ...settings, hooks };
  const { hooks: _gone, ...rest } = settings;
  return rest;
}

/** The events whose hooks run `review hook`. */
export function installedEvents(root: string): HookEvent[] {
  const { settings } = readSettings(settingsFile(root));
  return (Object.keys(HOOK_EVENTS) as HookEvent[]).filter((event) =>
    settings.hooks?.[event]?.some((group) => Array.isArray(group?.hooks) && group.hooks.some(ours)),
  );
}

/** Adds (or brings up to date) both hooks; returns the file. */
export function installHooks(root: string, cli: string): string {
  const file = settingsFile(root);
  const { settings, indent } = readSettings(file);
  const clean = withoutOurs(settings);
  const hooks = { ...(clean.hooks ?? {}) };
  for (const event of Object.keys(HOOK_EVENTS) as HookEvent[]) {
    hooks[event] = [...(hooks[event] ?? []), hookEntry(event, cli)];
  }
  writeSettings(file, { ...clean, hooks }, indent);
  return file;
}

/** Removes both hooks, and nothing else; returns the file, or null when there was none. */
export function uninstallHooks(root: string): string | null {
  const file = settingsFile(root);
  if (!existsSync(file)) return null;
  const { settings, indent } = readSettings(file);
  writeSettings(file, withoutOurs(settings), indent);
  return file;
}

// --- Running them ----------------------------------------------------------------------------------

export interface HookDeps {
  state: ReviewState;
  /** Connects to the open review's host as the agent. */
  connect(host: string): Promise<AgentHost>;
  now?: () => number;
}

interface HookPayload {
  session_id?: string;
  agent_id?: string;
}

function payloadOf(stdin: string): HookPayload {
  try {
    const parsed = JSON.parse(stdin.trim() || "{}") as unknown;
    return parsed && typeof parsed === "object" ? (parsed as HookPayload) : {};
  } catch {
    return {};
  }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * PostToolUse: what is new since the agent last looked, as added context; `{}` when nothing is,
 * when no review is open, in a subagent (what it printed would go to the subagent), or when the
 * host does not answer within the budget. A tool call in a session also ends a Stop hook still
 * waiting for it: the agent is working again, and this hook hands the changes over.
 */
export async function postToolUse(stdin: string, deps: HookDeps): Promise<object> {
  const { state } = deps;
  const review = state.open();
  if (!review) return {};
  const payload = payloadOf(stdin);
  if (payload.agent_id) return {};
  if (payload.session_id) state.disarmWaiter(payload.session_id);
  let host: AgentHost | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const look = (async () => {
      host = await deps.connect(review.host);
      const changes = await changesSince(host, state.cursor(), 0);
      return { ...changes, pictures: await pictureFiles(host, state, changes.changes) };
    })();
    const got = await Promise.race([
      look,
      new Promise<null>((done) => {
        timer = setTimeout(() => done(null), POST_TOOL_BUDGET_MS);
      }),
    ]);
    // Out of time: nothing is saved, so the next hook hands the same changes over.
    if (!got) return {};
    state.saveLastError(null);
    if (!got.changes.length) {
      if (got.cursor && got.cursor !== state.cursor()) state.saveCursor(got.cursor);
      return {};
    }
    state.saveCursor(got.cursor);
    return {
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: changesText(got.changes, review.host, got.replies, got.pictures),
      },
    };
  } catch (error) {
    state.saveLastError(`PostToolUse: ${message(error)}`);
    return {};
  } finally {
    clearTimeout(timer);
    await (host as AgentHost | null)?.close();
  }
}

/** What the Stop hook does: let the agent stop (0) or wake it with `text` (2). */
export interface StopResult {
  code: 0 | 2;
  text?: string;
}

/**
 * Stop: while a review is open, the comments the agent has not moved to fixed (and that wait for
 * nothing from the reviewer) are handed back once; after that it waits, for up to a day less a
 * margin, for the next change a person makes, and wakes the agent with it. A newer Stop hook in the
 * same session, a tool call there, or `cos review stop` ends the wait quietly.
 */
export async function stop(stdin: string, deps: HookDeps): Promise<StopResult> {
  const { state } = deps;
  const now = deps.now ?? Date.now;
  const review = state.open();
  if (!review) return { code: 0 };
  const payload = payloadOf(stdin);
  if (payload.agent_id) return { code: 0 };
  const session = payload.session_id ?? "session";
  const token = state.armWaiter(session);
  let host: AgentHost | null = null;
  try {
    host = await deps.connect(review.host);
    const left = await notFixed(host);
    const signature = left
      .map((c) => `${c.id}:${c.state}`)
      .sort()
      .join(",");
    if (left.length && signature !== state.handedBack()) {
      state.saveHandedBack(signature);
      return {
        code: 2,
        text: [
          `Review (${review.host}): ${left.length === 1 ? "1 comment is" : `${left.length} comments are`} not fixed yet.`,
          ...left.map(listLine),
          'Fix each and move it to fixed with what changed (`cos review move <id> fixed --reply "…"`), or ask the reviewer (`cos review ask <id> "…"`). `cos review stop` ends the review.',
        ].join("\n"),
      };
    }
    const deadline = now() + STOP_TIMEOUT_S * 1000 - STOP_MARGIN_MS;
    while (now() < deadline) {
      if (!state.open() || !state.waiterArmed(session, token)) return { code: 0 };
      const seconds = Math.min(WAIT_SECONDS, Math.ceil((deadline - now()) / 1000));
      const got = await changesSince(host, state.cursor(), seconds);
      // Given up meanwhile: nothing is saved, so whoever looks next hands the changes over.
      if (!state.open() || !state.waiterArmed(session, token)) return { code: 0 };
      if (got.cursor && got.cursor !== state.cursor()) state.saveCursor(got.cursor);
      if (got.changes.length) {
        state.saveLastError(null);
        const pictures = await pictureFiles(host, state, got.changes);
        return { code: 2, text: changesText(got.changes, review.host, got.replies, pictures) };
      }
    }
    return {
      code: 2,
      text: `Review (${review.host}): nothing new for a day. End your turn again to keep waiting, or run \`cos review stop\`.`,
    };
  } catch (error) {
    state.saveLastError(`Stop: ${message(error)}`);
    return { code: 0 };
  } finally {
    await host?.close();
    if (state.waiterArmed(session, token)) state.disarmWaiter(session);
  }
}
