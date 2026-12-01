// Live updates in core (stage 83 step 1, ADR 1030): an object's declared live fields, what a commit
// announces, what a live read names, and the tickets. The room and the sockets are cos-app's
// (apps/app/test/live-room.test.ts); the client's hub is packages/client's.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { toolOperation } from "../src/extensions/tools.ts";
import {
  type ActingUser,
  type CommitEvent,
  checkManifest,
  commitTopics,
  createHttpSurface,
  createInvoker,
  createRegistry,
  createTestSimulation,
  defineOperation,
  type ExtensionHost,
  invoke,
  invokeOperation,
  liveCallerStands,
  liveRead,
  liveTicketKey,
  liveTicketSigner,
  newId,
  readLiveTicket,
  verifyLiveTicket,
} from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";

const PACK = extId("lv");
const SESSION = `${PACK}.session`;
const NOTE = `${PACK}.note`;

const MANIFEST = manifest(PACK, {
  objects: {
    session: {
      label: "Session",
      plural: "Sessions",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title" },
        person: { type: "relation", label: "Person", to: "person" },
        coach: { type: "user", label: "Coach" },
      },
      live: ["person", "coach"],
    },
    note: {
      label: "Note",
      plural: "Notes",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title" },
        person: { type: "relation", label: "Person", to: "person" },
      },
    },
  } as never,
  tools: {
    today: {
      description: "Fixture: a person's sessions for today, live.",
      risk: "read",
      live: true,
      inputSchema: { type: "object", properties: {} },
      outputSchema: { type: "object", properties: {} },
    },
    change: {
      description: "Fixture: changes a session in the runner.",
      risk: "write",
      inputSchema: { type: "object", properties: {} },
      outputSchema: { type: "object", properties: {} },
    },
  } as never,
});

let admin: ActingUser;
let coach: ActingUser;
let ada: string;
let bea: string;

async function person(givenName: string): Promise<string> {
  return (await invoke("person.create", { givenName }, context(admin))).id;
}

/** Calls `name` as the admin, collecting what each commit announced. */
async function announced<T>(run: (onCommitted: (event: CommitEvent) => void) => Promise<T>) {
  const topics: string[][] = [];
  const value = await run((event) => topics.push(event.topics));
  return { value, topics: topics.flat() };
}

beforeAll(async () => {
  admin = await createUser("admin");
  coach = await createUser("member");
  await reconcile(MANIFEST);
  ada = await person("Ada");
  bea = await person("Bea");
});

describe("live fields (ADR 1030)", () => {
  it("only a shipped pack declares them", async () => {
    const now = new Date().toISOString();
    const id = extId("lr");
    const copy = manifest(id, { objects: MANIFEST.objects });
    const runtime = await checkManifest(db.query, id, copy, now, { source: "runtime" });
    expect(runtime.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "outside_audience", path: "objects.session.live" }),
      ]),
    );
    const shipped = await checkManifest(db.query, id, copy, now, { source: "shipped" });
    expect(shipped.issues.filter((i) => i.path.endsWith(".live"))).toEqual([]);
  });

  it("a commit announces exactly its declared topics, before and after", async () => {
    const created = await announced((onCommitted) =>
      invoke(
        "record.create",
        { object: SESSION, values: { title: "Monday", person: ada, coach: coach.id } },
        context(admin, { onCommitted }),
      ),
    );
    expect(created.topics.sort()).toEqual(
      [`${SESSION}.coach=${coach.id}`, `${SESSION}.person=${ada}`].sort(),
    );
    const id = created.value.id;

    // Moved from Ada to Bea: both hear of it.
    const moved = await announced((onCommitted) =>
      invoke(
        "record.update",
        { object: SESSION, id, values: { person: bea } },
        context(admin, { onCommitted }),
      ),
    );
    expect(moved.topics.sort()).toEqual(
      [
        `${SESSION}.coach=${coach.id}`,
        `${SESSION}.person=${ada}`,
        `${SESSION}.person=${bea}`,
      ].sort(),
    );

    // An object that declares none announces nothing; a read announces nothing.
    const note = await announced((onCommitted) =>
      invoke(
        "record.create",
        { object: NOTE, values: { title: "A note", person: ada } },
        context(admin, { onCommitted }),
      ),
    );
    expect(note.topics).toEqual([]);
    const read = await announced((onCommitted) =>
      invoke("record.get", { object: SESSION, id }, context(admin, { onCommitted })),
    );
    expect(read.topics).toEqual([]);
  });

  it("a test-mode call and a restricted change announce nothing", async () => {
    const simulated = await announced((onCommitted) =>
      invoke(
        "record.create",
        { object: SESSION, values: { title: "Tried", person: ada } },
        context(admin, { onCommitted, simulate: createTestSimulation() }),
      ),
    );
    expect(simulated.topics).toEqual([]);
    expect(
      commitTopics([
        { object: SESSION, id: "x", action: "create", after: { person: ada }, restricted: true },
      ]),
    ).toEqual([]);
    expect(
      commitTopics([{ object: SESSION, id: "x", action: "create", after: { person: ada } }]),
    ).toEqual([`${SESSION}.person=${ada}`]);
  });
});

