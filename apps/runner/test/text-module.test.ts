// The text module of the connections process (stage 73 step 5; ADR 0672), against an in-memory
// context, with the fake provider:
//   - only the host's own queues use it, each for its own purpose; every caller's queue (a person,
//     MCP, the assistant, an extension, an automation's own call, Code Mode) is refused, as is any
//     other host purpose (acceptance criterion 7);
//   - a routine text decided routine, of routine shape, is `text.routine`; anything else from the
//     routine queue is `text.send`, which a person reviews with the number partly masked;
//   - one pool of 500 pending sends: full, a send is refused (the host's row waits), and there is
//     room again once one is decided (criterion 12);
//   - verified receipts carry the host's key back; STOP stops every text to the number here too,
//     START lifts it, HELP is answered once a day; every other reply is passed to the host with
//     its words, for the person's history (ADR 1320);
//   - a staff member's text (`person-text`) is sent at once, once per key, never to a number
//     that replied STOP, and from no other queue (ADR 1320 decision 12);
//   - the fake is refused without its own secret off localhost, and no provider is no text; a
//     second provider module behind the same interface gives the host the same events (criterion 8).
import { beforeEach, describe, expect, it } from "vitest";
import { fakeTextLedger, signFakeWebhook } from "../../../packages/gatekeeper-text/src/fake.ts";
import { MAX_PENDING_TEXTS } from "../../../packages/gatekeeper-text/src/kinds.ts";
import { REFUSED } from "../../../packages/gatekeeper-text/src/queue-class.ts";
import { helpAnswer } from "../../../packages/gatekeeper-text/src/text.ts";
import type { TextEvent, TextReceipt } from "../../../packages/gatekeeper-text/src/types.ts";
import type {
  AccountContext,
  ActionDescription,
  ActionStatus,
  ApprovalQueue,
  Journal,
  ResourceContext,
  Session,
  Store,
} from "../src/connections/gatekeeper.ts";
import { numberHash, textGatekeeper } from "../src/connections/modules/text.ts";

const SITE = "https://gym.example";
const BASE = "https://crm.example.com/gatekeeper/text";
const control = fakeTextLedger();

/** The process's settings in these tests: the fake provider, the business's number. */
const VARS: Record<string, string> = {
  TEXT_PROVIDER: "fake",
  TEXT_SENDER_NUMBER: "+61400000999",
  TEXT_FAKE_WEBHOOK_SECRET: "fake-text-test-secret",
};

function memoryStore(map: Map<string, unknown>): Store {
  return {
    async get<T>(key: string) {
      return (map.has(key) ? structuredClone(map.get(key)) : null) as T | null;
    },
    async put(key, value) {
      map.set(key, structuredClone(value));
    },
    async delete(key) {
      map.delete(key);
    },
    async list<T>(prefix = "") {
      return [...map.entries()]
        .filter(([k]) => k.startsWith(prefix))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => [k, structuredClone(v)]) as [string, T][];
    },
  };
}

function memoryJournal(): Journal {
  const rows: { status: ActionStatus; body: unknown }[] = [];
  return {
    async add(body) {
      rows.push({ status: "pending", body: structuredClone(body) });
      return rows.length;
    },
    async get<T>(action: number) {
      const row = rows[action - 1];
      return row ? (structuredClone(row) as { status: ActionStatus; body: T }) : null;
    },
    async set(action, status, body) {
      const row = rows[action - 1];
      if (!row) throw new Error(`No action ${action}`);
      row.status = status;
      if (body !== undefined) row.body = structuredClone(body);
    },
    async list<T>(status?: ActionStatus) {
      return rows
        .map((r, i) => ({ action: i + 1, ...structuredClone(r) }))
        .filter((r) => status === undefined || r.status === status) as {
        action: number;
        status: ActionStatus;
        body: T;
      }[];
    },
  };
}

/** The bound sender's own keys (its salt, stops, codes), shared by every session of the file. */
let state = new Map<string, unknown>();
/** The events stored for the host, as the connection's event log keeps them. */
const stored = new Map<string, TextEvent>();
const received: TextEvent[] = [];
const submissions: [number, ActionDescription][] = [];

