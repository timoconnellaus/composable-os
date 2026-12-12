// The builder (stage 87, ADR 1090, Part B): a `BuilderAgent` Durable Object per business, named
// `build` in the client's namer (`<client>:<proof>:build` on a host of many clients, checked as a
// `ClientObject`, ADR 0615). It holds the one builder chat the business's admins share: each
// message says who wrote it, one turn runs at a time, and a message sent while a turn runs waits
// for it. It reuses agent-core: the message store, the turn's assembly with its cached prefix, and
// the tool loop, on model role `build`.
//
// A turn acts as the admin whose message it answers: an in-process MCP client of our own server
// (as the Assistant's), actor `assistant`, origin surface `build`, the admin's permissions. Its
// tools are every read the admin may make and the builder tools; a builder tool's call is recorded
// as a change in the draft (`build.change`), checked by a dry run and applied only at Publish.
//
// Compaction is not run here yet: the history sent is the newest whole turns that fit a budget.
//
// The monthly limit (step 7, Part J): a message is refused, and a waiting one takes no turn, once
// the business's builder has used this month's allowance (`build.usage`); at 80% the reply says so,
// once a month. The draft, Undo, Publish and History are operations that use no model, so they
// keep working.

import {
  assembleContext,
  type MessagePart,
  messagesFromResponse,
  messageText,
  runTurn,
  SqliteMessageStore,
  type TailBlock,
  type ThreadMessage,
} from "@composable-os/agent-core";
import {
  type ActingUser,
  type AssistantEvent,
  type AssistantEventInput,
  type AssistantResultExtras,
  type BuildUsage,
  builderInstructions,
  builderTools,
  buildLimitNearlyWords,
  buildLimitReachedWords,
  buildMonthlyLimit,
  buildRoleOf,
  coreRegistry,
  describeAssistantResult,
  errorForLog,
  type InvocationContext,
  invokeByName,
  loadGeneralSettings,
  parseFloor,
  type RateLimitBinding,
  RateLimitedError,
  rateLimit,
  readBuildUsage,
  redactorForEnv,
  roleHasPermission,
  type TranscriptItem,
  transcriptFromThread,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import {
  CLIENT_OBJECT,
  ClientDurableObject,
  type ClientObject,
  refreshOnEachCall,
} from "@composable-os/db/client-objects";
import { Agent } from "agents";
import { type Pointed, pointedContext } from "../../lib/point.ts";
import { activeUser } from "../acting-user.ts";
import { aiContextFor } from "../ai.ts";
import { approvalExpiryDays } from "../approval-expiry.ts";
import { connectAssistantMcp } from "../assistant/mcp-client.ts";
import { blobStoreFor, integrationRuntimeFor } from "../integrations.ts";
import type { McpCaller } from "../mcp/tools.ts";
import {
  automationWiring,
  ensureShippedExtensions,
  extensionHostFor,
  type OperationsEnv,
} from "../operations.ts";
import { runInClientEnv } from "../request-env.ts";
import { buildPreviewFor } from "./preview-port.ts";

export interface BuilderEnv extends OperationsEnv {
  /** The builder's changes count against the same per-minute write budget as MCP (ADR 0091). */
  MCP_WRITE_RATE_LIMIT?: RateLimitBinding;
}

/** The Durable Object name of the business's builder, inside the client's namer. */
export const BUILDER_NAME = "build";

/** Model steps in one builder turn. */
const BUILD_TURN_STEPS = 16;

/** Characters of earlier turns sent with a turn (the newest whole turns that fit). */
const HISTORY_BUDGET = 60_000;

/** Messages shown in the chat. */
const CHAT_WINDOW = 200;

/** One line of a reply's checklist: a change its turn recorded. */
export interface ChecklistLine {
  change: string;
  words: string;
  label: string;
}

/** A chat item with who wrote it, a reply's checklist, and what a message pointed at. */
export type BuildChatItem = TranscriptItem & {
  author?: { id: string; name: string } | undefined;
  checklist?: ChecklistLine[] | undefined;
  /** The chips of what the person pointed at in the preview with this message (step 6). */
  pointed?: string[] | undefined;
};

/** The builder's chat for the page. */
export interface BuildChatState {
  items: BuildChatItem[];
  /** The running turn: whose message it answers, and its events so far. */
  running: {
    turn: number;
    by: { id: string; name: string };
    lastSeq: number;
    events: AssistantEvent[];
  } | null;
  /** Messages waiting for the running turn to finish, in order. */
  waiting: { by: { id: string; name: string }; text: string }[];
  lastSeq: number;
}

export interface BuildTurnRequest {
  userId: string;
  text: string;
  /** What the person is looking at (Build's page context): rides in the turn's tail. */
  context?: string | undefined;
  /** What they pointed at in the preview (step 6): its names ride in the turn's tail. */
  pointed?: Pointed[] | undefined;
}

export type BuildTurnStart =
  | { ok: true; stream: ReadableStream<Uint8Array> | null; queued: boolean }
  | { ok: false; status: number; message: string };

class BuildError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface RunningTurn {
  turn: number;
  userSeq: number;
  by: { id: string; name: string };
  events: AssistantEvent[];
  listeners: Set<(event: AssistantEvent) => void>;
  abort: AbortController;
  done: Promise<void>;
  checklist: ChecklistLine[];
}

interface Waiting {
  request: BuildTurnRequest;
  by: { id: string; name: string };
}

const encoder = new TextEncoder();

function sseFrame(event: AssistantEvent): Uint8Array {
  return encoder.encode(
    `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
  );
}

/** The change a `call_operation` result recorded, when it recorded one. */
function recordedChange(output: unknown): ChecklistLine | null {
  const parsed =
    typeof output === "string"
      ? (() => {
          try {
            return JSON.parse(output) as unknown;
          } catch {
            return null;
          }
        })()
      : output;
  const change = (parsed as { change?: { id?: unknown; words?: unknown; label?: unknown } } | null)
    ?.change;
  if (!change || typeof change.id !== "string" || typeof change.words !== "string") return null;
  return { change: change.id, words: change.words, label: String(change.label ?? "") };
}

export class BuilderAgent extends ClientDurableObject(Agent<Cloudflare.Env>) {
  static override options = { sendIdentityOnConnect: false };

  #store: SqliteMessageStore | null = null;
  #running: RunningTurn | null = null;
  #waiting: Waiting[] = [];

  get #client(): ClientObject<BuilderEnv> {
    return this[CLIENT_OBJECT] as unknown as ClientObject<BuilderEnv>;
  }

  get #env(): BuilderEnv {
    return this.#client.env;
  }

  /** The chat's tables, created on first use (idempotent). */
  get #messages(): SqliteMessageStore {
    if (!this.#store) {
      const sql = this.ctx.storage.sql;
      sql.exec(`CREATE TABLE IF NOT EXISTS build_turns (
        turn INTEGER PRIMARY KEY NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        by_user TEXT NOT NULL,
        by_name TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT
      )`);
      // The changes each turn recorded: the checklist under its reply.
      sql.exec(`CREATE TABLE IF NOT EXISTS build_turn_changes (
        turn INTEGER NOT NULL,
        change_id TEXT NOT NULL,
        words TEXT NOT NULL,
        label TEXT NOT NULL,
        PRIMARY KEY (turn, change_id)
      )`);
      // The months whose 80% notice the builder has given (step 7): once a month.
      sql.exec(`CREATE TABLE IF NOT EXISTS build_notices (
        month TEXT PRIMARY KEY NOT NULL,
        said_at TEXT NOT NULL
      )`);
      // What each message pointed at in the preview (step 6): the chips over it in the chat.
      sql.exec(`CREATE TABLE IF NOT EXISTS build_turn_points (
        turn INTEGER NOT NULL,
        label TEXT NOT NULL
      )`);
      this.#store = new SqliteMessageStore(sql);
    }
    return this.#store;
  }

  /** Where the builder stands this month against the business's allowance (`build.usage`). */
  async #usage(db: CrmDb): Promise<BuildUsage> {
    const ai = aiContextFor(this.#env, db);
    const role = await buildRoleOf({ db: db.query, aiEnv: ai.aiEnv, models: ai.models });
    return readBuildUsage(db.query, role, buildMonthlyLimit(ai.aiEnv));
  }

  /** The 80% notice, when this month's has not been given yet; recorded as given. */
  #nearlyNotice(usage: BuildUsage | null): string | null {
    if (usage?.state !== "nearly") return null;
    void this.#messages;
    const said = this.ctx.storage.sql.exec(
      // postgres-forms: the Durable Object's own SQLite storage, not the database.
      "INSERT OR IGNORE INTO build_notices (month, said_at) VALUES (?, ?)",
      usage.month,
      new Date().toISOString(),
    ).rowsWritten;
    return said > 0 ? buildLimitNearlyWords(usage) : null;
  }

  /** The person, when they may build here: an admin (`extensions:manage`) who can sign in. */
  async #builder(userId: string): Promise<ActingUser> {
    const user = await activeUser(this.#env.DB, userId);
    if (!user) throw new BuildError(403, "This account cannot sign in");
    if (!roleHasPermission(user.role, "extensions:manage")) {
      throw new BuildError(403, "Only the business's owner and admins can build");
    }
    return user;
  }

  // -------------------------------------------------------------------------------------------
  // Reading the chat

  #turnRows() {
    void this.#messages;
    return this.ctx.storage.sql
      .exec<{
        turn: number;
        status: string;
        error: string | null;
        by_user: string;
        by_name: string;
        finished_at: string | null;
      }>("SELECT turn, status, error, by_user, by_name, finished_at FROM build_turns ORDER BY turn")
      .toArray();
  }

  #checklists(): Map<number, ChecklistLine[]> {
    void this.#messages;
    const out = new Map<number, ChecklistLine[]>();
    for (const row of this.ctx.storage.sql
      .exec<{ turn: number; change_id: string; words: string; label: string }>(
        "SELECT turn, change_id, words, label FROM build_turn_changes ORDER BY rowid",
      )
      .toArray()) {
      const list = out.get(row.turn) ?? [];
      list.push({ change: row.change_id, words: row.words, label: row.label });
      out.set(row.turn, list);
    }
    return out;
  }

  #points(): Map<number, string[]> {
    const out = new Map<number, string[]>();
    for (const row of this.ctx.storage.sql
      .exec<{ turn: number; label: string }>(
        "SELECT turn, label FROM build_turn_points ORDER BY rowid",
      )
      .toArray()) {
      out.set(row.turn, [...(out.get(row.turn) ?? []), row.label]);
    }
    return out;
  }

  #state(): BuildChatState {
    const store = this.#messages;
    const running = this.#running;
    const messages = store.list({ limit: CHAT_WINDOW });
    const shown = running ? messages.filter((m) => m.turn < running.turn) : messages;
    const turns = new Map(this.#turnRows().map((t) => [t.turn, t]));
    const checklists = this.#checklists();
    const points = this.#points();
    const items: BuildChatItem[] = transcriptFromThread(shown).map((item) => {
      const turn = turns.get(item.turn);
      if (item.kind === "user" && turn) {
        const pointed = points.get(item.turn);
        return {
          ...item,
          author: { id: turn.by_user, name: turn.by_name },
          ...(pointed ? { pointed } : {}),
        };
      }
      return item;
    });
    // The checklist sits under the last reply of its turn; a failed turn says why.
    for (const [turn, lines] of checklists) {
      const at = items.findLastIndex((i) => i.turn === turn && i.kind === "assistant");
      const index = at >= 0 ? at : items.findLastIndex((i) => i.turn === turn);
      const item = items[index];
      if (item) items[index] = { ...item, checklist: lines };
    }
    for (const t of turns.values()) {
      if (running?.turn === t.turn || (t.status !== "error" && t.status !== "running")) continue;
      const at = items.findLastIndex((i) => i.turn <= t.turn);
      items.splice(at + 1, 0, {
        kind: "error",
        turn: t.turn,
        message:
          t.status === "running"
            ? "This reply was interrupted. Ask again to continue."
            : (t.error ?? "This reply failed."),
        ...(t.finished_at ? { at: t.finished_at } : {}),
      });
    }
    return {
      items,
      running: running
        ? {
            turn: running.turn,
            by: running.by,
            lastSeq: running.events.at(-1)?.seq ?? 0,
            events: [...running.events],
          }
        : null,
      waiting: this.#waiting.map((w) => ({ by: w.by, text: w.request.text })),
      lastSeq: store.lastSeq(),
    };
  }

  /** The chat, for any admin of the business. */
  async chatState(userId: string): Promise<BuildChatState> {
    await this.#builder(userId);
    return this.#state();
  }

  // -------------------------------------------------------------------------------------------
  // Turns

  /** Sends a message: it starts a turn, or waits for the running one. */
  async startTurn(request: BuildTurnRequest): Promise<BuildTurnStart> {
    try {
      const user = await this.#builder(request.userId);
      const by = { id: user.id, name: user.name };
      // At the limit a message is refused, so nothing waits that cannot be answered.
      const usage = await this.#usage(this.#env.DB);
      if (usage.state === "reached") {
        throw new BuildError(429, buildLimitReachedWords(usage));
      }
      if (this.#running) {
        this.#waiting.push({ request, by });
        return { ok: true, stream: null, queued: true };
      }
      const running = this.#startTurn(request, by);
      return { ok: true, stream: this.#subscribe(running, 0), queued: false };
    } catch (error) {
      if (error instanceof BuildError) {
        return { ok: false, status: error.status, message: error.message };
      }
      throw error;
    }
  }

  /** Resumes the running turn's events after `after` (null when none is running). */
  async stream(userId: string, after: number): Promise<ReadableStream<Uint8Array> | null> {
    await this.#builder(userId);
    const running = this.#running;
    return running ? this.#subscribe(running, after) : null;
  }

  /** Stops the running turn after its current step. */
  async stop(userId: string): Promise<boolean> {
    await this.#builder(userId);
    if (!this.#running) return false;
    this.#running.abort.abort();
    return true;
  }

  #nextTurn(): number {
    const stored = this.#messages.lastTurn();
    const rows = this.ctx.storage.sql
      .exec<{ turn: number | null }>("SELECT MAX(turn) AS turn FROM build_turns")
      .toArray()[0]?.turn;
    return Math.max(stored, Number(rows ?? 0)) + 1;
  }

  #startTurn(request: BuildTurnRequest, by: { id: string; name: string }): RunningTurn {
    const store = this.#messages;
    const turn = this.#nextTurn();
    const now = new Date().toISOString();
    const [user] = store.append([
      {
        turn,
        role: "user",
        via: "text",
        parts: [{ type: "text", text: request.text }],
        createdAt: now,
      },
    ]);
    this.ctx.storage.sql.exec(
      "INSERT INTO build_turns (turn, status, by_user, by_name, started_at) VALUES (?, 'running', ?, ?, ?)",
      turn,
      by.id,
      by.name,
      now,
    );
    for (const pointed of request.pointed ?? []) {
      this.ctx.storage.sql.exec(
        "INSERT INTO build_turn_points (turn, label) VALUES (?, ?)",
        turn,
        pointed.label,
      );
    }
    const running: RunningTurn = {
      turn,
      userSeq: user?.seq ?? 0,
      by,
      events: [],
      listeners: new Set(),
      abort: new AbortController(),
      done: Promise.resolve(),
      checklist: [],
    };
    this.#running = running;
    this.#emit({ type: "turn-start", turn, text: request.text, at: now });
    running.done = runInClientEnv(this.#env as unknown as Env, () => this.#turn(request, running))
      .finally(() => {
        if (this.#running === running) this.#running = null;
      })
      .then(() => this.#next());
    this.ctx.waitUntil(running.done);
    return running;
  }

  /** The next waiting message, once the running turn has finished. */
  #next() {
    const next = this.#waiting.shift();
    if (next) this.#startTurn(next.request, next.by);
  }

  #emit(input: AssistantEventInput) {
    const running = this.#running;
    if (!running) return;
    const event = { ...input, seq: running.events.length + 1 } as AssistantEvent;
    running.events.push(event);
    for (const listener of running.listeners) listener(event);
  }

  #subscribe(running: RunningTurn, after: number): ReadableStream<Uint8Array> {
    let listener: ((event: AssistantEvent) => void) | null = null;
    return new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        const send = (event: AssistantEvent) => {
          if (closed) return;
          try {
            controller.enqueue(sseFrame(event));
          } catch {
            closed = true;
          }
          if (event.type === "turn-end") {
            closed = true;
            if (listener) running.listeners.delete(listener);
            try {
              controller.close();
            } catch {
              // already closed by the reader
            }
          }
        };
        for (const event of running.events) if (event.seq > after) send(event);
        if (!closed) {
          listener = send;
          running.listeners.add(listener);
        }
      },
      cancel() {
        if (listener) running.listeners.delete(listener);
      },
    });
  }

  /** The turn's context: the person's permissions, the builder's surface, its draft session. */
  #context(user: ActingUser, db: CrmDb): InvocationContext {
    const env = this.#env;
    const extensionHost = extensionHostFor(env);
    const integrations = integrationRuntimeFor(env);
    const blobs = blobStoreFor(env);
    return {
      ...(integrations ? { integrations } : {}),
      ...(blobs ? { blobs } : {}),
      actor: "assistant",
      user,
      origin: { surface: "build", sessionId: BUILDER_NAME },
      db,
      floor: parseFloor(env.APPROVAL_FLOOR),
      approvalExpiryDays: approvalExpiryDays(env.APPROVAL_EXPIRY_DAYS),
      ...(extensionHost ? { extensionHost } : {}),
      ...automationWiring(env),
      ...aiContextFor(env, db),
      // The draft's preview copy (stage 87 step 2): each change is applied to it as it is made.
      ...(buildPreviewFor(env) ? { buildPreview: buildPreviewFor(env) } : {}),
    };
  }

  async #turn(request: BuildTurnRequest, running: RunningTurn): Promise<void> {
    const env = this.#env;
    const db = env.DB;
    const store = this.#messages;
    let status: "done" | "error" | "stopped" = "error";
    let error: string | null = null;
    let newMessages: Omit<ThreadMessage, "seq" | "createdAt">[] = [];
    let notice: string | null = null;
    try {
      const user = await this.#builder(running.by.id);
      // A message that waited may meet the limit the turn before it reached: no turn.
      const before = await this.#usage(db);
      if (before.state === "reached") throw new BuildError(429, buildLimitReachedWords(before));
      await ensureShippedExtensions(env);
      const context = this.#context(user, db);
      const models = context.models?.chatModels ? await context.models.chatModels("build") : null;
      if (!models?.length) {
        throw new BuildError(503, "AI is not configured for this deployment (Settings → AI).");
      }
      const caller: McpCaller = {
        context,
        async consumeWrite() {
          const writes = await rateLimit(env.MCP_WRITE_RATE_LIMIT, `build:${user.id}`);
          if (!writes.ok) {
            throw new RateLimitedError(
              `Rate limit: too many changes this minute. Retry in ${writes.retryAfterSeconds}s.`,
              { retryAfterSeconds: writes.retryAfterSeconds },
            );
          }
        },
        build: {
          change: (operation, input, words) =>
            invokeByName(
              "build.change",
              { operation, input, ...(words ? { words } : {}) },
              { ...context, reason: words },
            ),
        },
      };
      const mcp = await connectAssistantMcp(caller);
      try {
        const settings = await loadGeneralSettings(db.query);
        const tail: TailBlock[] = [
          {
            kind: "page",
            text: [
              `Written by: ${running.by.name}`,
              ...(request.context ? [request.context] : []),
              ...(request.pointed?.length ? [pointedContext(request.pointed)] : []),
            ].join("\n"),
          },
          { kind: "time", text: `The time is ${new Date().toISOString()}.` },
        ];
        const history = store.list({ beforeSeq: running.userSeq });
        const assembled = await assembleContext({
          prefix: {
            instructions: builderInstructions({
              orgName: settings.orgName,
              tools: builderTools(coreRegistry.list()),
            }),
            tools: mcp.tools,
          },
          history,
          tail,
          text: request.text,
          turn: running.turn,
          via: "text",
          historyBudget: HISTORY_BUDGET,
        });
        store.replace(running.userSeq, assembled.userMessage.parts);
        const result = await runTurn<AssistantResultExtras>({
          models,
          system: assembled.system,
          messages: assembled.messages,
          tools: mcp.tools,
          emit: (event) => {
            if (event.type === "tool-result" && !event.isError) {
              const line = recordedChange(event.output);
              if (line) running.checklist.push(line);
            }
            this.#emit(event as AssistantEventInput);
          },
          describeResult: describeAssistantResult,
          maxSteps: BUILD_TURN_STEPS,
          signal: running.abort.signal,
        });
        newMessages = messagesFromResponse(running.turn, "text", result.response);
        status = result.status;
        error = result.error ?? null;
      } finally {
        await mcp.close();
      }
      // At 80% the reply says so, once a month (what this turn used may still be on its way:
      // the next turn finds it).
      notice = this.#nearlyNotice(await this.#usage(db).catch(() => before));
    } catch (caught) {
      const redact = redactorForEnv(env);
      error = caught instanceof Error ? redact(caught.message) : "The builder failed";
      if (!(caught instanceof BuildError)) {
        console.error("builder turn failed", redact(errorForLog(caught)));
      }
      this.#emit({ type: "error", message: error });
    }
    if (notice) {
      // Under the reply, so the checklist stays under the turn's last reply.
      const last = newMessages.findLast((m) => m.role === "assistant");
      if (last) last.parts = [...last.parts, { type: "text", text: `\n\n${notice}` }];
      else
        newMessages.push({
          turn: running.turn,
          role: "assistant",
          via: "text",
          parts: [{ type: "text", text: notice }],
        });
      this.#emit({ type: "text", delta: `\n\n${notice}` } as AssistantEventInput);
    }
    this.ctx.storage.transactionSync(() => {
      store.append(newMessages);
      for (const line of running.checklist) {
        this.ctx.storage.sql.exec(
          // postgres-forms: the Durable Object's own SQLite storage, not the database.
          "INSERT OR IGNORE INTO build_turn_changes (turn, change_id, words, label) VALUES (?, ?, ?, ?)",
          running.turn,
          line.change,
          line.words,
          line.label,
        );
      }
      this.ctx.storage.sql.exec(
        "UPDATE build_turns SET status = ?, error = ?, finished_at = ? WHERE turn = ?",
        status,
        error,
        new Date().toISOString(),
        running.turn,
      );
    });
    this.#emit({ type: "turn-end", status, at: new Date().toISOString() });
  }
}

/** A stored message's words (for tests). */
export function messageWords(parts: MessagePart[]): string {
  return messageText({ parts });
}

// Every async method re-reads the client's admission first (stage 66, ADR 0615).
refreshOnEachCall(BuilderAgent, [Agent]);
