// The builder (stage 87, ADR 1090, Part B): the business's one builder chat, which its admins
// share. Since stage 72 step 3 (ADR 1310) the chat is rows in the client's schema (migration 1782:
// core_build_message, core_build_turn, core_build_notice), in place of the BuilderAgent Durable
// Object. A turn runs in the web process that took the message, holding the builder's advisory
// lock (../assistant/lock.ts) for its length. Each message says who wrote it, one turn runs at a
// time, and a message sent while this process runs a turn waits for it (the process keeps the
// queue: `BUILDER`, ./hub.ts); one sent while another process runs a turn is refused. It reuses
// agent-core: the turn's assembly with its cached prefix, and the tool loop, on model role `build`.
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
  type ListOptions,
  type MessagePart,
  messagesFromResponse,
  messageText,
  type NewMessage,
  runTurn,
  type TailBlock,
  type ThreadMessage,
} from "@composable-os/agent-core";
import {
  type ActingUser,
  AI_OFF_MESSAGE,
  type AssistantEvent,
  type AssistantEventInput,
  type AssistantResultExtras,
  aiOff,
  BUILD_OFF_MESSAGE,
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
  productHasBuild,
  type RateLimitBinding,
  RateLimitedError,
  rateLimit,
  readBuildUsage,
  redactorForEnv,
  roleHasPermission,
  type TranscriptItem,
  transcriptFromThread,
} from "@composable-os/core";
import { processHeld } from "@composable-os/core/held";
import { type CrmDb, jsonColumn } from "@composable-os/db";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { type Pointed, pointedContext } from "../../lib/point.ts";
import { activeUser } from "../acting-user.ts";
import { aiContextFor } from "../ai.ts";
import { approvalExpiryDays } from "../approval-expiry.ts";
import { type HeldLock, tryThreadLock } from "../assistant/lock.ts";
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
import type {
  BuildEntry,
  BuilderHub,
  BuildRunningTurn,
  BuildTurnRequest,
  ChecklistLine,
} from "./hub.ts";
import { buildPreviewFor } from "./preview-port.ts";

export type { BuildTurnRequest, ChecklistLine };

export interface BuilderEnv extends OperationsEnv {
  /** The builder's changes count against the same per-minute write budget as MCP (ADR 0091). */
  MCP_WRITE_RATE_LIMIT?: RateLimitBinding;
  /** The process's builder chats (./hub.ts). Absent where the builder is off. */
  BUILDER?: BuilderHub;
}

/** The builder's session name: its MCP session, and its lock's name. */
export const BUILDER_NAME = "build";

/** Model steps in one builder turn. */
const BUILD_TURN_STEPS = 16;

/** Characters of earlier turns sent with a turn (the newest whole turns that fit). */
const HISTORY_BUDGET = 60_000;

/** Messages shown in the chat. */
const CHAT_WINDOW = 200;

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

export type BuildTurnStart =
  | { ok: true; stream: ReadableStream<Uint8Array> | null; queued: boolean }
  | { ok: false; status: number; message: string };

export class BuildError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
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

interface MessageRow {
  seq: number | string;
  turn: number | string;
  role: string;
  via: string;
  parts: unknown;
  created_at: string;
  deleted_at: string | null;
}

const COLUMNS = ["seq", "turn", "role", "via", "parts", "created_at", "deleted_at"] as const;

function fromRow(row: MessageRow): ThreadMessage {
  return {
    seq: Number(row.seq),
    turn: Number(row.turn),
    role: row.role as ThreadMessage["role"],
    via: row.via as ThreadMessage["via"],
    parts: jsonColumn<ThreadMessage["parts"]>(row.parts),
    createdAt: row.created_at,
    ...(row.deleted_at ? { deletedAt: row.deleted_at } : {}),
  };
}

/** The chat's messages (core_build_message): what a turn and the page read and write. */
class BuildMessages {
  constructor(private readonly db: CrmDb) {}

