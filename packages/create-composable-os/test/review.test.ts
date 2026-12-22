// `cos review` (stage 105 step 4), the command's own half: the cursor kept per checkout, the hooks'
// gating and what they hand the agent, their entries in .claude/settings.json, and what the
// commands print. A fake host stands in for the Feedback tools; the connection to a real /mcp is
// in apps/app/test/cos-review.test.ts and the tools themselves in apps/runner/test/feedback.test.ts.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AgentHost } from "../src/review/connection.ts";
import { HostRefused } from "../src/review/connection.ts";
import type { Comment, CommentWithThread } from "../src/review/format.ts";
import {
  cliCommand,
  hookCommand,
  installedEvents,
  installHooks,
  postToolUse,
  stop,
  uninstallHooks,
} from "../src/review/hooks.ts";
import { runReview } from "../src/review/run.ts";
import { checkoutRoot, ReviewState } from "../src/review/state.ts";

const HOST = "http://localhost:5173";

function checkout() {
  const root = mkdtempSync(join(tmpdir(), "cos-review-"));
  mkdirSync(join(root, ".git"));
  return root;
}

function comment(id: string, extra: Partial<Comment> = {}): Comment {
  return {
    id,
    title: "The coach list shows members",
    words: "The coach list shows members.\nOnly coaches belong here.",
    state: "open",
    screen: "screen:classes/weekly-classes",
    element: "field:bookings.series.staffMember",
    chain: [
      "screen:classes/weekly-classes",
      "dialog:bookings.series.new",
      "field:bookings.series.staffMember",
    ],
    pin: { x: 0.5, y: 0.25 },
    address: `${HOST}/classes/weekly-classes`,
    width: 1280,
    theme: "light",
    platform: "web",
    role: "admin",
    madeBy: "usr_1",
    madeByName: "Tim",
    picture: "fil_abc",
    whatChanged: null,
    waiting: false,
    lastReplyAt: null,
    changedAt: "2026-12-16T00:00:00.000Z",
    lastChange: "added",
    changedByAgent: false,
    ...extra,
  };
}

/**
 * A host with Feedback's tools, in memory: `waits` is what commentWait answers, one per call, by
 * the cursor it was given.
 */
function fakeHost(options: {
  waits?: { changes: Comment[]; cursor: string; more?: boolean }[];
  list?: Comment[];
  thread?: CommentWithThread;
  /** The pictures file.read answers (a test environment); without, it refuses (a live host). */
  files?: Record<string, { type: string; bytes: Uint8Array }>;
}) {
  const calls: { operation: string; input: Record<string, unknown>; reason?: string }[] = [];
  const waits = [...(options.waits ?? [])];
  const host: AgentHost = {
    async call<T>(operation: string, input: Record<string, unknown>, reason?: string) {
      calls.push({ operation, input, ...(reason ? { reason } : {}) });
      if (operation === "x.feedback.commentWait") {
        const next = waits.shift();
        return {
          more: false,
          ...(next ?? { changes: [], cursor: String(input.cursor ?? "c0") }),
        } as T;
      }
      if (operation === "x.feedback.commentList") {
        return { comments: options.list ?? [], waiting: 0, truncated: false } as T;
      }
      if (operation === "x.feedback.commentGet") {
        if (!options.thread) throw new HostRefused("Not found", "not_found");
        return options.thread as T;
      }
      if (operation === "x.feedback.commentMove" || operation === "x.feedback.replyAdd") {
        return {
          comment: comment(String(input.commentId), {
            state: (input.to ?? input.moveTo ?? "open") as Comment["state"],
            waiting: input.asks === true,
          }),
          reply: null,
        } as T;
      }
      if (operation === "file.read") {
        if (!options.files) {
          throw new HostRefused(
            "file.read runs only on a test environment, not on a live one",
            "forbidden",
          );
        }
        const file = options.files[String(input.id)];
        if (!file) throw new HostRefused("Not found", "not_found");
        return {
          id: input.id,
          type: file.type,
          bytes: file.bytes.byteLength,
          base64: Buffer.from(file.bytes).toString("base64"),
        } as T;
      }
      throw new HostRefused(`No operation named "${operation}"`, "unknown_operation");
    },
    async close() {},
  };
  return { host, calls };
}

