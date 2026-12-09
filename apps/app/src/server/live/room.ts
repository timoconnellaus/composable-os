// The live room (stage 83 step 1, ADR 1030): one Durable Object per client, named `live` inside the
// client's namer (`<client>:<proof>:live` on a many-client host), holding the hibernatable sockets
// of everyone watching something of that client: the app on phones and tablets, the TV.
//
//   socket opens ─► the first message must be a ticket for this client, within 5 seconds
//   a ticket     ─► its topics are numbered for this socket, in order (1, 2, …): the app numbers
//                   them the same way from the ticket it sent
//   a commit     ─► announce(topics) ─► after 250 ms, every socket holding one gets
//                   {"changed":[n,…]} and nothing else, ever
//
// Before telling a socket anything the room checks its grant still holds: the topic's ticket not
// lapsed, the caller's session not signed out and the device not revoked. A socket that fails is
// closed; the app re-reads, which either renews its tickets or is refused. Pings are answered by
// the runtime without waking the object. Topics live in the object's SQLite storage (a socket's
// attachment holds only its id, its caller and its next number), so hibernation loses nothing.
import { DurableObject } from "cloudflare:workers";
import {
  type LiveCaller,
  liveCallerStands,
  liveTicketKey,
  sameLiveCaller,
  ticketCaller,
  verifyLiveTicket,
} from "@composable-os/core";
import { type CrmDb, createCrmDb } from "@composable-os/db";
import {
  CLIENT_OBJECT,
  ClientDurableObject,
  type ClientObject,
  refreshOnEachCall,
} from "@composable-os/db/client-objects";

/** How long a new socket has to send its first ticket. */
export const LIVE_HELLO_MS = 5_000;
/** Announcements within this window go out as one message per socket. */
export const LIVE_COALESCE_MS = 250;
/** Close codes: a ticket refused or lapsed (re-read and send again), a caller that no longer stands. */
export const LIVE_CLOSE = { ticket: 4401, revoked: 4403, hello: 4408 } as const;

interface LiveRoomEnv {
  DB: CrmDb;
  BETTER_AUTH_SECRET?: string;
  COS_CLIENT_ID?: string;
}

interface Attachment {
  id: string;
  /** When it was accepted, epoch ms. */
  at: number;
  /** Set by its first good ticket. */
  caller: LiveCaller | null;
  /** The next topic number. */
  next: number;
}

