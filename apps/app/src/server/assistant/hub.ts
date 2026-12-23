// The assistant threads of one process (stage 72 step 3, ADR 1310), bound as ASSISTANT: what a
// thread keeps in memory between calls now that the thread itself is rows (thread.ts). Nothing here
// is the thread's truth; a restart (a deploy) loses it, and every window reconnects and reads again.
//
// - **The sockets** each window opened on `/api/assistant/socket`, by client scope and person, and
//   whether the chat is on screen in each (`visible`).
// - **The running turn** of a thread, when this process runs it: its events so far, the readers
//   following it (an SSE response, a spoken reply) and its stop button.
// - **What a thread keeps between turns in this process**: compaction's planner (`kept`).
// - **The person's voice calls** on this process's sockets (`voice`, stage 72 step 6): a voice
//   socket carries a call, not the thread, so it is not among `sockets`.
// - **Notices from the other processes** on `cos_assistant`, heard on the process's one listening
//   connection (src/node/host.ts): "<process> <scope> <person> e <turn> <seq>" says a turn running
//   elsewhere has events up to `seq` in core_assistant_turn_event, which this process reads and
//   forwards to the sockets and readers it holds for that thread; "<process> <scope> <person> f
//   <frame>" is a small frame (unread, deleted, appended, job) for them; "<process> <scope>
//   <person> s" asks the process running the person's turn to stop it. A notice carries ids and
//   counts, never content. A process ignores its own.
//
// No Node types and no database driver here: a socket is `LiveServerSocket` (server/live/upgrade.ts)
// and the reads go through the client's own handle, which the socket or reader brought.
import type { VoiceCalls } from "@composable-os/agent-voice";
import type { AssistantEvent, ThreadServerFrame } from "@composable-os/core";
import { type CrmDb, jsonColumn } from "@composable-os/db";
import type { LiveServerSocket } from "../live/upgrade.ts";

/** The channel the processes tell each other about threads on. */
export const THREAD_CHANNEL = "cos_assistant";

/** A window's socket on a thread. */
export interface ThreadSocket {
  readonly socket: LiveServerSocket;
  /** Whether the chat is on screen on this device: replies then arrive already seen. */
  visible: boolean;
  /** The running turn's events this window already has (from the state it was sent). */
  after: { turn: number; seq: number } | null;
  send(frame: ThreadServerFrame): void;
}

/** A turn this process is running. */
export interface RunningTurn {
  turn: number;
  userSeq: number;
  events: AssistantEvent[];
  listeners: Set<(event: AssistantEvent) => void>;
  abort: AbortController;
  done: Promise<void>;
}

/** One thread as this process holds it. */
export interface ThreadEntry {
  readonly scope: string;
  readonly userId: string;
  readonly sockets: Set<ThreadSocket>;
  /** Readers of a turn running in another process (an SSE resume). */
  readonly followers: Set<(event: AssistantEvent) => void>;
  running: RunningTurn | null;
  /** Erases that arrived while this process ran a turn: applied before its messages are stored. */
  scrubs: unknown[];
  /** What the thread keeps between calls in this process (compaction's planner). */
  readonly kept: Map<string, unknown>;
  /** The person's voice calls held by this process (made at the first). */
  voice: VoiceCalls | null;
  /** The client's handle a socket or reader brought: what a notice's events are read with. */
  db: CrmDb | null;
  /** How far a turn running elsewhere has been forwarded here. */
  remote: { turn: number; seq: number; reading: boolean; again: boolean } | null;
}

/**
 * A scope's environment as the registry has it now, or null while it is not served. What outlives
 * its request (an open socket, a waiting message) asks it, because the environment it was made
 * with keeps the settings of that moment (ADR 1800).
 */
export type CurrentEnvironment = (scope: string) => Promise<object | null>;

export interface AssistantHub {
  /** This process's name in notices. */
  readonly id: string;
  /** Given by the host (src/node/host.ts); absent, a scope's environment never changes. */
  readonly current?: CurrentEnvironment | undefined;
  /** The thread, as this process holds it (made on first use). */
  entry(scope: string, userId: string): ThreadEntry;
  /** A window's socket for the thread; forgotten when it closes. */
  attach(scope: string, userId: string, socket: LiveServerSocket, db: CrmDb): ThreadSocket;
  /** Follows a turn running in another process: each of its events, until it ends. */
  follow(
    scope: string,
    userId: string,
    db: CrmDb,
    listener: (event: AssistantEvent) => void,
  ): () => void;
  /** A frame to the thread's sockets in this process. */
  broadcast(scope: string, userId: string, frame: ThreadServerFrame): void;
  /** Whether the chat is on screen in any of this process's windows of the thread. */
  watching(scope: string, userId: string): boolean;
  /** A notice heard on THREAD_CHANNEL. Never throws. */
  notice(payload: string): void;
  /** The payload of a notice from this process. */
  payload(scope: string, userId: string, body: string): string;
  /** Sockets open now (tests). */
  size(): number;
  /** Closes every socket (the process is going away, or the listening connection was cut). */
  closeAll(code?: number, reason?: string): void;
}