  async append(messages: readonly NewMessage[]): Promise<ThreadMessage[]> {
    if (!messages.length) return [];
    const last = await this.lastSeq();
    const now = new Date().toISOString();
    const stored = await this.db.query
      .insertInto("core_build_message")
      .values(
        messages.map((message, i) => ({
          seq: last + i + 1,
          turn: message.turn,
          role: message.role,
          via: message.via,
          parts: JSON.stringify(message.parts),
          created_at: message.createdAt ?? now,
        })),
      )
      .returning(COLUMNS)
      .execute();
    return (stored as unknown as MessageRow[]).map(fromRow);
  }

  async list(options: ListOptions = {}): Promise<ThreadMessage[]> {
    let query = this.db.query
      .selectFrom("core_build_message")
      .select(COLUMNS)
      .where("deleted_at", "is", null);
    if (options.beforeSeq !== undefined) query = query.where("seq", "<", options.beforeSeq);
    query = query.orderBy("seq", "desc");
    if (options.limit !== undefined) query = query.limit(options.limit);
    const rows = (await query.execute()) as unknown as MessageRow[];
    return rows.map(fromRow).reverse();
  }

  async replace(seq: number, parts: ThreadMessage["parts"]): Promise<void> {
    await this.db.query
      .updateTable("core_build_message")
      .set({ parts: JSON.stringify(parts) })
      .where("seq", "=", seq)
      .execute();
  }

  async lastSeq(): Promise<number> {
    const row = await this.db.query
      .selectFrom("core_build_message")
      .select((eb) => eb.fn.max("seq").as("seq"))
      .executeTakeFirst();
    return Number(row?.seq ?? 0);
  }

  async lastTurn(): Promise<number> {
    const row = await this.db.query
      .selectFrom("core_build_message")
      .select((eb) => eb.fn.max("turn").as("turn"))
      .executeTakeFirst();
    return Number(row?.turn ?? 0);
  }
}

/** The business's builder chat in the client `env` is for. */
export function buildChat(env: BuilderEnv): BuildChat {
  const hub = env.BUILDER;
  if (!hub) throw new BuildError(503, "The builder is not available on this deployment");
  return new BuildChat(env, hub.entry(jobScopeOf(env)));
}

export class BuildChat {
  readonly #env: BuilderEnv;
  readonly #entry: BuildEntry;
  readonly #messages: BuildMessages;

  constructor(env: BuilderEnv, entry: BuildEntry) {
    this.#env = env;
    this.#entry = entry;
    this.#messages = new BuildMessages(env.DB);
  }