function io() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: {
      interactive: false,
      out: (l: string) => out.push(l),
      err: (l: string) => err.push(l),
      ask: async () => {
        throw new Error("no prompts in tests");
      },
    },
  };
}

async function review(root: string, argv: string[], host: AgentHost, stdin = "") {
  const t = io();
  const written: Record<string, string> = { stdout: "", stderr: "" };
  const code = await runReview(argv, {
    io: t.io,
    env: { CLAUDE_PROJECT_DIR: root },
    connect: async () => host,
    signIn: async () => {
      throw new Error("no sign-in in tests");
    },
    stdin: async () => stdin,
    write: async (stream, text) => {
      written[stream] += text;
    },
    script: join(root, "packages", "create-composable-os", "dist", "cli.js"),
  });
  return { code, out: t.out.join("\n"), err: t.err.join("\n"), written };
}

/** A checkout signed in to HOST with a review open. */
function openReview() {
  const root = checkout();
  const state = new ReviewState(root);
  state.start({ host: HOST, startedAt: "2026-12-16T00:00:00.000Z" });
  return { root, state };
}

describe("the checkout", () => {
  it("is Claude Code's project folder in a hook, else the nearest folder with .git", () => {
    const root = checkout();
    mkdirSync(join(root, "apps", "app"), { recursive: true });
    expect(checkoutRoot(join(root, "apps", "app"), {})).toBe(root);
    expect(checkoutRoot("/", { CLAUDE_PROJECT_DIR: root })).toBe(root);
  });

  it("keeps the tokens readable by its owner only", () => {
    const { state } = openReview();
    state.saveAuth(HOST, {
      clientId: "c",
      tokenEndpoint: `${HOST}/oauth/token`,
      resource: `${HOST}/mcp`,
      accessToken: "a",
      refreshToken: "r",
      expiresAt: 0,
    });
    const mode = execFileSync("stat", [
      process.platform === "darwin" ? "-f%Lp" : "-c%a",
      join(state.dir, "auth.json"),
    ])
      .toString()
      .trim();
    expect(mode).toBe("600");
    expect(state.signedInHosts()).toEqual([HOST]);
  });
});