export class LiveRoom extends ClientDurableObject(DurableObject<Cloudflare.Env>) {
  #ready = false;
  #pending = new Set<string>();
  /** Each socket's tickets still being taken: the next waits for the last. */
  #inOrder = new Map<WebSocket, Promise<void>>();
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    // Answered by the runtime: a hibernated room is not woken by a keep-alive.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  get #client(): ClientObject<LiveRoomEnv & Record<string, unknown>> {
    return this[CLIENT_OBJECT] as unknown as ClientObject<LiveRoomEnv & Record<string, unknown>>;
  }

  get #env(): LiveRoomEnv {
    return this.#client.env;
  }

  get #sql() {
    if (!this.#ready) {
      const sql = this.ctx.storage.sql;
      sql.exec(`CREATE TABLE IF NOT EXISTS live_topic (
        socket TEXT NOT NULL,
        topic TEXT NOT NULL,
        n INTEGER NOT NULL,
        expires INTEGER NOT NULL,
        PRIMARY KEY (socket, topic)
      )`);
      sql.exec("CREATE INDEX IF NOT EXISTS live_topic_by_topic ON live_topic (topic)");
      this.#ready = true;
    }
    return this.ctx.storage.sql;
  }

  /** A socket: `GET` with `Upgrade: websocket`, from the app's `/api/v1/live` or the desk's `/live`. */
  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server, [id]);
    const attachment: Attachment = { id, at: Date.now(), caller: null, next: 1 };
    server.serializeAttachment(attachment);
    // A socket that never says who it is is closed by the alarm.
    const alarm = await this.ctx.storage.getAlarm();
    const due = Date.now() + LIVE_HELLO_MS;
    if (alarm === null || alarm > due) await this.ctx.storage.setAlarm(due);
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * A ticket: `{"ticket": "…"}`. Anything else closes the socket. A socket's tickets are taken one
   * at a time, in the order they came, so its numbers are the ones the app counted.
   */
  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const before = this.#inOrder.get(ws) ?? Promise.resolve();
    const turn = before.then(() => this.#take(ws, message));
    const settled = turn.catch(() => {});
    this.#inOrder.set(ws, settled);
    try {
      await turn;
    } finally {
      if (this.#inOrder.get(ws) === settled) this.#inOrder.delete(ws);
    }
  }

  async #take(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const attachment = ws.deserializeAttachment() as Attachment | null;
    if (!attachment) return this.#close(ws, LIVE_CLOSE.ticket, "Unknown socket");
    let ticket: unknown;
    try {
      ticket = (JSON.parse(typeof message === "string" ? message : "") as { ticket?: unknown })
        .ticket;
    } catch {
      ticket = undefined;
    }
    const env = this.#env;
    const payload =
      env.BETTER_AUTH_SECRET && typeof ticket === "string"
        ? await verifyLiveTicket(
            await liveTicketKey(env.BETTER_AUTH_SECRET),
            ticket,
            env.COS_CLIENT_ID ?? "",
            Date.now(),
          )
        : null;
    if (!payload) return this.#close(ws, LIVE_CLOSE.ticket, "Ticket refused: read again");
    const caller = ticketCaller(payload);
    // One socket holds one caller's tickets.
    if (attachment.caller && !sameLiveCaller(attachment.caller, caller)) {
      return this.#close(ws, LIVE_CLOSE.ticket, "Ticket refused: another caller's");
    }
    if (!(await this.#stands(caller))) {
      return this.#close(ws, LIVE_CLOSE.revoked, "Signed out or revoked");
    }
    let next = attachment.next;
    for (const topic of payload.t) {
      const row = this.#sql
        .exec<{ n: number }>(
          "SELECT n FROM live_topic WHERE socket = ? AND topic = ?",
          attachment.id,
          topic,
        )
        .toArray()[0];
      if (row) {
        this.#sql.exec(
          "UPDATE live_topic SET expires = max(expires, ?) WHERE socket = ? AND topic = ?",
          payload.e,
          attachment.id,
          topic,
        );
      } else {
        this.#sql.exec(
          "INSERT INTO live_topic (socket, topic, n, expires) VALUES (?, ?, ?, ?)",
          attachment.id,
          topic,
          next,
          payload.e,
        );
        next += 1;
      }
    }
    ws.serializeAttachment({ ...attachment, caller, next } satisfies Attachment);
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.#forget(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.#forget(ws);
  }

  /** Closes the sockets that did not send a ticket in time. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    let waiting = Number.POSITIVE_INFINITY;
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment() as Attachment | null;
      if (!attachment || attachment.caller) continue;
      const due = attachment.at + LIVE_HELLO_MS;
      if (due <= now) this.#close(ws, LIVE_CLOSE.hello, "No ticket in time");
      else waiting = Math.min(waiting, due);
    }
    if (Number.isFinite(waiting)) await this.ctx.storage.setAlarm(waiting);
  }

  /**
   * What a commit changed (cos-app's post-commit hook and the runner's queued messages): told to
   * every socket holding one of these topics, coalesced over 250 ms. Never throws at the caller.
   */
  async announce(topics: readonly string[]): Promise<void> {
    for (const topic of topics) if (typeof topic === "string") this.#pending.add(topic);
    if (this.#timer || !this.#pending.size) return;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.#flush().catch((error: unknown) => console.error("live room flush failed", error));
    }, LIVE_COALESCE_MS);
  }

  async #flush(): Promise<void> {
    const topics = [...this.#pending];
    this.#pending.clear();
    if (!topics.length) return;
    const now = Date.now();
    // Each socket's numbers for the changed topics, and whether one of them has lapsed.
    const bySocket = new Map<string, { numbers: number[]; lapsed: boolean }>();
    for (let i = 0; i < topics.length; i += 50) {
      const chunk = topics.slice(i, i + 50);
      const rows = this.#sql
        .exec<{ socket: string; n: number; expires: number }>(
          `SELECT socket, n, expires FROM live_topic WHERE topic IN (${chunk.map(() => "?").join(", ")})`,
          ...chunk,
        )
        .toArray();
      for (const row of rows) {
        const entry = bySocket.get(row.socket) ?? { numbers: [], lapsed: false };
        entry.numbers.push(row.n);
        if (row.expires <= now) entry.lapsed = true;
        bySocket.set(row.socket, entry);
      }
    }
    // Each caller's standing, read once for this message (one read per caller, not per socket).
    const standing = new Map<string, Promise<boolean>>();
    for (const id of bySocket.keys()) {
      const caller = (this.ctx.getWebSockets(id)[0]?.deserializeAttachment() as Attachment | null)
        ?.caller;
      if (caller && !standing.has(callerKey(caller))) {
        standing.set(callerKey(caller), this.#stands(caller));
      }
    }
    for (const [id, entry] of bySocket) {
      const ws = this.ctx.getWebSockets(id)[0];
      if (!ws) {
        // A socket gone without a close (a release restarted the room): its rows go too.
        this.#sql.exec("DELETE FROM live_topic WHERE socket = ?", id);
        continue;
      }
      const attachment = ws.deserializeAttachment() as Attachment | null;
      if (!attachment?.caller) continue;
      if (entry.lapsed) {
        this.#close(ws, LIVE_CLOSE.ticket, "Ticket lapsed: read again");
        continue;
      }
      if (!(await standing.get(callerKey(attachment.caller)))) {
        this.#close(ws, LIVE_CLOSE.revoked, "Signed out or revoked");
        continue;
      }
      try {
        ws.send(JSON.stringify({ changed: [...new Set(entry.numbers)].sort((a, b) => a - b) }));
      } catch {
        this.#forget(ws);
      }
    }
  }

  /** Whether `caller` still stands, read from the client's database; not standing when unread. */
  async #stands(caller: LiveCaller): Promise<boolean> {
    try {
      return await liveCallerStands(createCrmDb(this.#env.DB).query, caller);
    } catch (error) {
      console.error("live room could not read a caller's standing", error);
      return false;
    }
  }

  /** Closes a socket the room refuses; its topics go at once, before the runtime's close event. */
  #close(ws: WebSocket, code: number, reason: string): void {
    this.#forget(ws);
    try {
      ws.close(code, reason);
    } catch {
      // Already closing.
    }
  }

  #forget(ws: WebSocket): void {
    const attachment = ws.deserializeAttachment() as Attachment | null;
    if (attachment) this.#sql.exec("DELETE FROM live_topic WHERE socket = ?", attachment.id);
  }
}

function callerKey(caller: LiveCaller): string {
  return `${caller.kind}:${caller.id}:${caller.session ?? ""}`;
}

refreshOnEachCall(LiveRoom);
