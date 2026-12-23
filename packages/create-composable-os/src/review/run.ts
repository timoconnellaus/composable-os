// `cos review` (stage 105 step 4): the review comments a person leaves on the running app, from a
// terminal, for the agent building it. It calls the Feedback pack's tools over the host's /mcp as
// an agent (connection.ts), against the local dev server or a staging client.
import { parseArgs } from "node:util";
import type { Io } from "../io.ts";
import { changesSince, GET, LIST, MOVE, REPLY } from "./changes.ts";
import { type AgentHost, agentHost, HostRefused } from "./connection.ts";
import {
  AGENT_MOVES,
  COMMENT_STATES,
  type Comment,
  type CommentWithThread,
  changesText,
  listLine,
  type Reply,
  showText,
} from "./format.ts";
import {
  cliCommand,
  installedEvents,
  installHooks,
  postToolUse,
  settingsFile,
  stop as stopHook,
  uninstallHooks,
} from "./hooks.ts";
import { revoke, SignInNeeded } from "./oauth.ts";
import { pictureFiles } from "./pictures.ts";
import { signIn } from "./sign-in.ts";
import { checkoutRoot, ReviewState } from "./state.ts";

/** The local dev server (`pnpm dev`), where a review goes when no host is named. */
export const DEV_HOST = "http://localhost:5173";

export const REVIEW_USAGE = `Usage:
  cos review start [--host <url>]        open a review in this checkout (signs in first if needed)
  cos review stop                        close it; the hooks then do nothing
  cos review status                      the open review, the sign-in, the hooks, the last hook error
  cos review sign-in [--host <url>]      connect this checkout to the host as an agent (browser)
  cos review sign-out [--host <url>]     forget that connection and end it on the host
  cos review wait [--timeout <seconds>] [--json]
                                         what a person changed since you last looked; waits until
                                         something does (or the timeout)
  cos review list [--state <state>] [--screen <name>] [--waiting] [--json]
                                         comments not done, newest change first
  cos review show <id> [--json]          a comment, its thread, console errors and failed requests;
                                         its picture saved in .cos/review/pictures/ (a test
                                         environment only)
  cos review move <id> seen|working|fixed|open [--reply "<what changed>"] [--from <state>]
                                         fixed needs --reply; done is the reviewer's alone
  cos review reply <id> "<words>" [--move-to <state>]
  cos review ask <id> "<question>"       a reply that asks; the comment waits for the reviewer
  cos review hooks install|uninstall     the Claude Code hooks in this checkout's .claude/settings.json
The host is --host, else the open review's, else ${DEV_HOST}.`;

export interface ReviewDeps {
  io: Io;
  env: Record<string, string | undefined>;
  cwd?: string;
  fetch?: typeof fetch;
  /** The script this CLI runs as (process.argv[1]): how the hooks will run it. */
  script?: string;
  /** Reads a hook's payload (stdin). */
  stdin?: () => Promise<string>;
  /** Writes a hook's stdout or stderr whole, before the process ends. */
  write?: (stream: "stdout" | "stderr", text: string) => Promise<void>;
  /** Signs in (tests: a fake). */
  signIn?: typeof signIn;
  connect?: (host: string, state: ReviewState) => Promise<AgentHost>;
}

const OPTIONS = {
  host: { type: "string" },
  json: { type: "boolean" },
  timeout: { type: "string" },
  state: { type: "string" },
  screen: { type: "string" },
  waiting: { type: "boolean" },
  reply: { type: "string" },
  from: { type: "string" },
  "move-to": { type: "string" },
  help: { type: "boolean", short: "h" },
} as const;

/** A usage mistake: said with the usage, exit code 2. */
class UsageError extends Error {}

function hostOf(flag: string | undefined, state: ReviewState): string {
  const host = (flag ?? state.open()?.host ?? DEV_HOST).replace(/\/+$/, "");
  if (!/^https?:\/\/[^/]+$/.test(host)) {
    throw new UsageError("--host is the host's address, e.g. http://localhost:5173");
  }
  return host;
}

const stateOf = (value: string | undefined, allowed: readonly string[], flag: string) => {
  if (value !== undefined && !allowed.includes(value)) {
    throw new UsageError(`${flag} is one of ${allowed.join(", ")}`);
  }
  return value;
};

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

const writeWhole = (stream: "stdout" | "stderr", text: string) =>
  new Promise<void>((done) => {
    process[stream].write(text, () => done());
  });