describe("cos review wait", () => {
  it("prints a new comment with its chain, picture, width, theme, role and URL, and keeps the cursor", async () => {
    const { root, state } = openReview();
    const { host, calls } = fakeHost({ waits: [{ changes: [comment("fbc_1")], cursor: "c1" }] });
    const result = await review(root, ["wait", "--timeout", "5"], host);
    expect(result.code).toBe(0);
    expect(result.out).toContain("New comment fbc_1 (open)");
    expect(result.out).toContain(
      "element: screen:classes/weekly-classes › dialog:bookings.series.new › field:bookings.series.staffMember",
    );
    expect(result.out).toContain(`picture: fil_abc (${HOST}/api/files/fil_abc)`);
    expect(result.out).toContain("screen: 1280 px wide, light, web, signed in as admin, by Tim");
    expect(result.out).toContain(`url: ${HOST}/classes/weekly-classes`);
    expect(state.cursor()).toBe("c1");
    // The first look has no cursor: every comment not done.
    expect(calls[0]?.input).toEqual({ waitSeconds: 5 });

    // The next wait starts from it and returns only what is new.
    const next = fakeHost({ waits: [{ changes: [], cursor: "c1" }] });
    const again = await review(root, ["wait", "--timeout", "0"], next.host);
    expect(next.calls[0]?.input).toEqual({ cursor: "c1", waitSeconds: 0 });
    expect(again.out).toBe(`Nothing new on ${HOST}.`);
  });

  it("on a test environment, saves the picture and prints its path", async () => {
    const { root } = openReview();
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const { host, calls } = fakeHost({
      waits: [{ changes: [comment("fbc_1")], cursor: "c1" }],
      files: { fil_abc: { type: "image/jpeg", bytes } },
    });
    const result = await review(root, ["wait", "--timeout", "5"], host);
    const path = join(root, ".cos", "review", "pictures", "fil_abc.jpg");
    expect(result.out).toContain(`picture: ${path}`);
    expect(new Uint8Array(readFileSync(path))).toEqual(bytes);
    expect(calls.filter((c) => c.operation === "file.read")).toEqual([
      { operation: "file.read", input: { id: "fil_abc" } },
    ]);
  });

  it("reads every page the host has, and shows a comment changed twice once", async () => {
    const { root, state } = openReview();
    const { host } = fakeHost({
      waits: [
        { changes: [comment("fbc_1"), comment("fbc_2")], cursor: "c1", more: true },
        { changes: [comment("fbc_1", { state: "open", lastChange: "moved" })], cursor: "c2" },
      ],
    });
    const result = await review(root, ["wait", "--json"], host);
    const printed = JSON.parse(result.out) as { changes: Comment[] };
    expect(printed.changes.map((c) => c.id)).toEqual(["fbc_2", "fbc_1"]);
    expect(state.cursor()).toBe("c2");
  });

  it("hands over an answer with the reviewer's words", async () => {
    const { root } = openReview();
    const answered = comment("fbc_1", { lastChange: "answered", waiting: false });
    const { host } = fakeHost({
      waits: [{ changes: [answered], cursor: "c1" }],
      thread: {
        ...answered,
        consoleErrors: [],
        failedRequests: [],
        replies: [
          {
            id: "r1",
            words: "Coaches only, or everyone?",
            asks: true,
            answers: false,
            byAgent: true,
            author: "usr_1",
            authorName: null,
            moved: null,
            at: "1",
          },
          {
            id: "r2",
            words: "Coaches only.",
            asks: false,
            answers: true,
            byAgent: false,
            author: "usr_1",
            authorName: "Tim",
            moved: null,
            at: "2",
          },
        ],
      },
    });
    const result = await review(root, ["wait", "--timeout", "1"], host);
    expect(result.out).toContain("Tim answered your question on fbc_1 (open)");
    expect(result.out).toContain("    Coaches only.");
  });
});

