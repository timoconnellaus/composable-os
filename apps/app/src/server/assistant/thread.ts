// The person's one assistant thread (ADR 0340) on the Node host (stage 72 step 3, ADR 1310): rows
// in the client's schema, in place of the AssistantAgent Durable Object. The messages are
// core_assistant_message (agent-core's store over Postgres, migration 1780); the turns, the
// thread's small values and a running turn's events are migration 1782's tables.
//
// - **One writer per thread** is the thread's advisory lock (lock.ts), held by the web process
//   that took the message for the length of the turn. A second message while it runs is refused
//   with the same 409 as before. A process that dies drops the lock; its turn stays `running` in
//   the table and shows as interrupted.
// - **The turn runs in that process.** Its events go at once to the sockets this process holds
//   for the person (hub.ts), and every 50 ms (and when it ends) into core_assistant_turn_event
//   with a notice on `cos_assistant`, so a window held by another web process sees them and a
//   reload resumes from them (stage 72 step 1's spike). The rows go soon after the turn ends.
// - **Readers** are the same as before: the browser's WebSocket at /api/assistant/socket (same
//   frames), and the HTTP turn route and `/thread/stream?after=N` as server-sent events.
// - **Compaction's idle wake-up** is a one-off wake-up on the client's queue (`assistant-idle`,
//   keyed by the person), which the worker process runs (src/node/worker.ts).
// - **Posts outside a turn** (an agent's report, a routine's message, a card) wait for the
//   thread's lock, wherever the turn runs.
//
// A turn is assembled as agent-core says (ADR 0341): the instructions and tools are the cached
// prefix, and the page context and the time ride in the tail of the new user message, which is
// then kept with it. The tools are an in-process MCP client of our own server acting as actor
// `assistant` for the owner (ADR 0200), with the thread id as its MCP session. Reasoning is kept
// and replayed (ADR 0201). Writes to the database's records go only through operations: the
// turn's tool calls, `thread.open` once, and one `thread.finishTurn` per turn.
//
// Voice (ADR 0349, stage 72 step 6): a socket at the same path with `?call=talk` or `?call=dictation`
// carries a call, not the thread. The web process holds it (agent-voice's `VoiceCalls`, one set per
// person in this process's hub), relays its audio to the speech providers, and a spoken message is
// a turn like any other, in this thread, through the same tools and approvals.
import { type A2uiPart, prepareCard } from "@composable-os/agent-a2ui";
import {
  assembleContext,
  attachCards,
  prefixHash as hashPrefix,
  type MessagePart,
  type MessageVia,
  messagesFromResponse,
  messageText,
  readableText,
  runTurn,
  type StepUsage,
  type TailBlock,
  type ThreadMessage,
  unreadCount,
} from "@composable-os/agent-core";
import {
  type CallKind,
  callKindOf,
  type Playout,
  type SpeechMode,
  type SpeechUsage,
  type VoiceCallPlan,
  VoiceCalls,
  type VoiceFacts,
  type VoiceHost,
  type VoiceSocket,
} from "@composable-os/agent-voice";
import { splitSpoken } from "@composable-os/agent-voice/text";
import {
  type ActingUser,
  type AssistantContext,
  type AssistantEvent,
  type AssistantEventInput,
  type AssistantResultExtras,
  type AssistantThreadState,
  type AssistantThreadStore,
  type AssistantTool,
  aiOff,
  assistantContextSchema,
  assistantInstructions,
  assistantTail,
  type CacheEstimate,
  type CacheReview,
  type ChatModel,
  type ConversationScrub,
  conversationRefs,
  describeAssistantResult,
  EMPTY_THREAD_MEMORY,
  errorForLog,
  firstChatTail,
  foldPendingLines,
  type InvocationContext,
  invokeByName,
  loadCacheRails,
  loadGeneralSettings,
  memoryForTurn,
  memorySaveOf,
  orchestratorHint,
  PostgresMessageStore,
  parseFloor,
  personsWordsInThread,
  productHasBuild,
  type RateLimitBinding,
  RateLimitedError,
  type RoutineDelivered,
  type RoutineDelivery,
  rateLimit,
  redactorForEnv,
  routineRunOf,
  scrubParts,
  scrubPattern,
  scrubText,
  scrubValue,
  spokenTail,
  type ThreadClientFrame,
  type ThreadMemoryState,
  type ThreadSearchHit,
  type ThreadServerFrame,
  type TranscriptItem,
  transcriptFromThread,
  withCardText,
  withSavedLines,
} from "@composable-os/core";
import { processHeld } from "@composable-os/core/held";
import { cancelWakeUp, type JobKind, setWakeUp } from "@composable-os/core/queue";
import { type CrmDb, jsonColumn } from "@composable-os/db";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { notifyStatement } from "@composable-os/db/notify";
import "./routine-agents.ts";
import { activeUser } from "../acting-user.ts";
import { aiContextFor } from "../ai.ts";
import { approvalExpiryDays } from "../approval-expiry.ts";
import { blobStoreFor, integrationRuntimeFor } from "../integrations.ts";
import type { LiveServerSocket } from "../live/upgrade.ts";
import type { McpCaller } from "../mcp/tools.ts";
import { mediaStoreFor } from "../media.ts";
import {
  agentJobsFor,
  automationWiring,
  ensureShippedExtensions,
  extensionHostFor,
  type OperationsEnv,
} from "../operations.ts";
import { runInClientEnv } from "../request-env.ts";
import {
  COMPACTION_ROLE,
  type FinishedTurn,
  type PlanModel,
  type SummaryRequest,
  ThreadCompaction,
} from "./compaction.ts";
import {
  type AssistantHub,
  type RunningTurn,
  shareableFrame,
  THREAD_CHANNEL,
  THREAD_CLOSE,
  type ThreadEntry,
  type ThreadSocket,
} from "./hub.ts";
import { ASSISTANT_IDLE } from "./job-kind.ts";
import { type HeldLock, threadLockHeld, tryThreadLock, waitThreadLock } from "./lock.ts";
import { type AssistantMcp, connectAssistantMcp } from "./mcp-client.ts";
import { deliverRoutineMessage } from "./routines.ts";
import { recordSpeechUsage, voiceCallPlan } from "./voice.ts";

export interface AssistantEnv extends OperationsEnv {
  /** Assistant changes count against the same per-minute write budget as MCP (ADR 0091). */
  MCP_WRITE_RATE_LIMIT?: RateLimitBinding;
  /** The process's threads (hub.ts): sockets, running turns. Absent where the assistant is off. */
  ASSISTANT?: AssistantHub;
}

/** What an agent leaves in the chat when it finishes. */
export interface FinishedJob {
  jobId: string;
  title: string;
  state: string;
  text: string;
  changeSetId: string | null;
  toReview: number;
}

export interface TurnRequest {
  text: string;
  context?: AssistantContext | undefined;
  /** How the message came: typed unless it says otherwise. */
  via?: MessageVia | undefined;
  /** A spoken turn: how the reply will be spoken (ADR 0349). */
  spoken?: SpeechMode | undefined;
}

/** A refusal comes back as a value, as it did over RPC. */
export type TurnStart =
  | { ok: true; stream: ReadableStream<Uint8Array>; threadId: string | null }
  | { ok: false; status: number; message: string };

export class ThreadError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Messages shown per window of the thread ("Show earlier messages" loads the next). */
export const THREAD_WINDOW = 200;

/** Model steps in a routine's short turn: a few reads, then the message. */
const ROUTINE_TURN_STEPS = 8;

/** Newest messages searched for the person's own words (they are cut to 4,000 characters anyway). */
const PERSONS_WORDS_WINDOW = 200;