const account: AccountContext = {
  connectionId: "con_text",
  vendor: "text",
  account: memoryStore(new Map()),
  secrets: { get: async () => null, put: async () => {}, delete: async () => {} },
  baseUrl: BASE,
  vars: VARS,
};

function resource(journal: Journal = memoryJournal()): ResourceContext {
  return {
    ...account,
    resource: {
      url: "text://sender",
      pattern: "text://sender",
      title: "Texts from the business's number",
      tsType: "TextSession",
      bindingName: "TEXT",
      key: "text://sender",
    },
    state: memoryStore(state),
    journal,
    fireHook: async () => {},
    async storeEvent(event) {
      if (failStore) throw new Error("the host's database did not take it");
      if (stored.has(event.id)) return { duplicate: true };
      stored.set(event.id, event.payload as TextEvent);
      received.push(event.payload as TextEvent);
      return { duplicate: false };
    },
    recentEvents: async () => [],
  };
}

/** Makes the next stores fail, as a host whose database is away would. */
let failStore = false;

function resetFakes(): void {
  failStore = false;
  received.length = 0;
  submissions.length = 0;
}

/** A session on the sender, opened by the host's queue for `purpose` (null: a caller's). */
async function host(purpose: string | null, routine: { siteOrigin: string | null } | null = null) {
  const context = resource();
  const queue = {
    hostPurpose: async () => purpose,
    hostRoutineMail: async () => routine,
    async submitAction(action: number, description: ActionDescription) {
      submissions.push([action, structuredClone(description)]);
    },
    authorizeObservation: async () => {},
  } as unknown as ApprovalQueue;
  const session = textGatekeeper.session({ ...context, queue }) as Session &
    Record<string, (...args: unknown[]) => Promise<unknown>>;
  return {
    async call(method: string, args: unknown[]): Promise<unknown> {
      const fn = session[method];
      if (typeof fn !== "function") throw new Error(`No session method ${method}`);
      return structuredClone(await fn(...structuredClone(args)));
    },
    apply: (id: number) => textGatekeeper.apply(context, id, {}),
    reject: (id: number) => textGatekeeper.reject(context, id),
    /** Events are stored for the host whether or not it asked: subscribing only checks who asks. */
    bindAndEnable: () => session.subscribe?.({}),
  };
}
type Host = Awaited<ReturnType<typeof host>>;

let numberSeq = 100_000;
const number = () => `+614${String(++numberSeq).padStart(8, "0")}`;
const words = (body = "Reminder: Strength at 6:00am Mon.") =>
  `Example Gym: ${body} Reply STOP to stop`;

/** A delivery from the fake provider at `/gatekeeper/text/in/fake`, as the process answers it. */
async function webhook(events: unknown[], id = `evt_${crypto.randomUUID()}`, secret?: string) {
  const body = JSON.stringify({ id, events });
  const answer = await textGatekeeper.inbound?.(
    {
      vendor: "text",
      baseUrl: BASE,
      vars: VARS,
      stage: async () => {
        throw new Error("no connect flow");
      },
      flowOpen: async () => false,
      resourceByUrl: async (url) => (url === "text://sender" ? resource() : null),
    },
    {
      url: `${BASE}/in/fake`,
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-fake-signature": await signFakeWebhook(secret ?? "fake-text-test-secret", body),
      },
      body: new TextEncoder().encode(body),
    },
  );
  if (!answer) throw new Error("no inbound handler");
  return new Response(answer.body, { status: answer.status, headers: answer.headers });
}

/** Whether the sender keeps `number` as stopped (its `stop:` key under the sender's salt). */
async function isStopped(number: string): Promise<boolean> {
  const salt = state.get("salt") as string | undefined;
  if (!salt) return false;
  return state.has(`stop:${await numberHash(salt, number)}`);
}

beforeEach(() => {
  resetFakes();
  // Each test a fresh sender, as each Worker test had its own facet and events.
  state = new Map();
});