describe("cos review show, move, reply and ask", () => {
  it("shows a comment with its thread, console errors, failed requests and picture", async () => {
    const { root } = openReview();
    const { host } = fakeHost({
      thread: {
        ...comment("fbc_1"),
        consoleErrors: [{ message: "TypeError: x is undefined", at: "10:00:01" }],
        failedRequests: [{ method: "POST", url: "/api/v1/op/x", status: 500, at: null }],
        replies: [
          {
            id: "r1",
            words: "Looking now.",
            asks: false,
            answers: false,
            byAgent: true,
            author: "usr_1",
            authorName: "Tim",
            moved: "working",
            at: "t1",
          },
        ],
      },
    });
    const result = await review(root, ["show", "fbc_1"], host);
    expect(result.out).toContain("picture: fil_abc");
    expect(result.out).toContain("10:00:01 TypeError: x is undefined");
    expect(result.out).toContain("POST /api/v1/op/x 500");
    expect(result.out).toContain("t1 agent (moved it to working on it):");
    expect(result.out).toContain("pin: 50% across, 25% down the element");
  });

  it("saves the picture once in .cos/review/pictures and prints its path; a live host's stays an address", async () => {
    const { root } = openReview();
    const thread = { ...comment("fbc_1"), consoleErrors: [], failedRequests: [], replies: [] };
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9, 9]);
    const first = fakeHost({ thread, files: { fil_abc: { type: "image/png", bytes } } });
    const shown = await review(root, ["show", "fbc_1"], first.host);
    const path = join(root, ".cos", "review", "pictures", "fil_abc.png");
    expect(shown.out).toContain(`picture: ${path}`);
    expect(new Uint8Array(readFileSync(path))).toEqual(bytes);

    // Kept: the next show reads no bytes again.
    const second = fakeHost({ thread, files: {} });
    const json = await review(root, ["show", "fbc_1", "--json"], second.host);
    expect((JSON.parse(json.out) as { picturePath: string }).picturePath).toBe(path);
    expect(second.calls.some((c) => c.operation === "file.read")).toBe(false);

    // A live host refuses file.read: the picture is its address, and show still answers.
    const live = await review(openReview().root, ["show", "fbc_1"], fakeHost({ thread }).host);
    expect(live.code).toBe(0);
    expect(live.out).toContain(`picture: fil_abc (${HOST}/api/files/fil_abc)`);
  });

  it("moves to fixed only with what changed, and never to done", async () => {
    const { root } = openReview();
    const { host, calls } = fakeHost({});
    expect((await review(root, ["move", "fbc_1", "fixed"], host)).code).toBe(2);
    const done = await review(root, ["move", "fbc_1", "done"], host);
    expect(done.code).toBe(1);
    expect(done.err).toContain("Only the reviewer marks a comment done");
    expect(calls).toEqual([]);

    const fixed = await review(
      root,
      ["move", "fbc_1", "fixed", "--reply", "Lists coaches only"],
      host,
    );
    expect(fixed.code).toBe(0);
    expect(calls[0]).toMatchObject({
      operation: "x.feedback.commentMove",
      input: { commentId: "fbc_1", to: "fixed", words: "Lists coaches only" },
    });
    expect(calls[0]?.reason).toBeTruthy();
  });

  it("asks: a reply that asks, so the comment waits for the reviewer", async () => {
    const { root } = openReview();
    const { host, calls } = fakeHost({});
    const result = await review(root, ["ask", "fbc_1", "Coaches", "only?"], host);
    expect(calls[0]).toMatchObject({
      operation: "x.feedback.replyAdd",
      input: { commentId: "fbc_1", words: "Coaches only?", asks: true },
    });
    expect(result.out).toContain("[waiting for the reviewer's answer]");
  });

  it("says what the host refused", async () => {
    const { root } = openReview();
    const host: AgentHost = {
      call: async () => {
        throw new HostRefused("x.feedback.commentDone is a person's own act", "forbidden");
      },
      close: async () => {},
    };
    const result = await review(root, ["reply", "fbc_1", "hi"], host);
    expect(result.code).toBe(1);
    expect(result.err).toBe(
      "The host refused: x.feedback.commentDone is a person's own act (forbidden)",
    );
  });
});