/** A running turn's events go to the table this often (stage 72 step 1: about 45 ms at the median). */
export const EVENT_FLUSH_MS = 50;

/** A finished turn's event rows are kept this long, for a reader still catching up, then deleted. */
export const EVENT_KEEP_MS = 10_000;

/** How long a post outside a turn waits for the thread's lock. */
const POST_WAIT_MS = 5 * 60_000;
/** How long a message waits for a card being stored before it is refused as busy. */
const POST_HOLD_MS = 10_000;

const encoder = new TextEncoder();

function sseFrame(event: AssistantEvent): Uint8Array {
  return encoder.encode(
    `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
  );
}

/** An SSE stream of events after `after`, then each new one until the turn ends. */
function eventStream(
  past: readonly AssistantEvent[],
  after: number,
  follow: (listener: (event: AssistantEvent) => void) => () => void,
): ReadableStream<Uint8Array> {
  let stop: (() => void) | null = null;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let last = after;
      const send = (event: AssistantEvent) => {
        if (closed || event.seq <= last) return;
        last = event.seq;
        try {
          controller.enqueue(sseFrame(event));
        } catch {
          closed = true;
        }
        if (event.type === "turn-end") {
          closed = true;
          stop?.();
          try {
            controller.close();
          } catch {
            // already closed by the reader
          }
        }
      };
      for (const event of past) send(event);
      if (!closed) stop = follow(send);
    },
    cancel() {
      stop?.();
    },
  });
}

/** The thread's lock name. */
const lockName = (userId: string) => `assistant:${userId}`;

/** The person's thread in the client `env` is for. */
export function assistantThread(env: AssistantEnv, userId: string): AssistantThread {
  const hub = env.ASSISTANT;
  if (!hub) throw new ThreadError(503, "The assistant is not available on this deployment");
  return new AssistantThread(env, hub, userId);
}

/** Pending event rows of a turn this process runs, and the write in flight. */
interface Outbox {
  events: AssistantEvent[];
  timer: ReturnType<typeof setTimeout> | null;
  writing: Promise<void>;
}

const outboxes = new WeakMap<RunningTurn, Outbox>();
/** Each running turn's hold on its thread, let go once its rows are written. */
const holds = new WeakMap<RunningTurn, HeldLock>();

export class AssistantThread {
  readonly #env: AssistantEnv;
  readonly #hub: AssistantHub;
  readonly #userId: string;
  readonly #scope: string;
  readonly #store: PostgresMessageStore;

  constructor(env: AssistantEnv, hub: AssistantHub, userId: string) {
    this.#env = env;
    this.#hub = hub;
    this.#userId = userId;
    this.#scope = jobScopeOf(env);
    this.#store = new PostgresMessageStore(env.DB, userId);
  }

  get #db(): CrmDb {
    return this.#env.DB;
  }

  get #entry(): ThreadEntry {
    return this.#hub.entry(this.#scope, this.#userId);
  }

  // -------------------------------------------------------------------------------------------
  // The thread's small values (core_assistant_meta)

  async #meta(key: string): Promise<string | null> {
    const row = await this.#db.query
      .selectFrom("core_assistant_meta")
      .select("value")
      .where("user_id", "=", this.#userId)
      .where("key", "=", key)
      .executeTakeFirst();
    return row?.value ?? null;
  }

  async #setMeta(values: Record<string, string>): Promise<void> {
    const rows = Object.entries(values).map(([key, value]) => ({
      user_id: this.#userId,
      key,
      value,
    }));
    if (!rows.length) return;
    await this.#db.batch([
      this.#db.query
        .insertInto("core_assistant_meta")
        .values(rows)
        .onConflict((oc) =>
          oc.columns(["user_id", "key"]).doUpdateSet((eb) => ({ value: eb.ref("excluded.value") })),
        ),
    ]);
  }

  /** The thread's compaction (ADR 0341): kept in this process between calls, with its timing. */
  get #compaction(): ThreadCompaction {
    const kept = this.#entry.kept;
    kept.set("thread", this);
    // Its calls go through whichever thread asked last: the one it was made with keeps the
    // settings of that moment, and AI may have been turned off or on since (ADR 1790).
    const latest = () => kept.get("thread") as AssistantThread;
    let compaction = kept.get("compaction") as ThreadCompaction | undefined;
    if (!compaction) {
      compaction = new ThreadCompaction({
        meta: (key) => latest().#meta(key),
        setMeta: (values) => latest().#setMeta(values),
        store: this.#store,
        turnRunning: () => latest().#turnRunning(),
        setAlarm: async (at) => {
          await setWakeUp(
            latest().#db,
            {
              kind: ASSISTANT_IDLE.name,
              key: this.#userId,
              at: at.toISOString(),
              payload: { userId: this.#userId },
            },
            { clientId: this.#scope },
          );
          return this.#userId;
        },
        cancelAlarm: (key) => cancelWakeUp(latest().#db, ASSISTANT_IDLE.name, key),
        rails: () => loadCacheRails(latest().#db.query),
        openSummary: () => latest().#openSummary(),
        record: (review) => latest().#recordCacheReview(review),
        foldPendingLines: () => latest().foldPendingLines(),
      });
      kept.set("compaction", compaction);
    }
    return compaction;
  }

  /** A turn runs on the thread: in this process, or one holding its lock elsewhere. */
  async #turnRunning(): Promise<boolean> {
    if (this.#entry.running) return true;
    return threadLockHeld(this.#db, lockName(this.#userId));
  }

  /**
   * Folds pending memory lines into the memory block, just before a compaction commits (ADR 0342):
   * the prefix is being rewritten anyway, so they join the block and leave the tail. If the commit
   * is then abandoned, the only cost is one cache miss: the lines are read live either way.
   */
  async foldPendingLines(): Promise<void> {
    const { state } = await foldPendingLines(
      this.#db.query,
      this.#userId,
      await this.#memoryState(),
    );
    await this.#setMeta({ memory: JSON.stringify(state) });
  }

  /** Compaction's idle wake-up (the worker runs it). */
  async idleAlarm(): Promise<void> {
    await this.#compaction.idleAlarm();
  }

  async #lastSeen(): Promise<number> {
    return Number((await this.#meta("last_seen_seq")) ?? 0);
  }

  async #unread(): Promise<number> {
    const lastSeen = await this.#lastSeen();
    return unreadCount(await this.#store.list({ afterSeq: lastSeen }), lastSeen);
  }

  async #memoryState(): Promise<ThreadMemoryState> {
    const raw = await this.#meta("memory");
    return raw ? (JSON.parse(raw) as ThreadMemoryState) : EMPTY_THREAD_MEMORY;
  }

  // -------------------------------------------------------------------------------------------
  // Telling the windows

  /** To the thread's sockets in this process, and (ids and counts only) to the other processes'. */
  #broadcast(frame: ThreadServerFrame) {
    this.#hub.broadcast(this.#scope, this.#userId, frame);
    if (!shareableFrame(frame)) return;
    this.#db
      .batch([
        notifyStatement(
          THREAD_CHANNEL,
          this.#hub.payload(this.#scope, this.#userId, `f ${JSON.stringify(frame)}`),
        ),
      ])
      .catch((error: unknown) =>
        console.warn("assistant: could not tell the other processes", error),
      );
  }

  // -------------------------------------------------------------------------------------------
  // Reading the thread

  /** The turn running elsewhere (another process holds the lock), with its events so far. */
  async #remoteRunning(): Promise<{ turn: number; events: AssistantEvent[] } | null> {
    if (this.#entry.running) return null;
    const row = await this.#db.query
      .selectFrom("core_assistant_turn")
      .select("turn")
      .where("user_id", "=", this.#userId)
      .where("status", "=", "running")
      .orderBy("turn", "desc")
      .limit(1)
      .executeTakeFirst();
    if (!row) return null;
    if (!(await threadLockHeld(this.#db, lockName(this.#userId)))) return null;
    const turn = Number(row.turn);
    return { turn, events: await this.#storedEvents(turn, 0) };
  }

  async #storedEvents(turn: number, after: number): Promise<AssistantEvent[]> {
    const rows = await this.#db.query
      .selectFrom("core_assistant_turn_event")
      .select("event")
      .where("user_id", "=", this.#userId)
      .where("turn", "=", turn)
      .where("seq", ">", after)
      .orderBy("seq", "asc")
      .execute();
    return rows.map((row) => jsonColumn<AssistantEvent>(row.event));
  }

  async #errorItems(
    firstSeq: number | null,
    runningTurn: number | null,
  ): Promise<TranscriptItem[]> {
    // Only the window's turns, by primary key.
    const firstTurn = firstSeq === null ? 0 : ((await this.#store.get(firstSeq))?.turn ?? 0);
    const turns = await this.#db.query
      .selectFrom("core_assistant_turn")
      .select(["turn", "status", "error", "finished_at"])
      .where("user_id", "=", this.#userId)
      .where("turn", ">=", firstTurn)
      .where("status", "in", ["running", "error"])
      .orderBy("turn", "asc")
      .execute();
    const items: TranscriptItem[] = [];
    for (const t of turns) {
      const turn = Number(t.turn);
      if (runningTurn === turn) continue;
      const message =
        t.status === "running"
          ? "This reply was interrupted. Ask again to continue."
          : (t.error ?? "This reply failed.");
      items.push({
        kind: "error",
        turn,
        message,
        ...(t.finished_at ? { at: t.finished_at } : {}),
      });
    }
    return items;
  }

  /** A window of the thread for the UI, plus the running turn to resume. */
  async threadState(
    options: { beforeSeq?: number | undefined; fromSeq?: number | undefined } = {},
  ): Promise<AssistantThreadState> {
    const store = this.#store;
    const messages =
      options.fromSeq !== undefined
        ? await store.list({ afterSeq: options.fromSeq - 1, limit: THREAD_WINDOW * 4 })
        : await store.list({
            ...(options.beforeSeq !== undefined ? { beforeSeq: options.beforeSeq } : {}),
            limit: THREAD_WINDOW,
          });
    const local = this.#entry.running;
    const running = local
      ? { turn: local.turn, events: [...local.events] }
      : await this.#remoteRunning();
    // While a turn runs, its messages are not shown from storage: the reader replays its events.
    const shown = running ? messages.filter((m) => m.turn < running.turn) : messages;
    const items = transcriptFromThread(shown);
    const firstSeq = messages[0]?.seq ?? null;
    if (options.beforeSeq === undefined) {
      // Failed and interrupted turns show where they happened.
      for (const error of await this.#errorItems(firstSeq, running?.turn ?? null)) {
        const at = items.findLastIndex((i) => i.turn <= error.turn);
        items.splice(at + 1, 0, error);
      }
    }
    return {
      id: await this.#meta("thread_id"),
      items,
      running: running
        ? {
            turn: running.turn,
            lastSeq: running.events.at(-1)?.seq ?? 0,
            events: running.events,
          }
        : null,
      firstSeq,
      hasEarlier:
        firstSeq !== null && (await store.list({ beforeSeq: firstSeq, limit: 1 })).length > 0,
      lastSeq: await store.lastSeq(),
      lastSeenSeq: await this.#lastSeen(),
      unread: await this.#unread(),
    };
  }

  async search(query: string, limit = 20): Promise<ThreadSearchHit[]> {
    return (await this.#store.search(query, limit)).map((h) => ({
      seq: h.seq,
      turn: h.turn,
      role: h.role,
      at: h.createdAt,
      text: h.text,
    }));
  }

  /**
   * Deletes a message: one of the person's, or a whole reply (every assistant and tool message of
   * its turn, so a tool call never loses its result). Gone from the thread, search and what the
   * model sees. `thread.deleteMessage` deletes the memory lines saved from it (ADR 0342).
   */
  async deleteMessage(seq: number): Promise<{ deleted: number[] }> {
    const message = await this.#store.get(seq);
    if (!message || message.deletedAt) return { deleted: [] };
    const running = this.#entry.running ?? (await this.#remoteRunning());
    if (running?.turn === message.turn) {
      throw new ThreadError(409, "Wait for the reply to finish before deleting it.");
    }
    const seqs =
      message.role === "user"
        ? [seq]
        : (await this.#store.turn(message.turn))
            .filter((m) => !m.deletedAt && m.role !== "user")
            .map((m) => m.seq);
    await this.#store.delete(seqs, new Date().toISOString());
    await this.#compaction.deleted(seqs);
    this.#broadcast({ type: "deleted", seqs });
    return { deleted: seqs };
  }

  /** The person has seen the thread up to `seq` (the newest message when absent). */
  async markSeen(seq?: number): Promise<{ unread: number; lastSeenSeq: number }> {
    const target = Math.min(seq ?? Number.MAX_SAFE_INTEGER, await this.#store.lastSeq());
    const lastSeenSeq = Math.max(await this.#lastSeen(), target);
    await this.#setMeta({ last_seen_seq: String(lastSeenSeq) });
    const unread = await this.#unread();
    this.#broadcast({ type: "unread", unread, lastSeenSeq });
    return { unread, lastSeenSeq };
  }

  /** Where compaction stands, for tests and support. No message content but the note. */
  async compactionStatus(): Promise<{ note: string | null; since: number; compacting: boolean }> {
    const compaction = this.#compaction;
    return {
      note: (await compaction.note()) ?? null,
      since: await compaction.since(),
      compacting: compaction.compacting,
    };
  }

  /** The prefix hash each finished turn was sent with (tests check it is stable, ADR 0341). */
  async prefixHashes(): Promise<{ turn: number; prefixHash: string | null }[]> {
    const rows = await this.#db.query
      .selectFrom("core_assistant_turn")
      .select(["turn", "prefix_hash"])
      .where("user_id", "=", this.#userId)
      .orderBy("turn", "asc")
      .execute();
    return rows.map((r) => ({ turn: Number(r.turn), prefixHash: r.prefix_hash }));
  }

  /**
   * Redacts an erased person or organisation from the stored thread (ADR 0019 and ADR 0200
   * amendments): tool calls and results that mention them lose their content, and mentions in
   * text, tail blocks, reasoning, turn errors and a running turn's stored events become
   * "[erased]". Called by `person.erase` / `organisation.erase` for threads the ref index lists,
   * before the erase commits. A running turn's events in this process are redacted too, and its
   * messages are when they are stored.
   */
  async scrub(scrub: ConversationScrub): Promise<{ messages: number }> {
    const pattern = scrubPattern(scrub);
    if (!pattern) return { messages: 0 };
    let changed = 0;
    const store = this.#store;
    for (const message of await store.list({ includeDeleted: false })) {
      // The words a person did not hear are kept with the message, outside its parts.
      if (message.playout?.state === "partly_spoken") {
        const unsaid = scrubText(message.playout.unsaid, pattern);
        if (unsaid !== message.playout.unsaid) {
          await store.setPlayout(message.seq, { state: "partly_spoken", unsaid });
        }
      }
      const parts = scrubParts(message.parts, pattern);
      if (parts === message.parts) continue;
      changed += 1;
      await store.replace(message.seq, parts);
    }
    const errors = await this.#db.query
      .selectFrom("core_assistant_turn")
      .select(["turn", "error"])
      .where("user_id", "=", this.#userId)
      .where("error", "is not", null)
      .execute();
    for (const row of errors) {
      const error = scrubText(row.error ?? "", pattern);
      if (error !== row.error) {
        await this.#db.query
          .updateTable("core_assistant_turn")
          .set({ error })
          .where("user_id", "=", this.#userId)
          .where("turn", "=", Number(row.turn))
          .execute();
      }
    }
    const events = await this.#db.query
      .selectFrom("core_assistant_turn_event")
      .select(["turn", "seq", "event"])
      .where("user_id", "=", this.#userId)
      .execute();
    for (const row of events) {
      const before = JSON.stringify(jsonColumn(row.event));
      const after = JSON.stringify(scrubValue(jsonColumn(row.event), pattern));
      if (after === before) continue;
      await this.#db.query
        .updateTable("core_assistant_turn_event")
        .set({ event: after })
        .where("user_id", "=", this.#userId)
        .where("turn", "=", Number(row.turn))
        .where("seq", "=", Number(row.seq))
        .execute();
    }
    await this.#compaction.scrub(pattern);
    const running = this.#entry.running;
    if (running) {
      this.#entry.scrubs.push(scrub);
      running.events = running.events.map((event) => scrubValue(event, pattern));
    }
    return { messages: changed };
  }

  // -------------------------------------------------------------------------------------------
  // WebSockets: every open sidebar and /assistant page, on any device

  /** A window's socket, which the entry accepted for this person (`?call=`: a voice call). */
  async connect(socket: LiveServerSocket, url: string): Promise<void> {
    const kind = callKindOf(url);
    if (kind) {
      this.#call(socket, kind);
      return;
    }
    const held = this.#hub.attach(this.#scope, this.#userId, socket, this.#db);
    // Messages are taken one at a time, in the order they came.
    let turn = Promise.resolve();
    socket.onMessage((text) => {
      turn = turn
        .then(() => this.#take(held, text))
        .catch((error: unknown) => console.error("assistant: a socket message failed", error));
    });
    this.#sendState(held, await this.threadState(), "replace");
  }

  /** The thread to one window; the running turn's events it holds are not forwarded again. */
  #sendState(held: ThreadSocket, state: AssistantThreadState, mode: "replace" | "prepend") {
    if (state.running) held.after = { turn: state.running.turn, seq: state.running.lastSeq };
    held.send({ type: "state", state, mode });
  }

  async #take(held: ThreadSocket, message: string): Promise<void> {
    let frame: ThreadClientFrame;
    try {
      frame = JSON.parse(message) as ThreadClientFrame;
    } catch {
      return;
    }
    switch (frame.type) {
      case "send": {
        const context = frame.context ? assistantContextSchema.safeParse(frame.context) : null;
        const text = typeof frame.text === "string" ? frame.text.trim().slice(0, 20_000) : "";
        if (!text) return;
        try {
          await this.#startTurn({
            text,
            ...(context?.success ? { context: context.data } : {}),
            ...(frame.dictated === true ? { via: "dictation" as const } : {}),
          });
        } catch (error) {
          held.send({
            type: "error",
            message: error instanceof Error ? error.message : "The assistant failed",
          });
        }
        return;
      }
      case "stop":
        await this.stop();
        return;
      case "sync": {
        const beforeSeq = typeof frame.beforeSeq === "number" ? frame.beforeSeq : undefined;
        const fromSeq = typeof frame.fromSeq === "number" ? frame.fromSeq : undefined;
        this.#sendState(
          held,
          await this.threadState({ beforeSeq, fromSeq }),
          beforeSeq !== undefined ? "prepend" : "replace",
        );
        return;
      }
      case "visible":
        held.visible = frame.visible === true;
        return;
      default:
        return;
    }
  }

  // -------------------------------------------------------------------------------------------
  // Voice (ADR 0349): a call on its own socket. A spoken message is a turn like any other.

  /** A voice socket: the call is held here, its audio relayed to the speech providers. */
  #call(socket: LiveServerSocket, kind: CallKind) {
    const { sendBinary, onBinary } = socket;
    if (!sendBinary || !onBinary) {
      socket.close(THREAD_CLOSE.refused, "This socket cannot carry a call");
      return;
    }
    const calls = threadVoice(this.#env, this.#userId);
    const line: VoiceSocket = {
      id: crypto.randomUUID(),
      send: (text) => socket.send(text),
      sendBinary: (data) => sendBinary.call(socket, data),
    };
    calls.open(line, kind, this.#voiceHost());
    socket.onMessage((text) => calls.message(line, text));
    onBinary.call(socket, (data) => calls.message(line, data));
    socket.onClose(() => calls.close(line));
  }

  /** The hooks a call runs this thread's turns through. */
  #voiceHost(): VoiceHost {
    return {
      planVoiceCall: async (): Promise<VoiceCallPlan | null> =>
        voiceCallPlan(this.#env, await this.#actingUser()),
      startSpokenTurn: (_socket, text, facts, mode) => this.#startSpokenTurn(text, facts, mode),
      stopSpokenTurn: (turn) => {
        const running = this.#entry.running;
        if (running?.turn === turn) running.abort.abort();
      },
      recordPlayout: (turn, playout) => this.#recordPlayout(turn, playout),
      recordVoiceUsage: (_socket, usage: SpeechUsage) =>
        recordSpeechUsage(this.#env, this.#userId, usage),
    };
  }

  async #startSpokenTurn(text: string, facts: VoiceFacts, mode: SpeechMode) {
    // Speaking over a reply that is still being written here ends it.
    const previous = this.#entry.running;
    if (previous) {
      previous.abort.abort();
      await previous.done;
    }
    const context = assistantContextSchema.safeParse(facts.context);
    const running = await this.#startTurn({
      text: text.slice(0, 20_000),
      via: "voice",
      spoken: mode,
      ...(context.success ? { context: context.data } : {}),
    });
    return { turn: running.turn, text: replyText(running) };
  }

  /** What was heard of a turn's reply, kept with it and shown in the open windows. */
  async #recordPlayout(turn: number, playout: Playout) {
    // The reply is stored when its turn ends, which may be just after it was cut off.
    const running = this.#entry.running;
    if (running?.turn === turn) await running.done;
    const reply = (await this.#store.turn(turn)).findLast(
      (m) => m.role === "assistant" && messageText(m).trim(),
    );
    if (!reply) return;
    await this.#store.setPlayout(reply.seq, playout);
    this.#broadcast({ type: "playout", turn, playout });
  }

  /** Is the chat on screen on any of the person's devices (this process's windows)? */
  #anyoneWatching(): boolean {
    return this.#hub.watching(this.#scope, this.#userId);
  }

  // -------------------------------------------------------------------------------------------
  // Turns

  /** Starts a turn and returns its event stream (SSE). Only one turn runs at a time. */
  async startTurn(request: TurnRequest): Promise<TurnStart> {
    try {
      const running = await this.#startTurn(request);
      return {
        ok: true,
        stream: this.#subscribe(running, 0),
        threadId: await this.#meta("thread_id"),
      };
    } catch (error) {
      if (error instanceof ThreadError) {
        return { ok: false, status: error.status, message: error.message };
      }
      throw error;
    }
  }

  /** Resumes the running turn's events after `after` (none when no turn is running). */
  async stream(after: number): Promise<ReadableStream<Uint8Array> | null> {
    const local = this.#entry.running;
    if (local) return this.#subscribe(local, after);
    const remote = await this.#remoteRunning();
    if (!remote) return null;
    // Another process runs it: what it has written, then each notice's events, until it ends.
    return eventStream(remote.events, after, (listener) =>
      this.#hub.follow(this.#scope, this.#userId, this.#db, listener),
    );
  }

  /** Stops the running turn after its current step, in whichever process runs it. */
  async stop(): Promise<boolean> {
    const local = this.#entry.running;
    if (local) {
      local.abort.abort();
      return true;
    }
    if (!(await this.#remoteRunning())) return false;
    await this.#db.batch([
      notifyStatement(THREAD_CHANNEL, this.#hub.payload(this.#scope, this.#userId, "s")),
    ]);
    return true;
  }

  /** The next turn's number: one past the last in the messages or in the turns. */
  async #nextTurn(): Promise<number> {
    const row = await this.#db.query
      .selectFrom("core_assistant_turn")
      .select((eb) => eb.fn.max("turn").as("turn"))
      .where("user_id", "=", this.#userId)
      .executeTakeFirst();
    return Math.max(await this.#store.lastTurn(), Number(row?.turn ?? 0)) + 1;
  }

  /**
   * The thread is held but no turn runs: a card or a routine's message is being stored, which
   * takes a moment. The message waits for it, as it would have in the thread's own object.
   */
  async #afterPost(busy: () => ThreadError): Promise<HeldLock> {
    const last = await this.#db.query
      .selectFrom("core_assistant_turn")
      .select("status")
      .where("user_id", "=", this.#userId)
      .orderBy("turn", "desc")
      .limit(1)
      .executeTakeFirst();
    if (last?.status === "running") throw busy();
    try {
      return await waitThreadLock(this.#db, lockName(this.#userId), POST_HOLD_MS);
    } catch {
      throw busy();
    }
  }

  async #startTurn(request: TurnRequest): Promise<RunningTurn> {
    const entry = this.#entry;
    const busy = () =>
      new ThreadError(409, "A reply is still being written. Wait for it, or stop it.");
    if (entry.running) throw busy();
    const lock =
      (await tryThreadLock(this.#db, lockName(this.#userId))) ?? (await this.#afterPost(busy));
    let running: RunningTurn;
    try {
      if (entry.running) throw busy();
      const store = this.#store;
      const turn = await this.#nextTurn();
      const now = new Date().toISOString();
      // The person's words are kept at once (the tail is added when the turn is assembled).
      const [user] = await store.append([
        {
          turn,
          role: "user",
          via: request.via ?? "text",
          parts: [{ type: "text", text: request.text }],
          createdAt: now,
        },
      ]);
      await this.#db.batch([
        this.#db.query.insertInto("core_assistant_turn").values({
          user_id: this.#userId,
          turn,
          status: "running",
          started_at: now,
        }),
        // An earlier turn's events, if a process died before it deleted them.
        this.#db.query
          .deleteFrom("core_assistant_turn_event")
          .where("user_id", "=", this.#userId)
          .where("turn", "<", turn),
      ]);
      // Sending a message means the person has seen everything before it.
      await this.#setMeta({ last_seen_seq: String(user?.seq ?? (await this.#lastSeen())) });
      running = {
        turn,
        userSeq: user?.seq ?? 0,
        events: [],
        listeners: new Set(),
        abort: new AbortController(),
        done: Promise.resolve(),
      };
      entry.running = running;
      outboxes.set(running, { events: [], timer: null, writing: Promise.resolve() });
      this.#emit(running, {
        type: "turn-start",
        turn,
        text: request.text,
        at: now,
        ...(request.via ? { via: request.via } : {}),
      });
    } catch (error) {
      await lock.release();
      throw error;
    }
    holds.set(running, lock);
    running.done = this.#runTurn(request, running);
    processHeld().waitUntil(running.done);
    return running;
  }

  /** The turn, in its client's scope (stage 66 step 5, ADR 0617), then the thread let go. */
  async #runTurn(request: TurnRequest, running: RunningTurn): Promise<void> {
    try {
      await runInClientEnv(this.#env as unknown as Env, () => this.#turn(request, running));
    } finally {
      await this.#letGo(running);
      await this.#flush(running).catch(() => {});
      this.#forgetEvents(running.turn);
    }
  }

  /**
   * The thread is free again: called once the turn's rows are written, before its last event,
   * so a window that hears `turn-end` can read the stored reply and send the next message.
   */
  async #letGo(running: RunningTurn): Promise<void> {
    const entry = this.#entry;
    if (entry.running === running) entry.running = null;
    const lock = holds.get(running);
    holds.delete(running);
    await lock?.release();
  }

  /** A finished turn's event rows go once a reader still catching up has had them. */
  #forgetEvents(turn: number) {
    const timer = setTimeout(() => {
      this.#db.query
        .deleteFrom("core_assistant_turn_event")
        .where("user_id", "=", this.#userId)
        .where("turn", "=", turn)
        .execute()
        .catch(() => {});
    }, EVENT_KEEP_MS);
    (timer as { unref?: () => void }).unref?.();
  }

  /**
   * Posts a card outside a turn (ADR 0346): a saved producer run by a routine or an app button.
   * It waits for a running turn, is stored with its text fallback, and is indexed for erase.
   */
  async postCard(part: A2uiPart, via: "routine" | "agent" = "routine"): Promise<{ seq: number }> {
    return this.#post([part], via);
  }

  /** An agent moved on: the open chats read its card again (ADR 0344). */
  async jobChanged(jobId: string): Promise<void> {
    this.#broadcast({ type: "job", jobId });
  }

  /**
   * An agent finished (ADR 0344): its report goes in the thread, so the model and the person both
   * see it, with one review of whatever it staged.
   */
  async jobFinished(job: FinishedJob): Promise<void> {
    const parts: MessagePart[] = [{ type: "text", text: job.text }];
    if (job.changeSetId && job.toReview) {
      parts.push(
        prepareCard(
          {
            a2ui: 1,
            root: {
              type: "changeReview",
              changeSetId: job.changeSetId,
              title: job.title,
              text: "These need you. Approve or reject each one, or all of them at once.",
            },
          },
          { source: "host", text: `${job.toReview} changes to review: ${job.title}` },
        ),
      );
    }
    await this.#post(parts, "agent", job.text);
    this.#broadcast({ type: "job", jobId: job.jobId });
  }

  /**
   * A routine's message (ADR 0343), from the runner's Workflow by way of the delivery job, or
   * from Test on My routines. ./routines.ts makes it; here is only what needs the thread.
   */
  async deliverRoutine(delivery: RoutineDelivery): Promise<RoutineDelivered> {
    const user = await this.#actingUser();
    const threadId = await this.#threadId(user);
    // A routine's agent step reads the request's environment (routine-agents.ts): this client's.
    return runInClientEnv(this.#env as unknown as Env, () =>
      deliverRoutineMessage(
        {
          env: this.#env,
          user,
          threadId,
          delivered: async (runId) =>
            (await this.#store.list({ limit: THREAD_WINDOW })).some(
              (m) => routineRunOf(m.parts) === runId,
            ),
          post: (parts) => this.#post(parts),
          write: (prompt) => this.#routineTurn(user, threadId, prompt),
        },
        delivery,
      ),
    );
  }

  /** A short model turn outside the chat: no history, read-only tools, nothing stored here. */
  async #routineTurn(
    user: ActingUser,
    threadId: string,
    text: string,
  ): Promise<{ text: string; cards: A2uiPart[] }> {
    const db = this.#db;
    const ai = aiContextFor(this.#env, db);
    const models = ai.models?.chatModels ? await ai.models.chatModels("assistant.core") : [];
    if (!models.length) throw new ThreadError(503, "AI is not configured for this deployment");
    const mcp = await this.#connectTools(user, threadId, "", undefined, ["records:read"]);
    try {
      const settings = await loadGeneralSettings(db.query);
      const memory = await memoryForTurn(db.query, user.id, { state: await this.#memoryState() });
      const assembled = await assembleContext({
        prefix: {
          instructions: this.#instructions(settings, user, mcp),
          tools: mcp.tools,
          memory: memory.block,
        },
        history: [],
        tail: [
          ...assistantTail({ now: new Date().toISOString(), timezone: settings.timezone }),
          ...memory.tail,
        ],
        text,
        turn: 0,
        via: "routine",
      });
      const cards = new Map<string, A2uiPart>();
      const result = await runTurn<AssistantResultExtras>({
        models,
        system: assembled.system,
        messages: assembled.messages,
        tools: withCardText(mcp.tools),
        emit: (event) => {
          if (event.type === "tool-result" && event.card) cards.set(event.id, event.card);
        },
        describeResult: describeAssistantResult,
        maxSteps: ROUTINE_TURN_STEPS,
      });
      if (result.status !== "done") {
        throw new ThreadError(502, result.error ?? "The message could not be written");
      }
      return { text: result.text, cards: [...cards.values()] };
    } finally {
      await mcp.close();
    }
  }

  /** Stores an assistant message outside a turn, once any running turn has finished. */
  async #post(
    parts: MessagePart[],
    via: MessageVia = "routine",
    preview: string = readableText({ parts }),
  ): Promise<{ seq: number }> {
    const entry = this.#entry;
    while (entry.running) await entry.running.done.catch(() => {});
    const lock = await waitThreadLock(this.#db, lockName(this.#userId), POST_WAIT_MS);
    let seq: number;
    try {
      const store = this.#store;
      const turn = await this.#nextTurn();
      const now = new Date().toISOString();
      const [message] = await store.append([
        { turn, role: "assistant", via, parts, createdAt: now },
      ]);
      await this.#db.query
        .insertInto("core_assistant_turn")
        .values({
          user_id: this.#userId,
          turn,
          status: "done",
          started_at: now,
          finished_at: now,
        })
        .execute();
      seq = message?.seq ?? (await store.lastSeq());
    } finally {
      await lock.release();
    }
    if (this.#anyoneWatching()) {
      await this.#setMeta({ last_seen_seq: String(await this.#store.lastSeq()) });
    }
    const unread = await this.#unread();
    const user = await this.#actingUser();
    await invokeByName(
      "thread.finishTurn",
      {
        id: await this.#threadId(user),
        preview,
        unread,
        refs: await conversationRefs(parts),
      },
      { actor: "human", user, origin: { surface: "ui" }, db: this.#db },
    );
    this.#broadcast({ type: "appended" });
    this.#broadcast({ type: "unread", unread, lastSeenSeq: await this.#lastSeen() });
    return { seq };
  }

  #emit(running: RunningTurn, input: AssistantEventInput) {
    const event = { ...input, seq: running.events.length + 1 } as AssistantEvent;
    running.events.push(event);
    for (const listener of running.listeners) listener(event);
    this.#hub.broadcast(this.#scope, this.#userId, { type: "event", event });
    const outbox = outboxes.get(running);
    if (!outbox) return;
    outbox.events.push(event);
    if (event.type === "turn-end") return;
    outbox.timer ??= setTimeout(() => {
      outbox.timer = null;
      this.#flush(running).catch(() => {});
    }, EVENT_FLUSH_MS);
  }

  /** Writes the turn's waiting events and tells the other processes. One write at a time. */
  #flush(running: RunningTurn): Promise<void> {
    const outbox = outboxes.get(running);
    if (!outbox) return Promise.resolve();
    if (outbox.timer) clearTimeout(outbox.timer);
    outbox.timer = null;
    outbox.writing = outbox.writing.then(async () => {
      const events = outbox.events.splice(0);
      const last = events.at(-1);
      if (!last) return;
      try {
        await this.#db.batch([
          this.#db.query
            .insertInto("core_assistant_turn_event")
            .values(
              events.map((event) => ({
                user_id: this.#userId,
                turn: running.turn,
                seq: event.seq,
                event: JSON.stringify(event),
              })),
            )
            .onConflict((oc) => oc.doNothing()),
          notifyStatement(
            THREAD_CHANNEL,
            this.#hub.payload(this.#scope, this.#userId, `e ${running.turn} ${last.seq}`),
          ),
        ]);
      } catch (error) {
        console.warn("assistant: could not write a turn's events", error);
      }
    });
    return outbox.writing;
  }

  #subscribe(running: RunningTurn, after: number): ReadableStream<Uint8Array> {
    return eventStream(running.events, after, (listener) => {
      running.listeners.add(listener);
      return () => running.listeners.delete(listener);
    });
  }

  async #actingUser(): Promise<ActingUser> {
    const user = await activeUser(this.#db, this.#userId);
    if (!user) throw new ThreadError(403, "This account cannot sign in");
    return user;
  }

  /** The thread's id (ath_…), its database row created the first time through `thread.open`. */
  async #threadId(user: ActingUser): Promise<string> {
    const known = await this.#meta("thread_id");
    if (known) return known;
    const opened = (await invokeByName(
      "thread.open",
      {},
      { actor: "human", user, origin: { surface: "ui" }, db: this.#db },
    )) as { id: string };
    await this.#setMeta({ thread_id: opened.id });
    return opened.id;
  }

  /** This thread, for operations its own turn calls (the model's `thread.search`). */
  #localThreads(): AssistantThreadStore {
    return {
      search: async (_userId, query, limit) => this.search(query, limit),
      deleteMessage: async () => {
        throw new ThreadError(403, "The assistant cannot delete messages");
      },
      markSeen: async () => ({
        unread: await this.#unread(),
        lastSeenSeq: await this.#lastSeen(),
      }),
      postCard: async () => {
        throw new ThreadError(403, "A turn's cards come from its tool results");
      },
      deliverRoutine: async () => {
        throw new ThreadError(403, "The assistant cannot send itself a test");
      },
      scrub: async (_userId, scrub) => {
        await this.scrub(scrub);
      },
    };
  }

  /** The tools, as an in-process MCP client acting as `assistant` for the owner (ADR 0200). */
  async #connectTools(
    user: ActingUser,
    threadId: string,
    personsWords: string,
    assistantTurn?: InvocationContext["assistantTurn"],
    grantedPermissions?: InvocationContext["grantedPermissions"],
    /** A turn's own database handle and AI context, so its AI settings are read once. */
    turn?: { db: CrmDb; ai: ReturnType<typeof aiContextFor> },
  ): Promise<AssistantMcp> {
    const env = this.#env;
    const extensionHost = extensionHostFor(env);
    const integrations = integrationRuntimeFor(env);
    const blobs = blobStoreFor(env);
    // Record files' storage: `file.read`, a review picture on a test environment (ADR 0834).
    const media = mediaStoreFor(env);
    const db = turn?.db ?? env.DB;
    const agentJobs = agentJobsFor(env);
    const context: InvocationContext = {
      ...(integrations ? { integrations } : {}),
      ...(blobs ? { blobs } : {}),
      ...(media ? { media } : {}),
      actor: "assistant",
      user,
      // The thread is the assistant's MCP session: its pending actions group in its change set,
      // and only its reads see them simulated (ADR 0022, ADR 0032).
      origin: { surface: "assistant", sessionId: threadId },
      db,
      floor: parseFloor(env.APPROVAL_FLOOR),
      approvalExpiryDays: approvalExpiryDays(env.APPROVAL_EXPIRY_DAYS),
      ...(extensionHost ? { extensionHost } : {}),
      ...automationWiring(env),
      ...(turn?.ai ?? aiContextFor(env, db)),
      assistantThreads: this.#localThreads(),
      ...(agentJobs ? { agentJobs } : {}),
      personsWords,
      ...(assistantTurn ? { assistantTurn } : {}),
      ...(grantedPermissions ? { grantedPermissions } : {}),
    };
    const caller: McpCaller = {
      context,
      async consumeWrite() {
        const writes = await rateLimit(env.MCP_WRITE_RATE_LIMIT, `assistant:${user.id}`);
        if (!writes.ok) {
          throw new RateLimitedError(
            `Rate limit: too many changes this minute. Retry in ${writes.retryAfterSeconds}s.`,
            { retryAfterSeconds: writes.retryAfterSeconds },
          );
        }
      },
    };
    return connectAssistantMcp(caller);
  }

  #instructions(
    settings: Awaited<ReturnType<typeof loadGeneralSettings>>,
    user: ActingUser,
    mcp: Pick<AssistantMcp, "instructions">,
  ): string {
    return assistantInstructions({
      name: settings.assistantName,
      user: { name: user.name, role: user.role },
      orgName: settings.orgName,
      serverInstructions: mcp.instructions,
      build: productHasBuild(),
    });
  }

  #planModel(model: ChatModel | undefined): PlanModel | null {
    if (!model) return null;
    return {
      provider: model.provider,
      modelId: model.modelId,
      pricing: model.pricing,
      contextTokens: model.contextTokens,
    };
  }

  /** The last turn's prefix rebuilt for a summary call, so it reads the same cache. */
  async #openSummary(): Promise<SummaryRequest> {
    const db = this.#db;
    const user = await this.#actingUser();
    const threadId = await this.#threadId(user);
    const ai = aiContextFor(this.#env, db);
    const models = ai.models?.chatModels ? await ai.models.chatModels(COMPACTION_ROLE) : [];
    if (!models.length) throw new ThreadError(503, "AI is not configured for this deployment");
    const settings = await loadGeneralSettings(db.query);
    const mcp = await this.#connectTools(user, threadId, "");
    const memory = await memoryForTurn(db.query, user.id, { state: await this.#memoryState() });
    const prefix = {
      instructions: this.#instructions(settings, user, mcp),
      tools: mcp.tools as AssistantTool[],
      memory: memory.block,
      note: await this.#compaction.note(),
    };
    const assembled = await assembleContext({
      prefix,
      history: [],
      tail: [],
      text: "",
      turn: 0,
      via: "text",
    });
    return {
      models,
      system: assembled.system,
      tools: mcp.tools,
      prefixHash: await hashPrefix(prefix),
      close: () => mcp.close(),
    };
  }

  /** Review data with no turn to ride on, as the owner. */
  async #recordCacheReview(review: CacheReview): Promise<CacheEstimate | null> {
    const user = await this.#actingUser();
    const out = (await invokeByName("ai.recordCacheReview", review, {
      actor: "human",
      user,
      origin: { surface: "ui" },
      db: this.#db,
    })) as { estimate: CacheEstimate };
    return out.estimate;
  }

  async #turn(request: TurnRequest, running: RunningTurn): Promise<void> {
    const env = this.#env;
    const db = env.DB;
    const store = this.#store;
    const entry = this.#entry;
    let status: "done" | "error" | "stopped" = "error";
    let error: string | null = null;
    let model: string | null = null;
    let preview: string | null = null;
    let prefixHash: string | null = null;
    let prefixChars = 0;
    let since = 0;
    let steps: StepUsage[] = [];
    let planModel: PlanModel | null = null;
    let newMessages: Omit<ThreadMessage, "seq" | "createdAt">[] = [];
    let threadId: string | null = null;
    let turnUser: ActingUser | null = null;
    try {
      const user = await this.#actingUser();
      turnUser = user;
      threadId = await this.#threadId(user);
      await ensureShippedExtensions(env);
      const ai = aiContextFor(env, db);
      const chatModels = ai.models?.chatModels
        ? await ai.models.chatModels("assistant.core")
        : null;
      if (!chatModels?.length) {
        throw new ThreadError(503, "AI is not configured for this deployment (Settings → AI).");
      }
      // The context is what came after the last compaction. Read together: a compaction commits
      // the note and its seq in one write, whenever its summary call returns.
      const compaction = this.#compaction;
      await compaction.turnStarted();
      since = await compaction.since();
      const note = await compaction.note();
      const history = await store.list({ afterSeq: since, beforeSeq: running.userSeq });
      // The person's own turns, by code: what authoring.intent checks an automation against
      // (ADR 0230). The model never writes them; a request it passes is ignored. Compaction does
      // not shorten them.
      const words = await store.list({ beforeSeq: running.userSeq, limit: PERSONS_WORDS_WINDOW });
      const recent = await store.list({ beforeSeq: running.userSeq, limit: 12 });
      const mcp = await this.#connectTools(
        user,
        threadId,
        personsWordsInThread(words, request.text),
        {
          threadId,
          messageSeq: running.userSeq,
          text: request.text,
          via: request.via ?? "text",
          // What a "yes" answers: the last thing the person was told (ADR 0345).
          lastReply: messageText(
            recent.findLast((m) => m.role === "assistant" && messageText(m).trim()) ?? {
              parts: [],
            },
          ).slice(0, 2_000),
        },
        undefined,
        { db, ai },
      );
      try {
        const settings = await loadGeneralSettings(db.query);
        const tail: TailBlock[] = [
          ...assistantTail({
            now: new Date().toISOString(),
            timezone: settings.timezone,
            context: request.context,
          }),
        ];
        // With no history there is no cached prefix to protect, so everything starts in the block.
        const memory = await memoryForTurn(db.query, user.id, {
          state: await this.#memoryState(),
          fold: !history.length,
          record: request.context?.record,
        });
        tail.push(...memory.tail);
        if (request.spoken) tail.push(spokenTail(request.spoken));
        let memoryState = memory.state;
        await this.#setMeta({ memory: JSON.stringify(memoryState) });
        const hint = await orchestratorHint(
          ai.judge,
          request.text,
          request.context?.selection?.ids.length ?? 0,
        );
        if (hint) tail.push(hint);
        if (!recent.length) tail.push(firstChatTail());
        const assembled = await assembleContext({
          prefix: {
            instructions: this.#instructions(settings, user, mcp),
            tools: mcp.tools,
            memory: memory.block,
            note,
          },
          history,
          tail,
          text: request.text,
          turn: running.turn,
          via: request.via ?? "text",
        });
        prefixHash = assembled.prefixHash;
        prefixChars = assembled.system.length + JSON.stringify(assembled.tools).length;
        // The user message is kept exactly as it is sent, tail and all, so history replays byte
        // for byte on the next turn.
        await store.replace(running.userSeq, assembled.userMessage.parts);
        const cards = new Map<string, A2uiPart>();
        const saves: Promise<void>[] = [];
        const result = await runTurn<AssistantResultExtras>({
          models: chatModels,
          system: assembled.system,
          messages: assembled.messages,
          tools: withCardText(mcp.tools),
          emit: (event) => {
            if (event.type === "tool-result" && event.card) cards.set(event.id, event.card);
            this.#emit(running, event as AssistantEventInput);
            const save = event.type === "tool-result" ? memorySaveOf(event.output) : undefined;
            if (save) {
              memoryState = withSavedLines(memoryState, [save.line]);
              saves.push(this.#setMeta({ memory: JSON.stringify(memoryState) }));
            }
          },
          describeResult: describeAssistantResult,
          signal: running.abort.signal,
        });
        await Promise.all(saves);
        newMessages = messagesFromResponse(running.turn, request.via ?? "text", result.response);
        if (request.spoken && result.status === "stopped") {
          newMessages = withCutOffText(newMessages, running);
        }
        newMessages = attachCards(newMessages, cards);
        steps = result.steps;
        planModel = this.#planModel(
          chatModels.find((m) => m.modelId === result.model) ?? chatModels[0],
        );
        status = result.status;
        error = result.error ?? null;
        model = result.model ?? null;
        preview = result.text ? splitSpoken(result.text).shown || result.text : null;
      } finally {
        await mcp.close();
      }
    } catch (caught) {
      // Provider text may carry a key: redacted before it is shown, logged or stored (redact.ts).
      const redact = redactorForEnv(env);
      error = caught instanceof Error ? redact(caught.message) : "The assistant failed";
      if (!(caught instanceof ThreadError)) {
        console.error("assistant turn failed", redact(errorForLog(caught)));
      }
      this.#emit(running, { type: "error", message: error });
    }
    // An erase that arrived during the turn applies to what it is about to store.
    if (entry.scrubs.length) {
      for (const scrub of entry.scrubs.splice(0) as ConversationScrub[]) {
        const pattern = scrubPattern(scrub);
        newMessages = newMessages.map((m) => ({ ...m, parts: scrubParts(m.parts, pattern) }));
        const user = await store.get(running.userSeq);
        if (user) {
          const parts = scrubParts(user.parts, pattern);
          if (parts !== user.parts) await store.replace(user.seq, parts);
        }
        error = error === null ? null : scrubText(error, pattern);
        preview = preview === null ? null : scrubText(preview, pattern);
      }
    }
    // The turn's messages, then its status: a process that dies between them leaves the turn
    // `running`, which shows as interrupted under the reply it stored.
    const stored = await store.append(newMessages);
    await this.#db.query
      .updateTable("core_assistant_turn")
      .set({
        status,
        error,
        model,
        prefix_hash: prefixHash,
        finished_at: new Date().toISOString(),
      })
      .where("user_id", "=", this.#userId)
      .where("turn", "=", running.turn)
      .execute();
    // A reply that arrives while the chat is on screen somewhere is already seen.
    if (this.#anyoneWatching()) {
      await this.#setMeta({ last_seen_seq: String(await store.lastSeq()) });
    }
    const unread = await this.#unread();
    const finished: FinishedTurn | null =
      prefixHash && planModel
        ? { steps, prefixHash, prefixChars, model: planModel, since, now: Date.now() }
        : null;
    let cache: CacheReview | null = null;
    if (finished) {
      try {
        cache = await this.#compaction.finishTurn(finished);
      } catch (caught) {
        console.warn("assistant: could not plan compaction", caught);
      }
    }
    // The bookkeeping row (the database): once per turn, through an operation, as the owner. It
    // also indexes the records and emails the turn referenced, so an erase can find this thread,
    // and carries the turn's compaction review data.
    if (threadId && turnUser) {
      try {
        const user = turnUser;
        const turnMessages = [await store.get(running.userSeq), ...stored].filter(
          (m): m is ThreadMessage => Boolean(m),
        );
        const refs = await conversationRefs([
          turnMessages.map((m) => m.parts),
          request.context ?? null,
        ]);
        const row = (await invokeByName(
          "thread.finishTurn",
          { id: threadId, preview: preview ?? error, unread, refs, ...(cache ? { cache } : {}) },
          { actor: "human", user, origin: { surface: "ui" }, db },
        )) as { cacheEstimate: CacheEstimate | null };
        await this.#compaction.rememberEstimate(row.cacheEstimate);
      } catch (caught) {
        console.warn("assistant: could not record the turn", caught);
      }
    }
    // The idle alarm is set, or the compaction taken, before the thread is let go: the next
    // message finds either in place.
    const { compaction } = await this.#compaction.afterTurn();
    if (compaction) processHeld().waitUntil(compaction);
    await this.#letGo(running);
    this.#emit(running, { type: "turn-end", status, at: new Date().toISOString() });
    this.#broadcast({ type: "unread", unread, lastSeenSeq: await this.#lastSeen() });
  }
}

/** A spoken turn's reply as it streams: its text deltas, until the turn ends. */
async function* replyText(running: RunningTurn): AsyncGenerator<string> {
  const events = [...running.events];
  let wake: (() => void) | null = null;
  const listener = (event: AssistantEvent) => {
    events.push(event);
    wake?.();
  };
  running.listeners.add(listener);
  try {
    for (;;) {
      const event = events.shift();
      if (!event) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        continue;
      }
      if (event.type === "text") yield event.delta;
      if (event.type === "turn-end") return;
    }
  } finally {
    running.listeners.delete(listener);
  }
}

/**
 * A reply cut off mid-stream leaves no response messages, but the person heard the start of it and
 * the chat showed it: keep the text that streamed, so what was heard can be recorded against it.
 */
function withCutOffText(
  messages: Omit<ThreadMessage, "seq" | "createdAt">[],
  running: RunningTurn,
): Omit<ThreadMessage, "seq" | "createdAt">[] {
  if (messages.some((m) => m.role === "assistant" && messageText(m).trim())) return messages;
  const text = running.events.map((e) => (e.type === "text" ? e.delta : "")).join("");
  if (!text.trim()) return messages;
  return [
    ...messages,
    { turn: running.turn, role: "assistant", via: "voice", parts: [{ type: "text", text }] },
  ];
}

/** The person's voice calls in this process (made at the first); tests set their limits. */
export function threadVoice(env: AssistantEnv, userId: string): VoiceCalls {
  const hub = env.ASSISTANT;
  if (!hub) throw new ThreadError(503, "The assistant is not available on this deployment");
  const entry = hub.entry(jobScopeOf(env), userId);
  entry.voice ??= new VoiceCalls();
  return entry.voice;
}

/** The person's words of a stored message (for previews and tests). */
export { messageText };

/** The idle wake-up's kind, for the worker process: each one asks its thread's planner again. */
export function assistantIdleKind(env: AssistantEnv): JobKind<{ userId: string }> {
  return {
    ...ASSISTANT_IDLE,
    async handle(batch) {
      for (const job of batch.jobs) {
        const userId = job.payload?.userId;
        // With AI off (ADR 1790) there is no summary to make; the next turn's end sets another.
        if (!userId || aiOff(env)) {
          job.ack();
          continue;
        }
        await assistantThread(env, userId).idleAlarm();
        job.ack();
      }
    },
  };
}

/** The assistant threads as operations see them (ADR 0340): `thread.*` and erase reach them here. */
export function assistantThreads(env: AssistantEnv): AssistantThreadStore | undefined {
  if (!env.ASSISTANT) return undefined;
  const thread = (userId: string) => assistantThread(env, userId);
  return {
    search: (userId, query, limit) => thread(userId).search(query, limit),
    deleteMessage: (userId, seq) => thread(userId).deleteMessage(seq),
    markSeen: (userId, seq) => thread(userId).markSeen(seq),
    postCard: (userId, part, via) => thread(userId).postCard(part, via),
    deliverRoutine: (userId, delivery) => thread(userId).deliverRoutine(delivery),
    async scrub(userId, scrub) {
      await thread(userId).scrub(scrub);
    },
  };
}
