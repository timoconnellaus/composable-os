// The live sockets in the web process (stage 74 step 2, ADR 1310 decisions 16 and 37), in place of
// `LiveRoom`: a socket's first message must be a ticket, its topics are numbered as the hub numbers
// them, a notice for a topic it holds sends `{"changed":[n]}` and nothing else, only to sockets of
// that client holding that topic, and a caller that no longer stands, or a lapsed ticket, gets
// nothing more. Then over a real HTTP server, `ws` and Postgres: the entry takes the socket, a
// NOTIFY from another connection reaches it, and a refused request is answered and closed.
import { createServer, type Server } from "node:http";
import {
  LIVE_CHANNEL,
  type LiveCaller,
  liveNoticePayload,
  liveTicketSigner,
} from "@composable-os/core";
import { createNotices, type Notices } from "@composable-os/db/notices";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { createUpgrader } from "../src/node/upgrade.ts";
import { liveSocket } from "../src/server/live/index.ts";
import {
  createLiveSockets,
  LIVE_CLOSE,
  type LiveClient,
  type LiveSockets,
} from "../src/server/live/sockets.ts";
import type { LiveServerSocket } from "../src/server/live/upgrade.ts";

const SECRET = "fixture-live-secret";
const staff = (id: string): LiveCaller => ({ kind: "staff", id });
const topic = (id: string) => `bookings.booking.class=${id}`;

/** A client of the fleet: its scope and its environment (no database: standing is stood in). */
const client = (scope: string, id = scope): LiveClient => ({
  scope,
  env: { DB: {} as never, BETTER_AUTH_SECRET: SECRET, COS_CLIENT_ID: id },
});

/** A socket the test drives: what it was sent, and how it was closed. */
function fakeSocket() {
  let onMessage: (text: string) => void = () => {};
  let onClose: () => void = () => {};
  const socket = {
    sent: [] as string[],
    closed: null as { code: number; reason: string } | null,
    send(text: string) {
      socket.sent.push(text);
    },
    close(code: number, reason: string) {
      socket.closed = { code, reason };
      onClose();
    },
    onMessage(handler: (text: string) => void) {
      onMessage = handler;
    },
    onClose(handler: () => void) {
      onClose = handler;
    },
    say: (text: string) => onMessage(text),
  };
  return socket satisfies LiveServerSocket;
}