describe("a live read (ADR 1030)", () => {
  const watcher = (fields: { object: string; field: string }) =>
    defineOperation({
      name: "fixture.liveRead",
      description: "Fixture: a read that names one topic, as a live read does.",
      input: { safeParse: (v: unknown) => ({ success: true, data: v }) } as never,
      output: { safeParse: (v: unknown) => ({ success: true, data: v }) } as never,
      permission: "records:read",
      risk: "read",
      live: true,
      async handler(_input, ctx) {
        ctx.live?.watch(fields.object, fields.field, ada);
        return {};
      },
    });

  it("names declared topics into the call's collector, with who read them", async () => {
    const live = liveRead();
    await invokeOperation(
      watcher({ object: SESSION, field: "person" }),
      {},
      context(admin, { live }),
    );
    expect([...live.topics]).toEqual([`${SESSION}.person=${ada}`]);
    expect(live.caller).toEqual({ kind: "staff", id: admin.id });
  });

  it("over HTTP, answers a ticket beside its data naming those topics and that caller", async () => {
    const op = watcher({ object: SESSION, field: "person" });
    const surface = createHttpSurface({
      invoker: createInvoker(createRegistry([op])),
      context: async () => context(admin),
      live: liveTicketSigner({ secret: "fixture-live-secret", client: "" }),
    });
    const response = await surface.handle(
      new Request("https://host.example/api/v1/op/fixture.liveRead", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    const body = (await response?.json()) as { data: unknown; live: { ticket: string } };
    expect(body.data).toEqual({});
    const payload = readLiveTicket(body.live.ticket);
    expect(payload?.t).toEqual([`${SESSION}.person=${ada}`]);
    expect([payload?.k, payload?.i]).toEqual(["staff", admin.id]);
  });

  it("refuses a field the object does not declare, and an operation not declared live", async () => {
    await expect(
      invokeOperation(watcher({ object: NOTE, field: "person" }), {}, context(admin)),
    ).rejects.toThrow(`${NOTE} does not declare person live`);
    expect(() =>
      defineOperation({
        name: "fixture.liveWrite",
        description: "Fixture: a write cannot be a live read, it names nothing it read.",
        input: { safeParse: (v: unknown) => ({ success: true, data: v }) } as never,
        output: { safeParse: (v: unknown) => ({ success: true, data: v }) } as never,
        permission: "records:write",
        risk: "write",
        live: true,
        handler: async () => ({}),
      }),
    ).toThrow("live is true or left out, and only on a read");
  });

  it("a tool's run: what it watched is checked, and what it committed in the runner is announced", async () => {
    const tools = MANIFEST.tools as Record<string, never>;
    const host = (live: unknown) =>
      ({
        async runTool() {
          return { ok: true, value: {}, runId: "run_fixture", live };
        },
      }) as unknown as ExtensionHost;
    // Installed so the tool can run.
    const at = new Date().toISOString();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    )
      .bind(PACK, JSON.stringify(MANIFEST), admin.id, at, at)
      .run();

    const read = toolOperation(MANIFEST, "today", tools.today, "shipped");
    expect(read.live).toBe(true);
    const live = liveRead();
    await invokeOperation(
      read,
      {},
      context(admin, {
        live,
        extensionHost: host({ watched: [[SESSION, "person", ada]] }),
      }),
    );
    expect([...live.topics]).toEqual([`${SESSION}.person=${ada}`]);
    await expect(
      invokeOperation(
        read,
        {},
        context(admin, { extensionHost: host({ watched: [[NOTE, "person", ada]] }) }),
      ),
    ).rejects.toThrow(`${NOTE} does not declare person live`);

    const write = toolOperation(MANIFEST, "change", tools.change, "shipped");
    const relayed = await announced((onCommitted) =>
      invokeOperation(
        write,
        {},
        context(admin, {
          onCommitted,
          extensionHost: host({ changed: [`${SESSION}.person=${bea}`, "not a topic"] }),
        }),
      ),
    );
    expect(relayed.topics).toEqual([`${SESSION}.person=${bea}`]);
  });
});

describe("tickets (ADR 1030)", () => {
  const caller = { kind: "customer" as const, id: "cus_1", session: "dvs_1" };

  it("signed for one client, readable by the app, refused anywhere else", async () => {
    const now = Date.now();
    const signer = liveTicketSigner({ secret: "client-a-secret", client: "a", clock: () => now });
    const { ticket, expiresAt } = await signer.sign(caller, [`${SESSION}.person=${ada}`]);
    expect(Date.parse(expiresAt) - now).toBe(10 * 60_000);
    expect(readLiveTicket(ticket)?.t).toEqual([`${SESSION}.person=${ada}`]);

    const keyA = await liveTicketKey("client-a-secret");
    const keyB = await liveTicketKey("client-b-secret");
    expect((await verifyLiveTicket(keyA, ticket, "a", now))?.i).toBe("cus_1");
    // Another client's room: its key, or its name.
    expect(await verifyLiveTicket(keyB, ticket, "a", now)).toBeNull();
    expect(await verifyLiveTicket(keyA, ticket, "b", now)).toBeNull();
    // Lapsed.
    expect(await verifyLiveTicket(keyA, ticket, "a", now + 10 * 60_000)).toBeNull();
    // Changed: another topic in the payload, the same signature.
    const [, signature] = ticket.split(".");
    const forged = `${btoa(
      JSON.stringify({ ...readLiveTicket(ticket), t: [`${SESSION}.person=${bea}`] }),
    )
      .replace(/=+$/, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")}.${signature}`;
    expect(await verifyLiveTicket(keyA, forged, "a", now)).toBeNull();
  });

  it("a revoked device no longer stands", async () => {
    const id = newId("device");
    const at = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO core_device (id, name, use, enrolled_by, enrolled_at, enrol_expires_at, enrol_code_hash) VALUES (?, 'Fixture TV', 'signing', ?, ?, ?, ?)",
    )
      .bind(id, admin.id, at, at, "a".repeat(64))
      .run();
    expect(await liveCallerStands(db.query, { kind: "device", id })).toBe(false);
    await env.DB.prepare(
      "UPDATE core_device SET claimed_at = ?, enrol_code_hash = NULL WHERE id = ?",
    )
      .bind(at, id)
      .run();
    expect(await liveCallerStands(db.query, { kind: "device", id })).toBe(true);
    await env.DB.prepare(
      "UPDATE core_device SET revoked_at = ?, revoke_reason = 'admin' WHERE id = ?",
    )
      .bind(at, id)
      .run();
    expect(await liveCallerStands(db.query, { kind: "device", id })).toBe(false);
    expect(await liveCallerStands(db.query, { kind: "staff", id: admin.id })).toBe(true);
  });
});