describe("who may use it", () => {
  // The runner's queue for each caller: an actor's answers no host purpose; the host's other
  // purposes are its own, but not for texts.
  const callers: [string, string | null][] = [
    ["a person", null],
    ["MCP", null],
    ["the assistant", null],
    ["extension code", null],
    ["an automation's own call", null],
    ["Code Mode", null],
    ["the host's orders", "orders"],
    ["the host's sign-in mail", "sign-in"],
    ["the host's agreements", "agreements"],
    ["payment events", "payments"],
    ["sync", "sync"],
  ];
  for (const [who, purpose] of callers) {
    it(`refuses ${who}: no send, no code, no check, no hook`, async () => {
      const h = await host(purpose, { siteOrigin: SITE });
      const to = number();
      await expect(
        h.call("send", [{ to, text: words(), business: "Example Gym" }]),
      ).rejects.toThrow(REFUSED);
      await expect(h.call("startCheck", [{ to }])).rejects.toThrow(REFUSED);
      await expect(h.call("check", [{ to, code: "123456" }])).rejects.toThrow(REFUSED);
      await expect(h.call("subscribe", [{}])).rejects.toThrow(REFUSED);
      await expect(
        h.call("sendPerson", [{ to, text: "See you at 6.", idempotencyKey: "staff:txm_1" }]),
      ).rejects.toThrow(REFUSED);
      expect(submissions).toEqual([]);
      expect((await control.sent()).filter((s) => s.to === to)).toEqual([]);
      expect(await control.codeFor(to)).toBeNull();
    });
  }

  it("each host purpose only for its own work", async () => {
    const routine = await host("routine-mail", { siteOrigin: SITE });
    await expect(routine.call("startCheck", [{ to: number() }])).rejects.toThrow(REFUSED);
    const check = await host("phone-check");
    await expect(
      check.call("send", [{ to: number(), text: words(), business: "Example Gym" }]),
    ).rejects.toThrow(REFUSED);
    const events = await host("text-events");
    await expect(events.call("check", [{ to: number(), code: "1" }])).rejects.toThrow(REFUSED);
    // A staff member's text goes from its own queue only, and that queue does nothing else.
    for (const other of [routine, check, events]) {
      await expect(
        other.call("sendPerson", [{ to: number(), text: "Hi", idempotencyKey: "staff:txm_2" }]),
      ).rejects.toThrow(REFUSED);
    }
    const person = await host("person-text");
    await expect(
      person.call("send", [{ to: number(), text: words(), business: "Example Gym" }]),
    ).rejects.toThrow(REFUSED);
    await expect(person.call("startCheck", [{ to: number() }])).rejects.toThrow(REFUSED);
  });
});

describe("a staff member's text", () => {
  it("is sent at once from the business's number, with no name and no stop line added", async () => {
    const h = await host("person-text");
    const to = number();
    const out = await h.call("sendPerson", [
      { to, text: "Hi Aroha, 9 am Thursday works. See you then.", idempotencyKey: "staff:txm_a" },
    ]);
    expect(out).toEqual({ status: "sent", segments: 1 });
    expect(submissions).toEqual([]);
    const sent = (await control.sent()).filter((s) => s.to === to);
    expect(sent.map((s) => [s.from, s.text])).toEqual([
      ["+61400000999", "Hi Aroha, 9 am Thursday works. See you then."],
    ]);
  });

  it("the same key never sends twice", async () => {
    const h = await host("person-text");
    const to = number();
    const message = { to, text: "On my way.", idempotencyKey: "staff:txm_b" };
    await h.call("sendPerson", [message]);
    expect(await h.call("sendPerson", [message])).toEqual({ status: "sent", segments: 1 });
    expect((await control.sent()).filter((s) => s.to === to)).toHaveLength(1);
  });

  it("refuses a number that replied STOP, a long text, no key, and a business name", async () => {
    const h = await host("person-text");
    const to = number();
    await webhook([{ type: "reply", from: to, text: "STOP" }]);
    await expect(
      h.call("sendPerson", [{ to, text: "Hello again", idempotencyKey: "staff:txm_c" }]),
    ).rejects.toThrow(/replied STOP/);
    const other = number();
    await expect(
      h.call("sendPerson", [{ to: other, text: "x".repeat(400), idempotencyKey: "staff:txm_d" }]),
    ).rejects.toThrow(/Invalid text/);
    await expect(h.call("sendPerson", [{ to: other, text: "Hello" }])).rejects.toThrow(
      /idempotencyKey/,
    );
    await expect(
      h.call("sendPerson", [
        { to: other, text: "Hello", business: "Example Gym", idempotencyKey: "staff:txm_e" },
      ]),
    ).rejects.toThrow(/Invalid text/);
    expect((await control.sent()).filter((s) => s.to === to || s.to === other)).toEqual([]);
  });

  it("its receipt names the host's key", async () => {
    const h = await host("person-text");
    const to = number();
    await h.call("sendPerson", [{ to, text: "Hello", idempotencyKey: "staff:txm_f" }]);
    const sent = (await control.sent()).filter((s) => s.to === to);
    const providerRef = sent[0]?.providerRef as string;
    await webhook([{ type: "receipt", ref: providerRef, status: "delivered" }]);
    expect(received[0]).toMatchObject({ kind: "receipt", ref: "staff:txm_f", status: "delivered" });
  });
});