const ticket = async (
  clientId: string,
  caller: LiveCaller,
  topics: string[],
  clock: () => number = Date.now,
) =>
  (await liveTicketSigner({ secret: SECRET, client: clientId, clock }).sign(caller, topics)).ticket;

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe("the live sockets (stage 74)", () => {
  let standing: Set<string>;
  let sockets: LiveSockets;
  let now: number;

  /** How often a caller's standing was answered: a ticket is taken right after its answer. */
  let answered = 0;

  const open = async (on: LiveClient, caller: LiveCaller | null, topics: string[]) => {
    const socket = fakeSocket();
    // Signed before the socket opens, so a slow machine's first signature is not the hello's time.
    const signed = caller
      ? await ticket(on.env.COS_CLIENT_ID ?? "", caller, topics, () => now)
      : null;
    const before = answered;
    sockets.open(socket, on);
    if (signed) {
      socket.say(JSON.stringify({ ticket: signed }));
      // Until it is taken, however long the check takes: a notice before that reaches nobody.
      await vi.waitFor(() => expect(answered > before || socket.closed !== null).toBe(true), {
        interval: 1,
      });
    }
    await tick(5);
    return socket;
  };

  const reset = () => {
    now = Date.now();
    standing = new Set(["staff:ada", "staff:bea", "staff:cal"]);
    sockets = createLiveSockets({
      now: () => now,
      coalesceMs: 20,
      helloMs: 50,
      stands: async (_client, caller) => {
        answered += 1;
        return standing.has(`${caller.kind}:${caller.id}`);
      },
    });
  };

  it("numbers a ticket's topics in order and tells a change by number, never what", async () => {
    reset();
    const gym = client("gym-a");
    const socket = await open(gym, staff("ada"), [topic("c1"), topic("c2"), topic("c3")]);
    sockets.notice(liveNoticePayload("gym-a", topic("c2")));
    await tick(60);
    expect(socket.sent).toEqual([JSON.stringify({ changed: [2] })]);
    expect(socket.closed).toBeNull();
  });

  it("reaches only sockets holding the topic, and only of the notice's client", async () => {
    reset();
    const mine = await open(client("gym-a"), staff("ada"), [topic("monday")]);
    const another = await open(client("gym-a"), staff("bea"), [topic("tuesday")]);
    // Another client of the same fleet, holding a topic of the same name.
    const otherClient = await open(client("gym-b"), staff("cal"), [topic("monday")]);
    sockets.notice(liveNoticePayload("gym-a", topic("monday")));
    await tick(60);
    expect(mine.sent).toEqual([JSON.stringify({ changed: [1] })]);
    expect(another.sent).toEqual([]);
    expect(otherClient.sent).toEqual([]);
  });

  it("a socket's first message must be a valid ticket for its client, in time", async () => {
    reset();
    const nonsense = await open(client("gym-a"), null, []);
    nonsense.say("hello");
    await tick(5);
    expect(nonsense.closed?.code).toBe(LIVE_CLOSE.ticket);

    // Signed for another client: refused.
    const foreign = fakeSocket();
    sockets.open(foreign, client("gym-a"));
    foreign.say(JSON.stringify({ ticket: await ticket("gym-b", staff("ada"), [topic("x")]) }));
    await tick(5);
    expect(foreign.closed?.code).toBe(LIVE_CLOSE.ticket);

    const silent = await open(client("gym-a"), null, []);
    await tick(80);
    expect(silent.closed?.code).toBe(LIVE_CLOSE.hello);
    expect(sockets.size()).toBe(0);
  });

  it("a caller that no longer stands, or a lapsed ticket, hears nothing more", async () => {
    reset();
    const gym = client("gym-a");
    const signedOut = await open(gym, staff("ada"), [topic("c1")]);
    const lapsing = await open(gym, staff("bea"), [topic("c1")]);
    standing.delete("staff:ada");
    now += 11 * 60_000;
    standing.add("staff:bea");
    sockets.notice(liveNoticePayload("gym-a", topic("c1")));
    await tick(60);
    expect(signedOut.sent).toEqual([]);
    expect(signedOut.closed?.code).toBe(LIVE_CLOSE.ticket);
    expect(lapsing.closed?.code).toBe(LIVE_CLOSE.ticket);

    // A deactivated account is refused at its ticket, too.
    reset();
    standing.delete("staff:ada");
    const refused = await open(client("gym-a"), staff("ada"), [topic("c1")]);
    expect(refused.closed?.code).toBe(LIVE_CLOSE.revoked);
  });

  it("a revoked caller is closed at the next notice", async () => {
    reset();
    const socket = await open(client("gym-a"), staff("ada"), [topic("c1")]);
    standing.delete("staff:ada");
    sockets.notice(liveNoticePayload("gym-a", topic("c1")));
    await tick(60);
    expect(socket.sent).toEqual([]);
    expect(socket.closed?.code).toBe(LIVE_CLOSE.revoked);
  });

  it("fifty notices at once are one message per socket", async () => {
    reset();
    const socket = await open(client("gym-a"), staff("ada"), [topic("c1"), topic("c2")]);
    for (let i = 0; i < 50; i++)
      sockets.notice(liveNoticePayload("gym-a", topic(i % 2 ? "c1" : "c2")));
    await tick(60);
    expect(socket.sent).toEqual([JSON.stringify({ changed: [1, 2] })]);
  });

  it("answers a ping, and closes every socket when the process goes", async () => {
    reset();
    const socket = await open(client("gym-a"), staff("ada"), [topic("c1")]);
    socket.say("ping");
    await tick(5);
    expect(socket.sent).toEqual(["pong"]);
    sockets.closeAll();
    expect(socket.closed?.code).toBe(LIVE_CLOSE.restart);
    expect(sockets.size()).toBe(0);
  });
});