  get #db(): CrmDb {
    return this.#env.DB;
  }

  /** Where the builder stands this month against the business's allowance (`build.usage`). */
  async #usage(db: CrmDb): Promise<BuildUsage> {
    const ai = aiContextFor(this.#env, db);
    const role = await buildRoleOf({ db: db.query, aiEnv: ai.aiEnv, models: ai.models });
    return readBuildUsage(db.query, role, buildMonthlyLimit(ai.aiEnv));
  }

  /** The 80% notice, when this month's has not been given yet; recorded as given. */
  async #nearlyNotice(usage: BuildUsage | null): Promise<string | null> {
    if (usage?.state !== "nearly") return null;
    const said = await this.#db.query
      .insertInto("core_build_notice")
      .values({ month: usage.month, said_at: new Date().toISOString() })
      .onConflict((oc) => oc.column("month").doNothing())
      .returning("month")
      .execute();
    return said.length > 0 ? buildLimitNearlyWords(usage) : null;
  }

  /** The person, when they may build here: an admin (`extensions:manage`) who can sign in. */
  async #builder(userId: string): Promise<ActingUser> {
    // The product's to turn off (ADR 1420): then no one builds here, whoever asks.
    if (!productHasBuild()) throw new BuildError(404, BUILD_OFF_MESSAGE);
    if (aiOff(this.#env)) throw new BuildError(404, AI_OFF_MESSAGE);
    const user = await activeUser(this.#db, userId);
    if (!user) throw new BuildError(403, "This account cannot sign in");
    if (!roleHasPermission(user.role, "extensions:manage")) {
      throw new BuildError(403, "Only the business's owner and admins can build");
    }
    return user;
  }

  // -------------------------------------------------------------------------------------------
  // Reading the chat

  async #state(): Promise<BuildChatState> {
    const running = this.#entry.running;
    const messages = await this.#messages.list({ limit: CHAT_WINDOW });
    const shown = running ? messages.filter((m) => m.turn < running.turn) : messages;
    const firstTurn = shown[0]?.turn ?? 0;
    const rows = await this.#db.query
      .selectFrom("core_build_turn")
      .select([
        "turn",
        "status",
        "error",
        "by_user",
        "by_name",
        "pointed",
        "checklist",
        "finished_at",
      ])
      .where("turn", ">=", firstTurn)
      .orderBy("turn", "asc")
      .execute();
    const turns = new Map(rows.map((t) => [Number(t.turn), t]));
    const items: BuildChatItem[] = transcriptFromThread(shown).map((item) => {
      const turn = turns.get(item.turn);
      if (item.kind === "user" && turn) {
        const pointed = jsonColumn<string[]>(turn.pointed);
        return {
          ...item,
          author: { id: turn.by_user, name: turn.by_name },
          ...(pointed.length ? { pointed } : {}),
        };
      }
      return item;
    });
    // The checklist sits under the last reply of its turn; a failed turn says why.
    for (const [turn, row] of turns) {
      const lines = jsonColumn<ChecklistLine[]>(row.checklist);
      if (!lines.length) continue;
      const at = items.findLastIndex((i) => i.turn === turn && i.kind === "assistant");
      const index = at >= 0 ? at : items.findLastIndex((i) => i.turn === turn);
      const item = items[index];
      if (item) items[index] = { ...item, checklist: lines };
    }
    for (const [turn, t] of turns) {
      if (running?.turn === turn || (t.status !== "error" && t.status !== "running")) continue;
      const at = items.findLastIndex((i) => i.turn <= turn);
      items.splice(at + 1, 0, {
        kind: "error",
        turn,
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
      waiting: this.#entry.waiting.map((w) => ({ by: w.by, text: w.request.text })),
      lastSeq: await this.#messages.lastSeq(),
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
      const usage = await this.#usage(this.#db);
      if (usage.state === "reached") {
        throw new BuildError(429, buildLimitReachedWords(usage));
      }
      if (this.#entry.running) {
        this.#entry.waiting.push({ request, by });
        return { ok: true, stream: null, queued: true };
      }
      const running = await this.#startTurn(request, by);
      return { ok: true, stream: this.#subscribe(running, 0), queued: false };
    } catch (error) {
      if (error instanceof BuildError) {
        return { ok: false, status: error.status, message: error.message };
      }
      throw error;
    }
  }

  /** Resumes the running turn's events after `after` (null when none is running here). */
  async stream(userId: string, after: number): Promise<ReadableStream<Uint8Array> | null> {
    await this.#builder(userId);
    const running = this.#entry.running;
    return running ? this.#subscribe(running, after) : null;
  }

  /** Stops the running turn after its current step. */
  async stop(userId: string): Promise<boolean> {
    await this.#builder(userId);
    if (!this.#entry.running) return false;
    this.#entry.running.abort.abort();
    return true;
  }

  async #nextTurn(): Promise<number> {
    const row = await this.#db.query
      .selectFrom("core_build_turn")
      .select((eb) => eb.fn.max("turn").as("turn"))
      .executeTakeFirst();
    return Math.max(await this.#messages.lastTurn(), Number(row?.turn ?? 0)) + 1;
  }

  async #startTurn(
    request: BuildTurnRequest,
    by: { id: string; name: string },
  ): Promise<BuildRunningTurn> {
    const entry = this.#entry;
    const lock = await tryThreadLock(this.#db, BUILDER_NAME);
    if (!lock) {
      throw new BuildError(409, "The builder is answering another message. Try again shortly.");
    }
    let running: BuildRunningTurn;
    try {
      const turn = await this.#nextTurn();
      const now = new Date().toISOString();
      const [user] = await this.#messages.append([
        {
          turn,
          role: "user",
          via: "text",
          parts: [{ type: "text", text: request.text }],
          createdAt: now,
        },
      ]);
      await this.#db.query
        .insertInto("core_build_turn")
        .values({
          turn,
          status: "running",
          by_user: by.id,
          by_name: by.name,
          pointed: JSON.stringify((request.pointed ?? []).map((p) => p.label)),
          started_at: now,
        })
        .execute();
      running = {
        turn,
        userSeq: user?.seq ?? 0,
        by,
        events: [],
        listeners: new Set(),
        abort: new AbortController(),
        done: Promise.resolve(),
        checklist: [],
      };
      entry.running = running;
      this.#emit({ type: "turn-start", turn, text: request.text, at: now });
    } catch (error) {
      await lock.release();
      throw error;
    }
    running.done = this.#run(request, running, lock).then(() => this.#next());
    processHeld().waitUntil(running.done);
    return running;
  }

  async #run(request: BuildTurnRequest, running: BuildRunningTurn, lock: HeldLock) {
    try {
      await runInClientEnv(this.#env as unknown as Env, () => this.#turn(request, running));
    } finally {
      if (this.#entry.running === running) this.#entry.running = null;
      await lock.release();
    }
  }

  /**
   * The next waiting message, once the running turn has finished. It runs on the business's
   * environment as it is now, not as it was when it was sent: AI may have been turned off since
   * (ADR 1800), and its turn then ends with that refusal. A business no longer served loses its
   * waiting messages, as a restart does.
   */
  async #next() {
    if (!this.#entry.waiting.length) return;
    try {
      const current = this.#env.BUILDER?.current;
      const env = current ? await current(jobScopeOf(this.#env)) : this.#env;
      // A message sent meanwhile may have started: the waiting one follows it.
      if (this.#entry.running) return;
      if (!env) {
        this.#entry.waiting.length = 0;
        return;
      }
      const next = this.#entry.waiting.shift();
      if (!next) return;
      try {
        await new BuildChat(env as BuilderEnv, this.#entry).#startTurn(next.request, next.by);
      } catch (error) {
        // A message sent meanwhile took the chat first: this one keeps its place behind it.
        if (error instanceof BuildError && error.status === 409) this.#entry.waiting.unshift(next);
        throw error;
      }
    } catch (error) {
      console.warn("builder: a waiting message could not start", errorForLog(error));
    }
  }

  #emit(input: AssistantEventInput) {
    const running = this.#entry.running;
    if (!running) return;
    const event = { ...input, seq: running.events.length + 1 } as AssistantEvent;
    running.events.push(event);
    for (const listener of running.listeners) listener(event);
  }

  #subscribe(running: BuildRunningTurn, after: number): ReadableStream<Uint8Array> {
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

  async #turn(request: BuildTurnRequest, running: BuildRunningTurn): Promise<void> {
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
              ...(request.pointed?.length ? [pointedContext(request.pointed as Pointed[])] : []),
            ].join("\n"),
          },
          { kind: "time", text: `The time is ${new Date().toISOString()}.` },
        ];
        const history = await store.list({ beforeSeq: running.userSeq });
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
        await store.replace(running.userSeq, assembled.userMessage.parts);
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
      notice = await this.#nearlyNotice(await this.#usage(db).catch(() => before));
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
    await store.append(newMessages);
    // One line per change, in the order they were recorded.
    const seen = new Set<string>();
    const checklist = running.checklist.filter((line) => {
      if (seen.has(line.change)) return false;
      seen.add(line.change);
      return true;
    });
    await db.query
      .updateTable("core_build_turn")
      .set({
        status,
        error,
        checklist: JSON.stringify(checklist),
        finished_at: new Date().toISOString(),
      })
      .where("turn", "=", running.turn)
      .execute();
    this.#emit({ type: "turn-end", status, at: new Date().toISOString() });
  }
}

/** A stored message's words (for tests). */
export function messageWords(parts: MessagePart[]): string {
  return messageText({ parts });
}