describe("the routine queue", () => {
  const send = async (h: Host, message: unknown) =>
    (await h.call("send", [message])) as TextReceipt;

  it("a text decided routine, of routine shape, is text.routine; a held one text.send, masked", async () => {
    const h = await host("routine-mail", { siteOrigin: SITE });
    const to = number();
    const out = await send(h, {
      to,
      text: words(`Booked. See ${SITE}/bookings`),
      business: "Example Gym",
      idempotencyKey: "routine:rm_1",
    });
    expect(out).toMatchObject({ status: "pending", segments: 1 });
    expect(submissions[0]?.[1]).toMatchObject({
      actionKind: { tag: "text.routine" },
      autoApprovable: false,
    });
    const held = await host("routine-mail", null);
    await send(held, { to, text: words(), business: "Example Gym" });
    const review = submissions[1]?.[1];
    expect(review?.actionKind?.tag).toBe("text.send");
    // The approver sees the words and the number partly masked.
    expect(JSON.stringify(review)).not.toContain(to);
    expect(review?.title).toContain(`${to.slice(0, 4)}`);
    expect(JSON.stringify(review)).toContain("Strength at 6:00am");
  });

  it("not of routine shape: a person reviews it", async () => {
    const h = await host("routine-mail", { siteOrigin: SITE });
    for (const text of [
      words("See https://elsewhere.example/x"),
      words("See elsewhere.example now"),
      "Reminder: no business name first. Reply STOP to stop",
    ]) {
      await send(h, { to: number(), text, business: "Example Gym" });
    }
    expect(submissions.map(([, d]) => d.actionKind?.tag)).toEqual([
      "text.send",
      "text.send",
      "text.send",
    ]);
  });

  it("refuses what is not one text: no number, a long text, a field it does not know", async () => {
    const h = await host("routine-mail", { siteOrigin: SITE });
    for (const bad of [
      { to: "0400000000", text: words(), business: "Example Gym" },
      { to: number(), text: words("x".repeat(320)), business: "Example Gym" },
      { to: number(), text: words(), business: "Example Gym", cc: number() },
      { to: [number()], text: words() },
    ]) {
      await expect(send(h, bad)).rejects.toThrow(/Invalid text/);
    }
    expect(submissions).toEqual([]);
  });

  it("the same key answers the same send, never a second one", async () => {
    const h = await host("routine-mail", { siteOrigin: SITE });
    const message = { to: number(), text: words(), business: "Example Gym", idempotencyKey: "k-1" };
    const first = await send(h, message);
    const again = await send(h, message);
    expect(again.id).toBe(first.id);
    expect(submissions).toHaveLength(1);
  });

  it("applied, it goes through the provider from the business's number", async () => {
    const h = await host("routine-mail", { siteOrigin: SITE });
    const to = number();
    const out = await send(h, { to, text: words(), business: "Example Gym" });
    await h.apply(out.id);
    const sent = (await control.sent()).filter((s) => s.to === to);
    expect(sent).toEqual([expect.objectContaining({ to, text: words() })]);
  });

  it("holds 500 waiting sends: the next is refused until one is decided", async () => {
    const h = await host("routine-mail", null);
    const ids: number[] = [];
    for (let i = 0; i < MAX_PENDING_TEXTS; i += 1) {
      ids.push((await send(h, { to: number(), text: words(), business: "Example Gym" })).id);
    }
    await expect(send(h, { to: number(), text: words(), business: "Example Gym" })).rejects.toThrow(
      /Too many pending actions/,
    );
    await h.reject(ids[0] as number);
    await expect(
      send(h, { to: number(), text: words(), business: "Example Gym" }),
    ).resolves.toMatchObject({ status: "pending" });
  }, 120_000);
});

