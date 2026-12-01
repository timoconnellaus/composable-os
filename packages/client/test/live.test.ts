// The typed client's live hub (stage 83 step 1, ADR 1030): one socket per host, tickets sent as
// reads answer them, topics numbered as the room numbers them, a change read again, a drop
// reconnected with backoff and everything read again, and a live screen polled while the socket
// has been down for 30 seconds. A fake socket and fake timers stand in for the platform's.
import { describe, expect, it } from "vitest";
import {
  createClient,
  createLive,
  type LiveSocketLike,
  liveKey,
  reconnectDelay,
  ticketTopics,
} from "../src/index.ts";

/** A ticket as the host makes one: a readable payload, then a signature the client never reads. */
function ticket(topics: string[], expires = Date.now() + 600_000) {
  const body = btoa(
    JSON.stringify({ v: 1, c: "", k: "customer", i: "cus_1", t: topics, e: expires }),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return { ticket: `${body}.c2lnbmF0dXJl`, expiresAt: new Date(expires).toISOString() };
}

class FakeSocket implements LiveSocketLike {
  readyState = 0;
  sent: string[] = [];
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  // The server's side.
  opened() {
    this.readyState = 1;
    this.onopen?.({});
  }
  says(data: string) {
    this.onmessage?.({ data });
  }
  drops() {
    this.readyState = 3;
    this.onclose?.({});
  }
}

/** Timers the test moves by hand. */
function fakeTimers() {
  let clock = 0;
  let next = 1;
  const pending = new Map<number, { at: number; fn: () => void; every?: number }>();
  return {
    now: () => clock,
    timers: {
      setTimeout: (fn: () => void, ms: number) => {
        pending.set(next, { at: clock + ms, fn });
        return next++;
      },
      clearTimeout: (handle: unknown) => pending.delete(handle as number),
      setInterval: (fn: () => void, ms: number) => {
        pending.set(next, { at: clock + ms, fn, every: ms });
        return next++;
      },
      clearInterval: (handle: unknown) => pending.delete(handle as number),
    },
    advance(ms: number) {
      const end = clock + ms;
      for (;;) {
        const due = [...pending.entries()]
          .filter(([, t]) => t.at <= end)
          .sort((x, y) => x[1].at - y[1].at)[0];
        if (!due) break;
        const [id, timer] = due;
        clock = timer.at;
        if (timer.every) timer.at += timer.every;
        else pending.delete(id);
        timer.fn();
      }
      clock = end;
    },
  };
}

function setUp() {
  const sockets: FakeSocket[] = [];
  const time = fakeTimers();
  const hub = createLive({
    url: "wss://crm.test/api/v1/live",
    socket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
    timers: time.timers,
    now: () => Date.now() + time.now(),
    random: () => 1,
  });
  return { hub, sockets, time };
}

describe("the live hub (ADR 1030)", () => {
  it("reads a ticket's topics, and backs off 1, 2, 4 … 30 seconds", () => {
    expect(ticketTopics(ticket(["a.b.c=1", "a.b.c=2"]).ticket)).toEqual(["a.b.c=1", "a.b.c=2"]);
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => reconnectDelay(n, () => 1))).toEqual([
      1000, 2000, 4000, 8000, 16000, 30000, 30000,
    ]);
    expect(reconnectDelay(0, () => 0)).toBe(500);
  });

  it("opens one socket, sends each watched query's ticket, and reads again what changed", () => {
    const { hub, sockets } = setUp();
    let today = 0;
    let history = 0;
    const one = ticket(["p.session.person=ada"]);
    const two = ticket(["p.session.person=ada", "p.log.person=ada"]);
    hub.ticket("today", one);
    hub.watch("today", () => (today += 1));
    hub.watch("history", () => (history += 1));
    hub.ticket("history", two);
    expect(sockets).toHaveLength(1);
    const socket = sockets[0] as FakeSocket;
    socket.opened();
    expect(socket.sent).toEqual([
      JSON.stringify({ ticket: one.ticket }),
      JSON.stringify({ ticket: two.ticket }),
    ]);
    // As the room numbers them: person=ada 1, log ada 2.
    socket.says('{"changed":[2]}');
    expect([today, history]).toEqual([0, 1]);
    socket.says('{"changed":[1]}');
    expect([today, history]).toEqual([1, 2]);
    // A re-read's new ticket is sent; the same ticket twice is not.
    hub.ticket("today", one);
    expect(socket.sent).toHaveLength(2);
  });

  it("reconnects after a drop and reads every watched query again", () => {
    const { hub, sockets, time } = setUp();
    let reads = 0;
    hub.watch("today", () => (reads += 1));
    hub.ticket("today", ticket(["p.session.person=ada"]));
    (sockets[0] as FakeSocket).opened();
    expect(reads).toBe(0);
    (sockets[0] as FakeSocket).drops();
    expect(hub.state()).toBe("reconnecting");
    time.advance(999);
    expect(sockets).toHaveLength(1);
    time.advance(1);
    expect(sockets).toHaveLength(2);
    (sockets[1] as FakeSocket).opened();
    expect(reads).toBe(1);
    expect(hub.state()).toBe("open");
    // Its ticket was sent on the new socket, numbered from 1 again.
    expect((sockets[1] as FakeSocket).sent).toHaveLength(1);
  });

  it("polls a live screen every 15 seconds once the socket has been down for 30", () => {
    const { hub, sockets, time } = setUp();
    let screen = 0;
    let list = 0;
    hub.watch("session", () => (screen += 1), { screen: true });
    hub.watch("list", () => (list += 1));
    // The socket never opens: each try fails at once.
    const fail = () => {
      for (const s of sockets) if (s.readyState === 0) s.drops();
    };
    fail();
    for (let i = 0; i < 9; i += 1) {
      time.advance(5_000);
      fail();
    }
    // 45 seconds down: polled at 30 and 45.
    expect(screen).toBe(2);
    expect(list).toBe(0);
  });

  it("closes the socket when nothing is watched", () => {
    const { hub, sockets } = setUp();
    const stop = hub.watch("today", () => {});
    (sockets[0] as FakeSocket).opened();
    stop();
    expect((sockets[0] as FakeSocket).readyState).toBe(3);
    expect(hub.state()).toBe("idle");
  });

  it("the typed client hands a live read's ticket to the hub under the query's key", async () => {
    const { hub, sockets } = setUp();
    const answer = ticket(["p.session.person=ada"]);
    const client = createClient<{
      "x.today": { kind: "query"; input: { day: string }; output: { n: number } };
    }>(
      { "x.today": { kind: "query", invalidates: [] } },
      {
        baseUrl: "https://crm.test",
        fetch: async () => ({
          status: 200,
          headers: { get: () => null },
          text: async () => JSON.stringify({ data: { n: 1 }, live: answer }),
        }),
        live: hub,
      },
    );
    const options = client.query("x.today", { day: "2026-12-01" });
    hub.watch(liveKey(options.queryKey), () => {});
    expect(await options.queryFn()).toEqual({ n: 1 });
    (sockets[0] as FakeSocket).opened();
    expect((sockets[0] as FakeSocket).sent).toEqual([JSON.stringify({ ticket: answer.ticket })]);
    expect(await client.call("x.today", { day: "2026-12-01" })).toEqual({ n: 1 });
  });
});