export async function runReview(argv: string[], deps: ReviewDeps): Promise<number> {
  const { io } = deps;
  const root = checkoutRoot(deps.cwd ?? process.cwd(), deps.env);
  const state = new ReviewState(root);
  const connect =
    deps.connect ??
    ((host: string, s: ReviewState) => agentHost(host, s, deps.fetch ? { fetch: deps.fetch } : {}));

  // The hooks: kept apart, since they must never fail the agent's work.
  if (argv[0] === "hook") {
    const stdin = await (deps.stdin ?? readStdin)();
    const write = deps.write ?? writeWhole;
    const hookDeps = { state, connect: (host: string) => connect(host, state) };
    if (argv[1] === "post-tool-use") {
      await write("stdout", `${JSON.stringify(await postToolUse(stdin, hookDeps))}\n`);
      return 0;
    }
    if (argv[1] === "stop") {
      const result = await stopHook(stdin, hookDeps);
      if (result.code === 2 && result.text) await write("stderr", `${result.text}\n`);
      return result.code;
    }
    io.err("Usage: cos review hook post-tool-use|stop (Claude Code runs these)");
    return 2;
  }

  let parsed: { values: Record<string, string | boolean | undefined>; positionals: string[] };
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (error) {
    io.err(`${(error as Error).message}\n${REVIEW_USAGE}`);
    return 2;
  }
  const flags = parsed.values;
  const [command, ...rest] = parsed.positionals;
  if (flags.help || !command) {
    (command || flags.help ? io.out : io.err)(REVIEW_USAGE);
    return flags.help ? 0 : 2;
  }
  const str = (name: keyof typeof OPTIONS) =>
    typeof flags[name] === "string" ? (flags[name] as string) : undefined;
  const json = Boolean(flags.json);
  const print = (value: unknown) => io.out(JSON.stringify(value, null, 2));

  let host: AgentHost | null = null;
  const on = async (address: string) => {
    host = await connect(address, state);
    return host;
  };
  try {
    switch (command) {
      case "start": {
        const address = hostOf(str("host"), state);
        if (!state.auth(address)) {
          await (deps.signIn ?? signIn)(address, state, io, deps.fetch);
        }
        // A first call proves the connection and the Feedback pack before the review opens. A host
        // that refuses it (a live host refuses the review's tools, ADR 1332) keeps no sign-in
        // here: its tokens are revoked and forgotten, as `cos review sign-out` does.
        try {
          await (await on(address)).call(LIST, { waiting: true });
        } catch (error) {
          if (error instanceof HostRefused) {
            const auth = state.auth(address);
            if (auth) await revoke(auth, deps.fetch ?? fetch);
            state.saveAuth(address, null);
            io.err(`Signed out of ${address}.`);
          }
          throw error;
        }
        state.start({ host: address, startedAt: new Date().toISOString() });
        io.out(`Review open on ${address}.`);
        if (installedEvents(root).length < 2) {
          io.out("The Claude Code hooks are not installed here: `cos review hooks install`.");
        }
        return 0;
      }
      case "stop": {
        const was = state.open();
        state.stop();
        io.out(was ? `Review on ${was.host} closed.` : "No review was open.");
        return 0;
      }
      case "status": {
        const review = state.open();
        const events = installedEvents(root);
        const status = {
          review: review ?? null,
          signedIn: state.signedInHosts(),
          hooks: events,
          settings: settingsFile(root),
          lastError: state.lastError(),
        };
        if (json) {
          print(status);
          return 0;
        }
        io.out(
          review ? `Review open on ${review.host} since ${review.startedAt}.` : "No review open.",
        );
        io.out(
          status.signedIn.length
            ? `Signed in to ${status.signedIn.join(", ")}.`
            : "Not signed in to a host.",
        );
        io.out(events.length ? `Hooks installed: ${events.join(", ")}.` : "Hooks not installed.");
        if (status.lastError) io.out(`Last hook error: ${status.lastError}`);
        return 0;
      }
      case "sign-in": {
        const address = hostOf(str("host"), state);
        await (deps.signIn ?? signIn)(address, state, io, deps.fetch);
        io.out(`Signed in to ${address} as an agent.`);
        return 0;
      }
      case "sign-out": {
        const address = hostOf(str("host"), state);
        const auth = state.auth(address);
        if (!auth) {
          io.out(`Not signed in to ${address}.`);
          return 0;
        }
        await revoke(auth, deps.fetch ?? fetch);
        state.saveAuth(address, null);
        io.out(`Signed out of ${address}.`);
        return 0;
      }
      case "hooks": {
        if (rest[0] === "install") {
          const file = installHooks(root, cliCommand(root, deps.script));
          io.out(`Hooks installed in ${file}. They do nothing until \`cos review start\`.`);
          return 0;
        }
        if (rest[0] === "uninstall") {
          const file = uninstallHooks(root);
          io.out(file ? `Hooks removed from ${file}.` : "No hooks were installed.");
          return 0;
        }
        throw new UsageError("cos review hooks install|uninstall");
      }
      case "wait": {
        const review = state.open();
        const address = hostOf(str("host"), state);
        const timeout = str("timeout");
        if (timeout !== undefined && !/^\d{1,6}$/.test(timeout)) {
          throw new UsageError("--timeout is seconds, a whole number");
        }
        const deadline = timeout === undefined ? null : Date.now() + Number(timeout) * 1000;
        const agent = await on(address);
        for (;;) {
          const left = deadline === null ? 60 : Math.ceil((deadline - Date.now()) / 1000);
          const got = await changesSince(agent, state.cursor(), Math.max(0, left));
          if (got.cursor && got.cursor !== state.cursor()) state.saveCursor(got.cursor);
          if (got.changes.length) {
            const pictures = await pictureFiles(agent, state, got.changes);
            if (json) {
              print({
                changes: got.changes,
                replies: Object.fromEntries(got.replies),
                pictures: Object.fromEntries(pictures),
              });
            } else io.out(changesText(got.changes, address, got.replies, pictures));
            return 0;
          }
          if (deadline !== null && Date.now() >= deadline) {
            if (json) print({ changes: [], replies: {} });
            else io.out(`Nothing new on ${address}${review ? "" : " (no review open here)"}.`);
            return 0;
          }
        }
      }
      case "list": {
        const address = hostOf(str("host"), state);
        const listed = await (await on(address)).call<{
          comments: Comment[];
          waiting: number;
          truncated: boolean;
        }>(LIST, {
          ...(str("state") ? { state: stateOf(str("state"), COMMENT_STATES, "--state") } : {}),
          ...(str("screen") ? { screen: str("screen") } : {}),
          ...(flags.waiting ? { waiting: true } : {}),
        });
        if (json) {
          print(listed);
          return 0;
        }
        if (!listed.comments.length) {
          io.out("No comments.");
          return 0;
        }
        for (const c of listed.comments) io.out(listLine(c));
        if (listed.truncated)
          io.out(`(the first ${listed.comments.length}; narrow with --state or --screen)`);
        return 0;
      }
      case "show": {
        const id = rest[0];
        if (!id) throw new UsageError("cos review show <id>");
        const address = hostOf(str("host"), state);
        const agent = await on(address);
        const comment = await agent.call<CommentWithThread>(GET, { commentId: id });
        const pictures = await pictureFiles(agent, state, [comment]);
        const picturePath = comment.picture ? (pictures.get(comment.picture) ?? null) : null;
        if (json) print({ ...comment, picturePath });
        else io.out(showText(comment, address, pictures));
        return 0;
      }
      case "move": {
        const [id, to] = rest;
        if (!id || !to) throw new UsageError("cos review move <id> seen|working|fixed|open");
        if (to === "done") {
          io.err("Only the reviewer marks a comment done. Move it to fixed, saying what changed.");
          return 1;
        }
        stateOf(to, AGENT_MOVES, "The state");
        const words = str("reply");
        if (to === "fixed" && !words) {
          throw new UsageError('Moving to fixed says what changed: --reply "<what changed>"');
        }
        const from = stateOf(str("from"), COMMENT_STATES, "--from");
        const address = hostOf(str("host"), state);
        const moved = await (await on(address)).call<{ comment: Comment; reply: Reply | null }>(
          MOVE,
          { commentId: id, to, ...(from ? { from } : {}), ...(words ? { words } : {}) },
          `cos review: the agent moved review comment ${id} to ${to}`,
        );
        if (json) print(moved);
        else io.out(listLine(moved.comment));
        return 0;
      }
      case "reply":
      case "ask": {
        const [id, ...wordsGiven] = rest;
        const words = wordsGiven.join(" ").trim();
        if (!id || !words) throw new UsageError(`cos review ${command} <id> "<words>"`);
        const moveTo = stateOf(str("move-to"), AGENT_MOVES, "--move-to");
        const address = hostOf(str("host"), state);
        const replied = await (await on(address)).call<{ comment: Comment; reply: Reply }>(
          REPLY,
          {
            commentId: id,
            words,
            ...(command === "ask" ? { asks: true } : {}),
            ...(moveTo ? { moveTo } : {}),
          },
          command === "ask"
            ? `cos review: the agent asked the reviewer about comment ${id}`
            : `cos review: the agent replied on review comment ${id}`,
        );
        if (json) print(replied);
        else io.out(listLine(replied.comment));
        return 0;
      }
      default:
        throw new UsageError(`Unknown command: cos review ${command}`);
    }
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`${error.message}\n${REVIEW_USAGE}`);
      return 2;
    }
    if (error instanceof SignInNeeded) {
      io.err(
        `${error.message}. Run \`cos review sign-in\`${str("host") ? ` --host ${str("host")}` : ""}.`,
      );
      return 1;
    }
    if (error instanceof HostRefused) {
      io.err(`The host refused: ${error.message}${error.code ? ` (${error.code})` : ""}`);
      return 1;
    }
    io.err(`Error: ${(error as Error).message}`);
    return 1;
  } finally {
    await (host as AgentHost | null)?.close();
  }
}