/** Close codes: the process going away (the app reconnects to the next and reads again). */
export const THREAD_CLOSE = { restart: 1012, refused: 4004 } as const;

const key = (scope: string, userId: string) => `${scope}\u0000${userId}`;

/** A frame other processes may be told of: ids and counts only. */
function shareable(frame: ThreadServerFrame): boolean {
  return (
    frame.type === "unread" ||
    frame.type === "deleted" ||
    frame.type === "appended" ||
    frame.type === "job"
  );
}

export { shareable as shareableFrame };

/** The process's threads. */
export function createAssistantHub(
  options: { id?: string; current?: CurrentEnvironment } = {},
): AssistantHub {
  const id = options.id ?? `p${Math.random().toString(36).slice(2, 10)}`;
  const entries = new Map<string, ThreadEntry>();

  const entry = (scope: string, userId: string): ThreadEntry => {
    const k = key(scope, userId);
    let found = entries.get(k);
    if (!found) {
      found = {
        scope,
        userId,
        sockets: new Set(),
        followers: new Set(),
        running: null,
        scrubs: [],
        kept: new Map(),
        voice: null,
        db: null,
        remote: null,
      };
      entries.set(k, found);
    }
    return found;
  };

  const broadcast = (scope: string, userId: string, frame: ThreadServerFrame) => {
    const found = entries.get(key(scope, userId));
    if (!found) return;
    for (const socket of found.sockets) socket.send(frame);
  };

  /** A turn running in another process has events to `seq`: read them and pass them on. */
  const readRemote = async (found: ThreadEntry, turn: number) => {
    const db = found.db;
    if (!db || found.running) return;
    if (!found.remote || found.remote.turn !== turn) {
      found.remote = { turn, seq: 0, reading: false, again: false };
    }
    const remote = found.remote;
    if (remote.reading) {
      remote.again = true;
      return;
    }
    remote.reading = true;
    try {
      do {
        remote.again = false;
        const rows = await db.query
          .selectFrom("core_assistant_turn_event")
          .select(["seq", "event"])
          .where("user_id", "=", found.userId)
          .where("turn", "=", turn)
          .where("seq", ">", remote.seq)
          .orderBy("seq", "asc")
          .execute();
        for (const row of rows) {
          const event = jsonColumn<AssistantEvent>(row.event);
          remote.seq = Math.max(remote.seq, Number(row.seq));
          for (const socket of found.sockets) {
            const had = socket.after;
            if (had && had.turn === turn && event.seq <= had.seq) continue;
            socket.send({ type: "event", event });
          }
          for (const follower of [...found.followers]) follower(event);
        }
      } while (remote.again);
    } finally {
      remote.reading = false;
    }
  };

  return {
    id,
    current: options.current,
    entry,
    attach(scope, userId, socket, db) {
      const found = entry(scope, userId);
      found.db = db;
      const held: ThreadSocket = {
        socket,
        visible: false,
        after: null,
        send(frame) {
          try {
            socket.send(JSON.stringify(frame));
          } catch {
            // The socket closed under us; it reconnects and syncs.
          }
        },
      };
      found.sockets.add(held);
      socket.onClose(() => found.sockets.delete(held));
      return held;
    },
    follow(scope, userId, db, listener) {
      const found = entry(scope, userId);
      found.db = db;
      found.followers.add(listener);
      return () => found.followers.delete(listener);
    },
    broadcast,
    watching(scope, userId) {
      for (const socket of entries.get(key(scope, userId))?.sockets ?? []) {
        if (socket.visible) return true;
      }
      return false;
    },
    payload(scope, userId, body) {
      return `${id} ${scope} ${userId} ${body}`;
    },
    notice(payload) {
      const [from, scope, userId, kind, ...rest] = payload.split(" ");
      if (!from || from === id || !scope || !userId) return;
      const found = entries.get(key(scope, userId));
      if (kind === "s") {
        found?.running?.abort.abort();
        return;
      }
      if (!found || (!found.sockets.size && !found.followers.size)) return;
      if (kind === "e") {
        const turn = Number(rest[0]);
        if (!Number.isFinite(turn)) return;
        readRemote(found, turn).catch((error: unknown) =>
          console.error("assistant: could not read a turn's events", error),
        );
        return;
      }
      if (kind === "f") {
        try {
          const frame = JSON.parse(rest.join(" ")) as ThreadServerFrame;
          if (shareable(frame)) broadcast(scope, userId, frame);
        } catch {
          // Not ours.
        }
      }
    },
    size() {
      let n = 0;
      for (const found of entries.values()) n += found.sockets.size;
      return n;
    },
    closeAll(code = THREAD_CLOSE.restart, reason = "The host is restarting") {
      for (const found of entries.values()) {
        for (const socket of [...found.sockets]) {
          found.sockets.delete(socket);
          try {
            socket.socket.close(code, reason);
          } catch {
            // Already closing.
          }
        }
      }
    },
  };
}