describe("a socket in the web process, heard from Postgres (stage 74)", () => {
  const url = process.env.COS_POSTGRES_URL || "postgres://postgres:postgres@127.0.0.1:54329/cos";
  const scope = `single`;
  let server: Server;
  let port: number;
  let sockets: LiveSockets;
  let notices: Notices;
  let sender: Notices;
  let standing = true;
  const env = {
    DB: {} as never,
    BETTER_AUTH_SECRET: SECRET,
    COS_CLIENT_ID: `live${process.pid}${Date.now().toString(36)}`,
    API_ALLOWED_ORIGINS: "https://app.example",
    LIVE_SOCKETS: undefined as LiveSockets | undefined,
  };

  beforeAll(async () => {
    sockets = createLiveSockets({ stands: async () => standing });
    env.LIVE_SOCKETS = sockets;
    notices = createNotices({ connectionString: url });
    await notices.listen(LIVE_CHANNEL, (payload) => sockets.notice(payload));
    sender = createNotices({ connectionString: url });
    // The entry as the host runs it, cut down to the socket's address.
    const upgrader = createUpgrader(
      async (request) =>
        new URL(request.url).pathname === "/api/v1/live"
          ? liveSocket(request, env, "api")
          : new Response("Not found", { status: 404 }),
      { callerAddressHeader: null },
    );
    server = createServer((_req, res) => res.end());
    server.on("upgrade", (req, socket, head) => upgrader.upgrade(req, socket, head));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as { port: number }).port;
  });

  afterAll(async () => {
    sockets.closeAll();
    await notices.close();
    await sender.close();
    await new Promise((resolve) => server.close(resolve));
  });

  /** Opens a socket, sends a ticket for `topics`, and collects what it is sent. */
  const connect = async (topics: string[], headers: Record<string, string> = {}) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/live`, { headers });
    const frames: string[] = [];
    const closed = new Promise<number>((resolve) => ws.on("close", (code) => resolve(code)));
    const refused = new Promise<number>((resolve) =>
      ws.on("unexpected-response", (_req, res) => {
        resolve(res.statusCode ?? 0);
        ws.terminate();
      }),
    );
    ws.on("message", (data) => frames.push(data.toString()));
    ws.on("error", () => {});
    const opened = await Promise.race([
      new Promise<true>((resolve) => ws.on("open", () => resolve(true))),
      refused,
    ]);
    if (opened === true && topics.length) {
      ws.send(JSON.stringify({ ticket: await ticket(env.COS_CLIENT_ID, staff("ada"), topics) }));
      await tick(50);
    }
    return { ws, frames, closed, opened };
  };

  it("hears a write's notice from another connection within two seconds", async () => {
    const { ws, frames } = await connect([topic("c1"), topic("c2")]);
    const started = Date.now();
    await sender.notify(LIVE_CHANNEL, liveNoticePayload(scope, topic("c2")));
    while (!frames.length && Date.now() - started < 2_000) await tick(10);
    expect(frames).toEqual([JSON.stringify({ changed: [2] })]);
    expect(Date.now() - started).toBeLessThan(2_000);
    // Another client's notice for the same topic is not this socket's.
    await sender.notify(LIVE_CHANNEL, liveNoticePayload("gym-other", topic("c2")));
    await tick(400);
    expect(frames).toHaveLength(1);
    ws.close();
  });

  it("a revoked caller's socket is closed, not told", async () => {
    const { frames, closed } = await connect([topic("c3")]);
    standing = false;
    await sender.notify(LIVE_CHANNEL, liveNoticePayload(scope, topic("c3")));
    expect(await closed).toBe(LIVE_CLOSE.revoked);
    expect(frames).toEqual([]);
    standing = true;
  });

  it("a request from an origin the surface does not allow is answered and closed", async () => {
    const { opened } = await connect([], { origin: "https://evil.example" });
    expect(opened).toBe(403);
  });
});