describe("the hooks", () => {
  it("do nothing with no review open, without asking the host", async () => {
    const root = checkout();
    const state = new ReviewState(root);
    const { host, calls } = fakeHost({ waits: [{ changes: [comment("fbc_1")], cursor: "c1" }] });
    const deps = { state, connect: async () => host };
    expect(await postToolUse("{}", deps)).toEqual({});
    expect(await stop('{"session_id":"s1"}', deps)).toEqual({ code: 0 });
    expect(calls).toEqual([]);
    // And the shell test in front of each never starts Node.
    const command = hookCommand("PostToolUse", "false");
    expect(
      execFileSync("sh", ["-c", command], { env: { CLAUDE_PROJECT_DIR: root } }).toString(),
    ).toBe("");
  });

  it("after a tool call, hand over what is new as added context, once", async () => {
    const { state } = openReview();
    const { host } = fakeHost({ waits: [{ changes: [comment("fbc_1")], cursor: "c1" }] });
    const deps = { state, connect: async () => host };
    const output = (await postToolUse('{"session_id":"s1"}', deps)) as {
      hookSpecificOutput: { hookEventName: string; additionalContext: string };
    };
    expect(output.hookSpecificOutput.hookEventName).toBe("PostToolUse");
    expect(output.hookSpecificOutput.additionalContext).toContain("New comment fbc_1");
    expect(state.cursor()).toBe("c1");
    expect(await postToolUse('{"session_id":"s1"}', deps)).toEqual({});
  });

  it("say nothing in a subagent, and nothing when the host fails, keeping the error", async () => {
    const { state } = openReview();
    const failing = {
      state,
      connect: async (): Promise<AgentHost> => Promise.reject(new Error("refused")),
    };
    expect(await postToolUse('{"session_id":"s1","agent_id":"a1"}', failing)).toEqual({});
    expect(await postToolUse('{"session_id":"s1"}', failing)).toEqual({});
    expect(state.lastError()).toContain("PostToolUse: refused");
  });

  it("on Stop, hand back the comments not fixed once, then wait for the next change", async () => {
    const { state } = openReview();
    const left = [
      comment("fbc_1"),
      comment("fbc_2", { state: "fixed" }),
      comment("fbc_3", { waiting: true }),
    ];
    const first = fakeHost({ list: left });
    const handed = await stop('{"session_id":"s1"}', { state, connect: async () => first.host });
    expect(handed.code).toBe(2);
    expect(handed.text).toContain("1 comment is not fixed yet");
    expect(handed.text).toContain("fbc_1");
    expect(handed.text).not.toContain("fbc_2");

    // The same ones again: it waits, and wakes the agent with the change.
    const second = fakeHost({
      list: left,
      waits: [
        { changes: [], cursor: "c0" },
        { changes: [comment("fbc_4")], cursor: "c4" },
      ],
    });
    const woken = await stop('{"session_id":"s1"}', { state, connect: async () => second.host });
    expect(woken.code).toBe(2);
    expect(woken.text).toContain("New comment fbc_4");
    expect(state.cursor()).toBe("c4");
    expect(second.calls.filter((c) => c.operation === "x.feedback.commentWait")).toHaveLength(2);
  });

  it("stop waiting quietly when the review is stopped or a tool call comes", async () => {
    const { state } = openReview();
    let stopped = false;
    const host: AgentHost = {
      async call<T>(operation: string) {
        if (operation === "x.feedback.commentList") return { comments: [] } as T;
        // The review is stopped while the host waits.
        if (!stopped) {
          stopped = true;
          state.stop();
        }
        return { changes: [comment("fbc_9")], cursor: "c9", more: false } as T;
      },
      close: async () => {},
    };
    expect(await stop('{"session_id":"s1"}', { state, connect: async () => host })).toEqual({
      code: 0,
    });
    // Nothing was saved: whoever looks next hands the change over.
    expect(state.cursor()).toBeUndefined();
  });

  it("run as `cos review hook`: PostToolUse prints JSON, Stop writes to stderr and exits 2", async () => {
    const { root } = openReview();
    const post = await review(
      root,
      ["hook", "post-tool-use"],
      fakeHost({ waits: [{ changes: [comment("fbc_1")], cursor: "c1" }] }).host,
      "{}",
    );
    expect(post.code).toBe(0);
    expect(JSON.parse(post.written.stdout ?? "")).toHaveProperty("hookSpecificOutput");
    const stopped = await review(
      root,
      ["hook", "stop"],
      fakeHost({ list: [comment("fbc_1")] }).host,
      "{}",
    );
    expect(stopped.code).toBe(2);
    expect(stopped.written.stderr).toContain("not fixed yet");
  });
});