describe("receipts and replies", () => {
  it("a receipt names the host's key; a replay is answered and not delivered twice", async () => {
    const events = await host("text-events");
    await events.bindAndEnable();
    const h = await host("routine-mail", { siteOrigin: SITE });
    const to = number();
    const out = (await h.call("send", [
      { to, text: words(), business: "Example Gym", idempotencyKey: "routine:rm_receipt" },
    ])) as TextReceipt;
    await h.apply(out.id);
    const ref = (await control.sent()).find((s) => s.to === to)?.providerRef as string;
    const id = `evt_${crypto.randomUUID()}`;
    expect(
      (await webhook([{ type: "receipt", ref, status: "delivered", costMinor: 9 }], id)).status,
    ).toBe(200);
    expect(
      await (await webhook([{ type: "receipt", ref, status: "delivered" }], id)).json(),
    ).toEqual({
      ok: true,
      duplicate: true,
    });
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      kind: "receipt",
      ref: "routine:rm_receipt",
      providerRef: ref,
      status: "delivered",
      costMinor: 9,
    });
  });

  it("refuses a delivery whose signature does not check out", async () => {
    const response = await webhook(
      [{ type: "reply", from: number(), text: "STOP" }],
      undefined,
      "wrong",
    );
    expect(response.status).toBe(401);
  });

  it("STOP stops every text to the number here too; START lifts it", async () => {
    const events = await host("text-events");
    await events.bindAndEnable();
    const to = number();
    await webhook([{ type: "reply", from: to, text: " Stop " }]);
    expect(await isStopped(to)).toBe(true);
    const h = await host("routine-mail", { siteOrigin: SITE });
    const out = (await h.call("send", [
      { to, text: words(), business: "Example Gym" },
    ])) as TextReceipt;
    await expect(h.apply(out.id)).rejects.toThrow(/replied STOP/);
    const check = await host("phone-check");
    await expect(check.call("startCheck", [{ to }])).rejects.toThrow(/replied STOP/);
    await webhook([{ type: "reply", from: to, text: "START" }]);
    expect(await isStopped(to)).toBe(false);
    expect(received.map((e) => e.kind === "reply" && e.keyword)).toEqual(["stop", "start"]);
    expect(received[0]).toMatchObject({ kind: "reply", from: to, keyword: "stop", body: " Stop " });
  });

  it("HELP is answered with the business's name, once a day; any other reply is passed on with its words", async () => {
    const events = await host("text-events");
    await events.bindAndEnable();
    const h = await host("routine-mail", { siteOrigin: SITE });
    const out = (await h.call("send", [
      { to: number(), text: words(), business: "Example Gym" },
    ])) as TextReceipt;
    await h.apply(out.id);
    const to = number();
    await webhook([{ type: "reply", from: to, text: "HELP" }]);
    await webhook([{ type: "reply", from: to, text: "help" }]);
    await webhook([{ type: "reply", from: to, text: "Can I bring a friend?" }]);
    const answers = (await control.sent()).filter((s) => s.to === to);
    expect(answers.map((a) => a.text)).toEqual([helpAnswer("Example Gym")]);
    expect(received).toHaveLength(3);
    expect(received[0]).toMatchObject({ kind: "reply", keyword: "help", answeredSegments: 1 });
    expect(received[1]).toMatchObject({ kind: "reply", keyword: "help" });
    expect(received[1]).not.toHaveProperty("answeredSegments");
    // Not a keyword: kept for the person's history, answered by nobody, and stops nothing.
    expect(received[2]).toMatchObject({
      kind: "reply",
      from: to,
      keyword: null,
      body: "Can I bring a friend?",
    });
    expect(await isStopped(to)).toBe(false);
  });

  it("a NUL in a reply is dropped, and a delivery that was not stored is taken on the retry", async () => {
    const to = number();
    await webhook([{ type: "reply", from: to, text: "Yes\u0000 please" }]);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ kind: "reply", from: to, body: "Yes please" });

    // The store fails: the delivery is not marked seen, so the provider's retry is stored.
    const id = "evt_store_failed";
    failStore = true;
    await expect(webhook([{ type: "reply", from: to, text: "Second try" }], id)).rejects.toThrow();
    failStore = false;
    expect(received).toHaveLength(1);
    const again = await webhook([{ type: "reply", from: to, text: "Second try" }], id);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ duplicate: false });
    expect(received).toHaveLength(2);
    expect(received[1]).toMatchObject({ body: "Second try" });
  });

  it("half of an emoji in a reply is replaced, and a whole one is kept", async () => {
    const to = number();
    await webhook([{ type: "reply", from: to, text: "Yes \ud83d please \ud83d\udc4b \udc4b" }]);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ body: "Yes \ufffd please \ud83d\udc4b \ufffd" });
    // A cut that leaves half of one (the stand-in keeps 1600 characters) is mended too.
    await webhook([{ type: "reply", from: to, text: `${"a".repeat(1599)}\ud83d\udc4b` }]);
    expect((received[1] as { body: string }).body).toBe(`${"a".repeat(1599)}\ufffd`);
  });

  it("a reply delivered twice is passed on once; one with no words is not passed on", async () => {
    const to = number();
    const id = "evt_reply_twice";
    await webhook([{ type: "reply", from: to, text: "Yes please" }], id);
    await webhook([{ type: "reply", from: to, text: "Yes please" }], id);
    await webhook([{ type: "reply", from: to, text: "   " }]);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ eventId: id, body: "Yes please" });
  });
});

