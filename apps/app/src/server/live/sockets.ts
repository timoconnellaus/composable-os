// The live sockets of one web process (stage 74, ADR 1310 decisions 16 and 37), in place of stage
// 83's Durable Object room, with the same frames, so the hub, the TV's page and the phone apps do
// not change:
//
//   socket opens ─► the first message must be a ticket for the socket's client, within 5 seconds
//   a ticket     ─► its topics are numbered for this socket, in order (1, 2, …): the app numbers
//                   them the same way from the tickets it sent
//   a notice     ─► "<scope> <topic>" heard on `cos_live` (a write's NOTIFY, from any process):
//                   after 250 ms, every socket of that scope holding one gets {"changed":[n,…]}
//                   and nothing else, ever
//   "ping"       ─► "pong"
//
// Before telling a socket anything it checks the grant still holds, as the room did: the topic's
// ticket not lapsed, and the caller still standing (its session not signed out, its account
// active, its device not revoked), read once per caller per message. A socket that fails is closed;
// the app reads again, which renews its tickets or is refused. Everything is in the process's
// memory: a restart (a deploy) closes every socket, and the hub reconnects and reads again.
import {
  type LiveCaller,
  liveCallerStands,
  liveTicketKey,
  readLiveNotice,
  sameLiveCaller,
  ticketCaller,
  verifyLiveTicket,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import type { LiveServerSocket } from "./upgrade.ts";

/** How long a new socket has to send its first ticket. */
export const LIVE_HELLO_MS = 5_000;
/** Notices within this window go out as one message per socket. */
export const LIVE_COALESCE_MS = 250;
/**
 * Close codes: a ticket refused or lapsed (read again and send again), a caller that no longer
 * stands, no ticket in time, the process going away.
 */
export const LIVE_CLOSE = { ticket: 4401, revoked: 4403, hello: 4408, restart: 1012 } as const;

/** What a socket's client is: its scope (the notices' `jobScopeOf`) and its environment. */
export interface LiveClient {
  scope: string;
  /** The client's environment: its database, and the secret its tickets are signed with. */
  env: { DB: CrmDb; BETTER_AUTH_SECRET?: string; COS_CLIENT_ID?: string };
}

export interface LiveSockets {
  /** A socket the entry accepted for `client`. */
  open(socket: LiveServerSocket, client: LiveClient): void;
  /** A notice's payload, as heard on the channel. Never throws. */
  notice(payload: string): void;
  /** Sockets open now (tests, the process's health). */
  size(): number;
  /** Closes every socket (the process is going away, or the listening connection was cut). */
  closeAll(code?: number, reason?: string): void;
}

export interface LiveSocketsOptions {
  now?: () => number;
  helloMs?: number;
  coalesceMs?: number;
  /** Whether a caller still stands. Default: read from the client's database. */
  stands?: (client: LiveClient, caller: LiveCaller) => Promise<boolean>;
}

interface Held {
  socket: LiveServerSocket;
  client: LiveClient;
  caller: LiveCaller | null;
  /** Topic → its number for this socket and when its last ticket lapses. */
  topics: Map<string, { n: number; expires: number }>;
  next: number;
  /** Its tickets are taken one at a time, in the order they came. */
  turn: Promise<void>;
  hello: ReturnType<typeof setTimeout> | null;
  closed: boolean;
}

async function standsInDatabase(client: LiveClient, caller: LiveCaller): Promise<boolean> {
  return liveCallerStands(client.env.DB.query, caller);
}

/** The process's live sockets. */
export function createLiveSockets(options: LiveSocketsOptions = {}): LiveSockets {
  const now = options.now ?? Date.now;
  const helloMs = options.helloMs ?? LIVE_HELLO_MS;
  const coalesceMs = options.coalesceMs ?? LIVE_COALESCE_MS;
  const standsOf = options.stands ?? standsInDatabase;
  const sockets = new Set<Held>();
  /** Scope → topic → the sockets holding it. */
  const byTopic = new Map<string, Map<string, Set<Held>>>();
  /** Scope → topics heard and not yet told. */
  const pending = new Map<string, Set<string>>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const forget = (held: Held) => {
    if (held.closed) return;
    held.closed = true;
    if (held.hello) clearTimeout(held.hello);
    sockets.delete(held);
    const topics = byTopic.get(held.client.scope);
    if (!topics) return;
    for (const topic of held.topics.keys()) {
      const set = topics.get(topic);
      set?.delete(held);
      if (set && !set.size) topics.delete(topic);
    }
    if (!topics.size) byTopic.delete(held.client.scope);
  };

  const close = (held: Held, code: number, reason: string) => {
    forget(held);
    try {
      held.socket.close(code, reason);
    } catch {
      // Already closing.
    }
  };

  const stands = async (held: Held, caller: LiveCaller): Promise<boolean> => {
    try {
      return await standsOf(held.client, caller);
    } catch (error) {
      console.error("live sockets could not read a caller's standing", error);
      return false;
    }
  };

  const take = async (held: Held, message: string): Promise<void> => {
    if (held.closed) return;
    if (message === "ping") {
      held.socket.send("pong");
      return;
    }
    let ticket: unknown;
    try {
      ticket = (JSON.parse(message) as { ticket?: unknown } | null)?.ticket;
    } catch {
      ticket = undefined;
    }
    const { env } = held.client;
    const payload =
      env.BETTER_AUTH_SECRET && typeof ticket === "string"
        ? await verifyLiveTicket(
            await liveTicketKey(env.BETTER_AUTH_SECRET),
            ticket,
            env.COS_CLIENT_ID ?? "",
            now(),
          )
        : null;
    if (held.closed) return;
    if (!payload) return close(held, LIVE_CLOSE.ticket, "Ticket refused: read again");
    const caller = ticketCaller(payload);
    // One socket holds one caller's tickets.
    if (held.caller && !sameLiveCaller(held.caller, caller)) {
      return close(held, LIVE_CLOSE.ticket, "Ticket refused: another caller's");
    }
    if (!(await stands(held, caller)))
      return close(held, LIVE_CLOSE.revoked, "Signed out or revoked");
    if (held.closed) return;
    held.caller = caller;
    if (held.hello) clearTimeout(held.hello);
    held.hello = null;
    let topics = byTopic.get(held.client.scope);
    if (!topics) {
      topics = new Map();
      byTopic.set(held.client.scope, topics);
    }
    for (const topic of payload.t) {
      const had = held.topics.get(topic);
      if (had) {
        had.expires = Math.max(had.expires, payload.e);
        continue;
      }
      held.topics.set(topic, { n: held.next, expires: payload.e });
      held.next += 1;
      let set = topics.get(topic);
      if (!set) {
        set = new Set();
        topics.set(topic, set);
      }
      set.add(held);
    }
  };

  const flush = async () => {
    const heard = [...pending];
    pending.clear();
    const at = now();
    for (const [scope, changed] of heard) {
      const topics = byTopic.get(scope);
      if (!topics) continue;
      // Each socket's numbers for the changed topics, and whether one of them has lapsed.
      const bySocket = new Map<Held, { numbers: Set<number>; lapsed: boolean }>();
      for (const topic of changed) {
        for (const held of topics.get(topic) ?? []) {
          const mine = held.topics.get(topic);
          if (!mine) continue;
          const entry = bySocket.get(held) ?? { numbers: new Set<number>(), lapsed: false };
          entry.numbers.add(mine.n);
          if (mine.expires <= at) entry.lapsed = true;
          bySocket.set(held, entry);
        }
      }
      // Each caller's standing, read once for this message (once per caller, not per socket).
      const standing = new Map<string, Promise<boolean>>();
      for (const held of bySocket.keys()) {
        if (!held.caller) continue;
        const key = callerKey(held.caller);
        if (!standing.has(key)) standing.set(key, stands(held, held.caller));
      }
      for (const [held, entry] of bySocket) {
        if (held.closed || !held.caller) continue;
        if (entry.lapsed) {
          close(held, LIVE_CLOSE.ticket, "Ticket lapsed: read again");
          continue;
        }
        if (!(await standing.get(callerKey(held.caller)))) {
          close(held, LIVE_CLOSE.revoked, "Signed out or revoked");
          continue;
        }
        if (held.closed) continue;
        try {
          held.socket.send(JSON.stringify({ changed: [...entry.numbers].sort((a, b) => a - b) }));
        } catch {
          forget(held);
        }
      }
    }
  };

  return {
    open(socket, client) {
      const held: Held = {
        socket,
        client,
        caller: null,
        topics: new Map(),
        next: 1,
        turn: Promise.resolve(),
        hello: null,
        closed: false,
      };
      sockets.add(held);
      // A socket that never says who it is is closed.
      held.hello = setTimeout(() => {
        held.hello = null;
        if (!held.caller) close(held, LIVE_CLOSE.hello, "No ticket in time");
      }, helloMs);
      (held.hello as { unref?: () => void }).unref?.();
      socket.onMessage((text) => {
        held.turn = held.turn
          .then(() => take(held, text))
          .catch((error: unknown) => {
            console.error("live sockets could not take a message", error);
            close(held, LIVE_CLOSE.ticket, "Ticket refused: read again");
          });
      });
      socket.onClose(() => forget(held));
    },
    notice(payload) {
      const notice = readLiveNotice(payload);
      if (!notice || !byTopic.get(notice.scope)?.has(notice.topic)) return;
      let set = pending.get(notice.scope);
      if (!set) {
        set = new Set();
        pending.set(notice.scope, set);
      }
      set.add(notice.topic);
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        flush().catch((error: unknown) => console.error("live sockets: a flush failed", error));
      }, coalesceMs);
    },
    size: () => sockets.size,
    closeAll(code = LIVE_CLOSE.restart, reason = "The host is restarting") {
      if (timer) clearTimeout(timer);
      timer = null;
      pending.clear();
      for (const held of [...sockets]) close(held, code, reason);
    },
  };
}

function callerKey(caller: LiveCaller): string {
  return `${caller.kind}:${caller.id}:${caller.session ?? ""}`;
}
