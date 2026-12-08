// The live room (stage 83 step 1, ADR 1030): one Durable Object per client holding hibernatable
// sockets. The first message is a ticket, which numbers its topics for that socket; a commit's
// topics reach exactly the sockets holding them, as `{"changed":[n,…]}` and nothing else; a ticket
// lapsed, a session signed out or a device revoked closes the socket at the next message. Every
// frame a socket receives here is read. The two-client suite (test-two-clients/live.test.ts) holds
// one client's tickets and topics apart from another's.
import { env } from "cloudflare:workers";
import {
  type LiveCaller,
  liveTicketKey,
  liveTicketSigner,
  newId,
  signLiveTicket,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { announceLive, liveSocket } from "../src/server/live/index.ts";
import { LIVE_CLOSE } from "../src/server/live/room.ts";

const host = env as unknown as Env;
const SECRET = (host as unknown as { BETTER_AUTH_SECRET: string }).BETTER_AUTH_SECRET;
const CLIENT = (host as unknown as { COS_CLIENT_ID?: string }).COS_CLIENT_ID ?? "";
const signer = liveTicketSigner({ secret: SECRET, client: CLIENT });

/** Every frame a socket receives, and how it closed. */
interface Socket {
  ws: WebSocket;
  frames: string[];
  closed: { code: number; reason: string } | null;
  send(ticket: string): void;
}

async function open(path = "/api/v1/live", origin?: string): Promise<Socket> {
  const response = await liveSocket(
    new Request(`https://crm.test${path}`, {
      headers: { upgrade: "websocket", ...(origin ? { origin } : {}) },
    }),
    host as never,
    "api",
  );
  expect(response.status).toBe(101);
  const ws = response.webSocket as WebSocket;
  ws.accept();
  const socket: Socket = {
    ws,
    frames: [],
    closed: null,
    send: (ticket) => ws.send(JSON.stringify({ ticket })),
  };
  ws.addEventListener("message", (event) => socket.frames.push(String(event.data)));
  ws.addEventListener("close", (event) => {
    socket.closed = { code: event.code, reason: event.reason };
  });
  return socket;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Past the room's 250 ms coalescing. */
const settle = () => wait(450);

const topic = (field: string, value: string) => `fx.session.${field}=${value}`;

async function ticket(caller: LiveCaller, topics: string[]) {
  return (await signer.sign(caller, topics)).ticket;
}

async function customer(): Promise<LiveCaller> {
  const id = newId("customer");
  const at = new Date().toISOString();
  await host.DB.prepare(
    "INSERT INTO core_customer (id, email, created_at, updated_at) VALUES (?, ?, ?, ?)",
  )
    .bind(id, `${id.toLowerCase()}@example.test`, at, at)
    .run();
  return { kind: "customer", id };
}

async function staff(): Promise<LiveCaller> {
  const id = newId("user");
  const at = new Date().toISOString();
  await host.DB.prepare(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at) VALUES (?, 'Fixture coach', ?, TRUE, ?, ?)",
  )
    .bind(id, `${id.toLowerCase()}@example.test`, at, at)
    .run();
  return { kind: "staff", id };
}

async function device(): Promise<LiveCaller> {
  const id = newId("device");
  const at = new Date().toISOString();
  const admin = await staff();
  await host.DB.prepare(
    "INSERT INTO core_device (id, name, use, enrolled_by, enrolled_at, enrol_expires_at, enrol_code_hash) VALUES (?, 'Fixture screen', 'signing', ?, ?, ?, ?)",
  )
    .bind(id, admin.id, at, at, "b".repeat(64))
    .run();
  await host.DB.prepare(
    "UPDATE core_device SET claimed_at = ?, enrol_code_hash = NULL WHERE id = ?",
  )
    .bind(at, id)
    .run();
  return { kind: "device", id };
}

/** Only `{"changed":[n,…]}` ever comes down a socket. */
function expectOnlyNumbers(socket: Socket) {
  for (const frame of socket.frames) expect(frame).toMatch(/^\{"changed":\[\d+(,\d+)*\]\}$/);
}

let ada: LiveCaller;
let bea: LiveCaller;

beforeAll(async () => {
  ada = await customer();
  bea = await customer();
});

describe("the live room (ADR 1030)", () => {
  it("tells a member of their own topics only, as numbers and nothing else", async () => {
    const mine = await open();
    const theirs = await open();
    mine.send(await ticket(ada, [topic("person", ada.id)]));
    theirs.send(await ticket(bea, [topic("person", bea.id)]));
    await wait(100);

    await announceLive(host as never, [topic("person", ada.id)]);
    await settle();
    expect(mine.frames).toEqual(['{"changed":[1]}']);
    expect(theirs.frames).toEqual([]);

    await announceLive(host as never, [topic("person", bea.id), topic("person", "per_other")]);
    await settle();
    expect(mine.frames).toEqual(['{"changed":[1]}']);
    expect(theirs.frames).toEqual(['{"changed":[1]}']);
    for (const socket of [mine, theirs]) {
      expectOnlyNumbers(socket);
      // No id, no topic, no record: the frames say a number.
      expect(socket.frames.join("")).not.toContain(ada.id);
      expect(socket.frames.join("")).not.toContain("fx.session");
      socket.ws.close();
    }
  });

  it("numbers a socket's topics in the order its tickets name them, and coalesces", async () => {
    const coach = await staff();
    const socket = await open();
    socket.send(await ticket(coach, [topic("person", "per_1"), topic("person", "per_2")]));
    socket.send(await ticket(coach, [topic("person", "per_2"), topic("person", "per_3")]));
    await wait(100);
    await announceLive(host as never, [topic("person", "per_3")]);
    await announceLive(host as never, [topic("person", "per_1")]);
    await settle();
    expect(socket.frames).toEqual(['{"changed":[1,3]}']);
    expectOnlyNumbers(socket);
    socket.ws.close();
  });

  it("closes a socket whose ticket is not good: forged, another client's, another caller's", async () => {
    const forged = await open();
    forged.send("not a ticket");
    await wait(100);
    expect(forged.closed?.code).toBe(LIVE_CLOSE.ticket);

    const elsewhere = await open();
    const other = liveTicketSigner({ secret: "another-client-secret-1234567890", client: CLIENT });
    elsewhere.send((await other.sign(ada, [topic("person", ada.id)])).ticket);
    await wait(100);
    expect(elsewhere.closed?.code).toBe(LIVE_CLOSE.ticket);

    const named = await open();
    const otherName = liveTicketSigner({ secret: SECRET, client: `${CLIENT}-other` });
    named.send((await otherName.sign(ada, [topic("person", ada.id)])).ticket);
    await wait(100);
    expect(named.closed?.code).toBe(LIVE_CLOSE.ticket);

    const mixed = await open();
    mixed.send(await ticket(ada, [topic("person", ada.id)]));
    mixed.send(await ticket(bea, [topic("person", bea.id)]));
    await wait(100);
    expect(mixed.closed?.code).toBe(LIVE_CLOSE.ticket);
  });

  it("closes a socket whose ticket lapsed at the next message, and a revoked device's", async () => {
    const lapsing = await open();
    const key = await liveTicketKey(SECRET);
    const soon = await signLiveTicket(key, {
      client: CLIENT,
      caller: ada,
      topics: [topic("person", ada.id)],
      // Ten minutes, less one second: it lapses a second from now.
      now: Date.now() - 10 * 60_000 + 1_000,
    });
    lapsing.send(soon.ticket);
    await wait(1_200);
    await announceLive(host as never, [topic("person", ada.id)]);
    await settle();
    expect(lapsing.frames).toEqual([]);
    expect(lapsing.closed?.code).toBe(LIVE_CLOSE.ticket);

    const screen = await device();
    const tv = await open();
    tv.send(await ticket(screen, ["fx.screen.device=d1"]));
    await wait(100);
    await host.DB.prepare(
      "UPDATE core_device SET revoked_at = ?, revoke_reason = 'admin' WHERE id = ?",
    )
      .bind(new Date().toISOString(), screen.id)
      .run();
    await announceLive(host as never, ["fx.screen.device=d1"]);
    await settle();
    expect(tv.frames).toEqual([]);
    expect(tv.closed?.code).toBe(LIVE_CLOSE.revoked);
    expectOnlyNumbers(tv);
  });

  it("closes a socket that sends no ticket within 5 seconds", async () => {
    const silent = await open();
    await wait(5_600);
    expect(silent.closed?.code).toBe(LIVE_CLOSE.hello);
  }, 15_000);

  it("is opened from the host's own pages or an allowed origin only", async () => {
    const refused = await liveSocket(
      new Request("https://crm.test/api/v1/live", {
        headers: { upgrade: "websocket", origin: "https://elsewhere.example" },
      }),
      host as never,
      "api",
    );
    expect(refused.status).toBe(403);
    const plain = await liveSocket(
      new Request("https://crm.test/api/v1/live"),
      host as never,
      "api",
    );
    expect(plain.status).toBe(426);
  });
});