describe("cos review hooks install and uninstall", () => {
  it("adds both hooks beside the settings already there, and removes only its own", async () => {
    const root = checkout();
    mkdirSync(join(root, ".claude"));
    const other = { type: "command", command: "kim hook post-tool-use", timeout: 5 };
    writeFileSync(
      join(root, ".claude", "settings.json"),
      JSON.stringify(
        { permissions: { allow: ["Bash(ls)"] }, hooks: { PostToolUse: [{ hooks: [other] }] } },
        null,
        2,
      ),
    );
    const { host } = fakeHost({});
    expect((await review(root, ["hooks", "install"], host)).code).toBe(0);
    // Installing twice leaves one of each.
    await review(root, ["hooks", "install"], host);
    const settings = JSON.parse(readFileSync(join(root, ".claude", "settings.json"), "utf8"));
    expect(settings.permissions).toEqual({ allow: ["Bash(ls)"] });
    expect(settings.hooks.PostToolUse).toHaveLength(2);
    expect(settings.hooks.PostToolUse[1].hooks[0].command).toBe(
      '[ -f "$CLAUDE_PROJECT_DIR/.cos/review/review.json" ] || exit 0; exec node "$CLAUDE_PROJECT_DIR/packages/create-composable-os/dist/cli.js" review hook post-tool-use',
    );
    expect(settings.hooks.Stop).toHaveLength(1);
    expect(settings.hooks.Stop[0].hooks[0]).toMatchObject({ asyncRewake: true, timeout: 86400 });
    expect(installedEvents(root)).toEqual(["PostToolUse", "Stop"]);

    expect((await review(root, ["hooks", "uninstall"], host)).code).toBe(0);
    const after = JSON.parse(readFileSync(join(root, ".claude", "settings.json"), "utf8"));
    expect(after).toEqual({
      permissions: { allow: ["Bash(ls)"] },
      hooks: { PostToolUse: [{ hooks: [other] }] },
    });
    expect(installedEvents(root)).toEqual([]);
    expect(uninstallHooks(checkout())).toBeNull();
  });

  it("runs the CLI from the checkout when it lives there, else cos", () => {
    const root = checkout();
    expect(cliCommand(root, join(root, "packages", "create-composable-os", "dist", "cli.js"))).toBe(
      'node "$CLAUDE_PROJECT_DIR/packages/create-composable-os/dist/cli.js"',
    );
    expect(cliCommand(root, "/usr/local/lib/node_modules/create-composable-os/dist/cli.js")).toBe(
      "cos",
    );
    installHooks(root, "cos");
    expect(installedEvents(root)).toEqual(["PostToolUse", "Stop"]);
  });
});

describe("cos review start and stop", () => {
  it("opens the review once the host answers, and closes it", async () => {
    const root = checkout();
    const state = new ReviewState(root);
    state.saveAuth(HOST, {
      clientId: "c",
      tokenEndpoint: `${HOST}/oauth/token`,
      resource: `${HOST}/mcp`,
      accessToken: "a",
      refreshToken: "r",
      expiresAt: Date.now() + 3600_000,
    });
    const { host } = fakeHost({});
    const started = await review(root, ["start"], host);
    expect(started.code).toBe(0);
    expect(started.out).toContain(`Review open on ${HOST}.`);
    expect(started.out).toContain("cos review hooks install");
    expect(state.open()?.host).toBe(HOST);
    const stopped = await review(root, ["stop"], host);
    expect(stopped.out).toBe(`Review on ${HOST} closed.`);
    expect(state.open()).toBeNull();
  });

  it("on a host that refuses the first call, opens nothing and keeps no sign-in", async () => {
    const root = checkout();
    const state = new ReviewState(root);
    const live = "https://gym.example.com";
    state.saveAuth(live, {
      clientId: "c",
      tokenEndpoint: `${live}/oauth/token`,
      revocationEndpoint: `${live}/oauth/revoke`,
      resource: `${live}/mcp`,
      accessToken: "a",
      refreshToken: "r",
      expiresAt: Date.now() + 3600_000,
    });
    const host: AgentHost = {
      call: async () => {
        throw new HostRefused(
          "x.feedback.commentList runs only on a test environment, not on a live one",
          "forbidden",
        );
      },
      close: async () => {},
    };
    const revoked: string[] = [];
    const t = io();
    const code = await runReview(["start", "--host", live], {
      io: t.io,
      env: { CLAUDE_PROJECT_DIR: root },
      connect: async () => host,
      fetch: (async (url: string | URL | Request) => {
        revoked.push(String(url));
        return new Response(null, { status: 200 });
      }) as typeof fetch,
    });
    expect(code).toBe(1);
    expect(state.open()).toBeNull();
    expect(state.auth(live)).toBeNull();
    expect(state.signedInHosts()).toEqual([]);
    expect(revoked).toEqual([`${live}/oauth/revoke`]);
    expect(t.err).toEqual([
      `Signed out of ${live}.`,
      "The host refused: x.feedback.commentList runs only on a test environment, not on a live one (forbidden)",
    ]);
  });
});