describe("the review of PR #435", () => {
  it("finding 7: a STOP is stored for the host whether or not anything subscribed", async () => {
    const to = number();
    await webhook([{ type: "reply", from: to, text: "STOP" }]);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ kind: "reply", from: to, keyword: "stop" });
  });

  it("finding 6: a stopped number is kept under the sender's salt, not as a bare hash", async () => {
    const to = number();
    await webhook([{ type: "reply", from: to, text: "STOP" }]);
    expect(await isStopped(to)).toBe(true);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(to));
    const bare = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const keys = [...state.keys()].filter((k) => k.startsWith("stop:"));
    expect(keys.length).toBeGreaterThan(0);
    expect(keys).not.toContain(`stop:${bare}`);
    expect(JSON.stringify([...state.entries()])).not.toContain(to);
  });
});

describe("checking a number by code", () => {
  it("sends a code and checks it once; three codes a day per number", async () => {
    const h = await host("phone-check");
    const to = number();
    await h.call("startCheck", [{ to }]);
    const code = (await control.codeFor(to)) as string;
    expect(await h.call("check", [{ to, code: "000000" === code ? "111111" : "000000" }])).toEqual({
      checked: false,
    });
    expect(await h.call("check", [{ to, code }])).toEqual({ checked: true });
    expect(await h.call("check", [{ to, code }])).toEqual({ checked: false });
    await h.call("startCheck", [{ to }]);
    await h.call("startCheck", [{ to }]);
    await expect(h.call("startCheck", [{ to }])).rejects.toThrow(/codes for today/);
  });
});
