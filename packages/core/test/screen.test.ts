// Stage 83 step 4 (ADRs 1030 and 1032; ADR 0781's note of 2026-12-09): screens in core. A TV at
// the desk origin's /screen asks to be paired and shows a code; an admin who is a person types it
// with a name; the TV's next check makes it that screen. Staff with screens:control put a view a
// pack declares on it (`screen.show`); the screen reads what it shows (`screen.current`, live) and
// the view's read tool with exactly the arguments it shows, and nothing else. It may choose a view
// about no one person itself (`screen.select`, the remote), never a person's, never for another
// screen. All names here are fixture names.

import { jsonColumn } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type AnyOperation,
  type CommitEvent,
  checkManifest,
  coreRegistry,
  type DeskHost,
  type DeviceInvocationContext,
  type ExtensionHost,
  invoke,
  invokeByName,
  invokeOperation,
  liveRead,
  loadExtensionOperations,
  type MediaStore,
  type OutsideInvocationContext,
  type RunToolInput,
} from "../src/index.ts";
import { localBucket } from "./bucket.ts";
import { outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { releasePackTools } from "./release-packs.ts";

const SECRET = "fixture-desk-secret-fixture-desk-secret";
const ORIGIN = "https://desk.crm.example.test";
const DESK: DeskHost = { secret: SECRET, origin: ORIGIN };

const PACK = extId("sv");

const tool = (extra: Record<string, unknown>) => ({
  description: "Fixture: a read a screen on the wall makes.",
  risk: "read",
  audiences: ["device"],
  permission: `${PACK}:screen`,
  inputSchema: { type: "object", properties: {} },
  outputSchema: { type: "object", properties: {} },
  ...extra,
});

const MANIFEST = manifest(PACK, {
  tools: {
    boardRead: tool({}),
    classRead: tool({
      inputSchema: {
        type: "object",
        properties: { classId: { type: "string" }, block: { type: "integer" } },
        required: ["classId"],
        additionalProperties: false,
      },
    }),
    clientRead: tool({
      inputSchema: {
        type: "object",
        properties: { personId: { type: "string" } },
        required: ["personId"],
        additionalProperties: false,
      },
    }),
    timerRead: tool({
      inputSchema: {
        type: "object",
        properties: { mode: { type: "string" }, startedAt: { type: "string" } },
        required: ["mode"],
        additionalProperties: false,
      },
    }),
    staffList: tool({ audiences: undefined, permission: undefined }),
  } as never,
  screenViews: {
    board: {
      label: "Board",
      block: `${PACK}-board`,
      export: "BoardView",
      read: "boardRead",
      selfSelect: true,
    },
    class: {
      label: "Class",
      block: `${PACK}-class`,
      export: "ClassView",
      read: "classRead",
      selfSelect: true,
    },
    client: { label: "Client", block: `${PACK}-client`, export: "ClientView", read: "clientRead" },
    timer: {
      label: "Timer",
      block: `${PACK}-timer`,
      export: "TimerView",
      read: "timerRead",
      selfSelect: true,
      over: true,
    },
  },
});

let admin: ActingUser;
let member: ActingUser;
let controller: ActingUser;

const runs: RunToolInput[] = [];
const extensionHost = {
  async runTool(input: RunToolInput) {
    runs.push(input);
    return { ok: true, value: {}, runId: "run_fixture" };
  },
} as unknown as ExtensionHost;

async function refusal(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as { code: string; message: string; details?: Record<string, unknown> };
  }
  throw new Error("expected a refusal");
}

type Cookies = { credential?: string; pairing?: string | null };

/** A TV's browser on the desk origin: its cookies, set only by answers that succeeded. */
class Tv {
  credential: string | null = null;
  pairing: string | null = null;
  constructor(readonly address = "192.0.2.30") {}

  request(pending: Cookies) {
    return {
      credential: this.credential,
      token: null,
      pairing: this.pairing,
      userAgent: "Fixture TV browser",
      address: this.address,
      issue: (cookies: Cookies) => Object.assign(pending, cookies),
    };
  }

  private keep(pending: Cookies) {
    if (pending.credential !== undefined) this.credential = pending.credential;
    if (pending.pairing !== undefined) this.pairing = pending.pairing;
  }

  deviceCtx(
    pending: Cookies = {},
    live?: ReturnType<typeof liveRead>,
    media?: MediaStore,
  ): DeviceInvocationContext {
    return {
      principal: { kind: "device" },
      db,
      extensionHost,
      desk: { ...DESK, request: this.request(pending) },
      ...(live ? { live } : {}),
      ...(media ? { media } : {}),
    };
  }

  publicCtx(pending: Cookies = {}): OutsideInvocationContext {
    return outside({ kind: "public" }, { desk: { ...DESK, request: this.request(pending) } });
  }

  async call(
    name: string,
    input: unknown = {},
    live?: ReturnType<typeof liveRead>,
    media?: MediaStore,
  ) {
    const pending: Cookies = {};
    const result = await invokeByName(name, input, this.deviceCtx(pending, live, media));
    this.keep(pending);
    return result as Record<string, unknown>;
  }

  async desk(name: string, input: unknown = {}) {
    const pending: Cookies = {};
    const result = await invokeByName(name, input, this.publicCtx(pending));
    this.keep(pending);
    return result as Record<string, unknown>;
  }
}

/** A TV paired as a screen, end to end. */
async function paired(name = unique("Gym floor TV")) {
  const tv = new Tv(`192.0.2.${Math.floor(Math.random() * 200) + 20}`);
  const started = await tv.desk("screen.pairStart");
  const made = await invoke(
    "screen.pair",
    { code: String(started.code).toLowerCase(), name },
    context(admin, { desk: DESK }),
  );
  const polled = await tv.desk("screen.pairPoll");
  expect(polled).toMatchObject({ state: "paired", name });
  return { tv, deviceId: made.id, name };
}

const show = (user: ActingUser, deviceId: string, view: string, args?: unknown) =>
  invoke("screen.show", { deviceId, view, ...(args ? { args } : {}) } as never, context(user));

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  controller = await createUser("member");
  await rawSql.run(
    "UPDATE core_user SET granted_permissions = ? WHERE id = ?",
    JSON.stringify(["screens:control"]),
    controller.id,
  );
  const now = new Date().toISOString();
  await rawSql.run(
    `INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id,
       installed_at, updated_at)
     VALUES (?, 'shipped', 'active', '1.0.0', 'fixture', ?, ?, ?, ?)`,
    PACK,
    JSON.stringify(MANIFEST),
    admin.id,
    now,
    now,
  );
}, 60_000);

describe("pairing a screen", () => {
  it("shows a code, an admin types it, and the TV becomes the screen at its next check", async () => {
    const tv = new Tv("192.0.2.11");
    expect(await tv.desk("screen.pairPoll")).toMatchObject({ state: "none" });
    const started = await tv.desk("screen.pairStart");
    expect(String(started.code)).toMatch(/^[34679ACDEFGHJKMNPQRTUVWXY]{6}$/);
    expect(tv.pairing).toBeTruthy();
    expect(await tv.desk("screen.pairPoll")).toMatchObject({ state: "waiting" });
    const name = unique("Gym floor TV");
    const made = await invoke(
      "screen.pair",
      { code: String(started.code), name },
      context(admin, { desk: DESK }),
    );
    expect(await tv.desk("screen.pairPoll")).toEqual({ state: "paired", name, expiresAt: null });
    expect(tv.credential).toBeTruthy();
    expect(tv.pairing).toBeNull();
    expect(await tv.call("device.heartbeat")).toEqual({ name, role: null });
    const listed = await invoke("device.list", {}, context(admin, { desk: DESK }));
    expect(listed.devices.find((d) => d.id === made.id)).toMatchObject({
      use: "screen",
      state: "active",
    });
    // The code is single use.
    const again = await refusal(
      invoke("screen.pair", { code: String(started.code), name }, context(admin, { desk: DESK })),
    );
    expect(again.details).toMatchObject({ rule: "screen_code" });
  });

  it("is an admin's who is a person: a member, and an AI, are refused", async () => {
    const tv = new Tv("192.0.2.12");
    const started = await tv.desk("screen.pairStart");
    const asMember = await refusal(
      invoke(
        "screen.pair",
        { code: String(started.code), name: "TV" },
        context(member, { desk: DESK }),
      ),
    );
    expect(asMember.code).toBe("forbidden");
    const asAi = await refusal(
      invoke(
        "screen.pair",
        { code: String(started.code), name: "TV" },
        context(admin, { desk: DESK, actor: "assistant" }),
      ),
    );
    expect(asAi.code).toBe("forbidden");
  });

  it("limits guessing: five wrong codes lock the admin out, the right one included", async () => {
    const guesser = await createUser("admin");
    const tv = new Tv("192.0.2.13");
    const started = await tv.desk("screen.pairStart");
    for (let i = 0; i < 5; i++) {
      const wrong = await refusal(
        invoke("screen.pair", { code: "XXXXXX", name: "TV" }, context(guesser, { desk: DESK })),
      );
      expect(wrong.details).toMatchObject({ rule: "screen_code" });
    }
    const locked = await refusal(
      invoke(
        "screen.pair",
        { code: String(started.code), name: "TV" },
        context(guesser, { desk: DESK }),
      ),
    );
    expect(locked.details).toMatchObject({ rule: "screen_pair_locked" });
  });

  it("limits how many pairings one address asks for", async () => {
    const tv = new Tv("192.0.2.14");
    for (let i = 0; i < 10; i++) await tv.desk("screen.pairStart");
    const limited = await refusal(tv.desk("screen.pairStart"));
    expect(limited.code).toBe("rate_limited");
    // Another address is not counted with it.
    await new Tv("192.0.2.15").desk("screen.pairStart");
    // Counted by a keyed hash: no pairing row holds the address (stage 23 criterion 14).
    const results = await rawSql.all("SELECT * FROM core_screen_pairing");
    expect(results.length).toBeGreaterThan(10);
    expect(JSON.stringify(results)).not.toContain("192.0.2.14");
  });

  it("is refused at /enrol and by device.enrol: a screen is paired, never enrolled", async () => {
    const enrol = await refusal(
      invoke("device.enrol", { name: "TV", use: "screen" }, context(admin, { desk: DESK })),
    );
    expect(enrol.details).toMatchObject({ rule: "device_use" });
  });
});

describe("what a screen shows and reads", () => {
  it("staff with screens:control show a view; the screen reads it live, with exactly its arguments", async () => {
    const { tv, deviceId } = await paired();
    expect(await tv.call("screen.current")).toMatchObject({ showing: null });
    const events: CommitEvent[] = [];
    const shown = await invoke(
      "screen.show",
      { deviceId, view: `${PACK}.class`, args: { classId: "cls_a" } },
      context(admin, { onCommitted: (e) => events.push(e) }),
    );
    expect(shown.showing).toMatchObject({ view: `${PACK}.class`, args: { classId: "cls_a" } });
    // The screen's page hears at once.
    expect(events.flatMap((e) => e.topics)).toContain(`screen.device=${deviceId}`);
    const live = liveRead();
    const current = await tv.call("screen.current", {}, live);
    expect(current.showing).toMatchObject({
      view: `${PACK}.class`,
      block: `${PACK}-class`,
      read: `x.${PACK}.classRead`,
      args: { classId: "cls_a" },
      setBy: { kind: "staff" },
    });
    expect([...live.topics]).toEqual([`screen.device=${deviceId}`]);
    expect(live.caller).toEqual({ kind: "device", id: deviceId });
    // The view's read, with exactly those arguments (key order aside), runs as the screen.
    runs.length = 0;
    await tv.call(`x.${PACK}.classRead`, { classId: "cls_a" });
    expect(runs.map((r) => r.tool)).toEqual(["classRead"]);
    expect(runs[0]?.caller).toMatchObject({ actor: "device", device: { deviceId } });
  });

  it("refuses class B to a screen showing class A, and a view it is not showing", async () => {
    const { tv, deviceId } = await paired();
    await show(admin, deviceId, `${PACK}.class`, { classId: "cls_a" });
    const other = await refusal(tv.call(`x.${PACK}.classRead`, { classId: "cls_b" }));
    expect(other.details).toMatchObject({ rule: "screen_view" });
    const more = await refusal(tv.call(`x.${PACK}.classRead`, { classId: "cls_a", block: 2 }));
    expect(more.details).toMatchObject({ rule: "screen_view" });
    const notShown = await refusal(tv.call(`x.${PACK}.boardRead`));
    expect(notShown.details).toMatchObject({ rule: "screen_view" });
    // Audited as the screen's, its input not kept.
    const audit = await rawSql.first<{ actor: string; outcome: string; input: string }>(
      "SELECT actor, outcome, input FROM core_audit WHERE operation = ? AND user_id = ? ORDER BY at DESC",
      `x.${PACK}.classRead`,
      deviceId,
    );
    expect({ ...audit, input: jsonColumn(audit?.input) }).toEqual({
      actor: "device",
      outcome: "forbidden",
      input: null,
    });
  });

  it("checks the view is installed and its arguments parse", async () => {
    const { deviceId } = await paired();
    const missing = await refusal(show(admin, deviceId, `${PACK}.nothing`));
    expect(missing.details).toMatchObject({ rule: "screen_view" });
    const bad = await refusal(show(admin, deviceId, `${PACK}.class`, { classId: 3 }));
    expect(bad.details).toMatchObject({ rule: "screen_args" });
  });

  it("is staff's with screens:control: a member without it is refused, granted it may", async () => {
    const { deviceId } = await paired();
    const refused = await refusal(show(member, deviceId, `${PACK}.board`));
    expect(refused.code).toBe("forbidden");
    const ok = await show({ ...controller }, deviceId, `${PACK}.board`);
    expect(ok.showing?.view).toBe(`${PACK}.board`);
  });

  it("a screen selects a view about nobody itself, never a person's, never for another screen", async () => {
    const { tv, deviceId } = await paired();
    const other = await paired();
    const events: CommitEvent[] = [];
    const selected = await invokeByName(
      "screen.select",
      { view: `${PACK}.class`, args: { classId: "cls_c", block: 1 } },
      { ...tv.deviceCtx(), onCommitted: (e: CommitEvent) => events.push(e) },
    );
    expect(selected).toMatchObject({ showing: { setBy: { kind: "screen" } } });
    expect(events.flatMap((e) => e.topics)).toContain(`screen.device=${deviceId}`);
    // It then reads that view, with those arguments only.
    await tv.call(`x.${PACK}.classRead`, { block: 1, classId: "cls_c" });
    // A view about one person is staff's to show.
    const person = await refusal(
      tv.call("screen.select", { view: `${PACK}.client`, args: { personId: "per_1" } }),
    );
    expect(person.details).toMatchObject({ rule: "screen_self_select" });
    // Never another screen's.
    const theirs = await refusal(
      tv.call("screen.select", { view: `${PACK}.board`, deviceId: other.deviceId }),
    );
    expect(theirs.details).toMatchObject({ rule: "screen_own" });
    const otherNow = await other.tv.call("screen.current");
    expect(otherNow.showing).toBeNull();
    // Staff still put the person view on it, and then the screen reads it.
    await show(admin, deviceId, `${PACK}.client`, { personId: "per_1" });
    await tv.call(`x.${PACK}.clientRead`, { personId: "per_1" });
    const someoneElse = await refusal(tv.call(`x.${PACK}.clientRead`, { personId: "per_2" }));
    expect(someoneElse.details).toMatchObject({ rule: "screen_view" });
  });

  it("runs a timer over what it shows, and a replay never undoes what staff did meanwhile", async () => {
    const { tv, deviceId } = await paired();
    await show(admin, deviceId, `${PACK}.class`, { classId: "cls_a" });
    const before = await tv.call("screen.current");
    const timer = { mode: "intervals", startedAt: "2026-12-09T09:00:00.000Z" };
    // Only a view that declares `over` runs over another.
    const notOver = await refusal(
      tv.call("screen.select", { over: { view: `${PACK}.board`, args: {} } }),
    );
    expect(notOver.details).toMatchObject({ rule: "screen_over" });
    const ran = await tv.call("screen.select", {
      over: { view: `${PACK}.timer`, args: timer },
      basis: before.version,
    });
    expect(ran.showing).toMatchObject({ view: `${PACK}.class`, args: { classId: "cls_a" } });
    expect(ran.over).toMatchObject({ view: `${PACK}.timer`, args: timer });
    const now = await tv.call("screen.current");
    expect(now.version).toBe(ran.version);
    expect(now.version).not.toBe(before.version);
    expect(now.over).toMatchObject({ read: `x.${PACK}.timerRead`, block: `${PACK}-timer` });
    // It reads both, each with exactly its arguments.
    await tv.call(`x.${PACK}.classRead`, { classId: "cls_a" });
    await tv.call(`x.${PACK}.timerRead`, timer);
    const otherTimer = await refusal(tv.call(`x.${PACK}.timerRead`, { mode: "countdown" }));
    expect(otherTimer.details).toMatchObject({ rule: "screen_view" });
    // Staff put a board up and stop the timer while the TV is offline: its replay is refused.
    const staff = await invoke(
      "screen.show",
      { deviceId, view: `${PACK}.board`, over: null },
      context(admin, { desk: DESK }),
    );
    expect(staff).toMatchObject({ showing: { view: `${PACK}.board` }, over: null });
    const replay = await refusal(
      tv.call("screen.select", {
        view: `${PACK}.class`,
        args: { classId: "cls_a", block: 2 },
        basis: now.version,
      }),
    );
    expect(replay.details).toMatchObject({ rule: "screen_moved" });
    const after = await tv.call("screen.current");
    expect(after.showing).toMatchObject({ view: `${PACK}.board` });
    expect(after.over).toBeNull();
    await refusal(tv.call(`x.${PACK}.timerRead`, timer));
  });

  it("a revoked screen gets nothing", async () => {
    const { tv, deviceId } = await paired();
    await show(admin, deviceId, `${PACK}.board`);
    await invoke("device.revoke", { deviceId }, context(admin, { desk: DESK }));
    for (const name of ["screen.current", "device.heartbeat", `x.${PACK}.boardRead`]) {
      const refused = await refusal(tv.call(name));
      expect(refused.details).toMatchObject({ rule: "device_not_enrolled" });
    }
    const showing = await refusal(show(admin, deviceId, `${PACK}.board`));
    expect(showing.details).toMatchObject({ rule: "device_revoked" });
  });

  it("reaches nothing else (registry walk; device-caller.test.ts walks a role device past these)", async () => {
    const { tv, deviceId } = await paired();
    await show(admin, deviceId, `${PACK}.board`);
    const everything: AnyOperation[] = [
      ...coreRegistry.list(),
      ...releasePackTools,
      ...(await loadExtensionOperations(db.query)),
    ];
    const reached: string[] = [];
    for (const op of everything) {
      try {
        await invokeOperation(op, {}, tv.deviceCtx());
        reached.push(op.name);
      } catch (error) {
        const code = (error as { code?: string }).code;
        // Told no such operation exists, forbidden, or (its own calls) a bad input.
        expect([op.name, code]).toEqual([
          op.name,
          expect.stringMatching(/^(unknown_operation|forbidden|invalid_input)$/),
        ]);
        if (code === "invalid_input") reached.push(op.name);
      }
    }
    expect([...new Set(reached)].sort()).toEqual(
      [
        "device.heartbeat",
        "screen.current",
        "screen.picture",
        "screen.select",
        `x.${PACK}.boardRead`,
      ].sort(),
    );
    // Its staff calls are not a device's: screen.show and screen.list are refused.
    for (const name of ["screen.show", "screen.list", "screen.pair"]) {
      const refused = await refusal(tv.call(name, {}));
      expect(refused.code).toBe("unknown_operation");
    }
  });

  it("lists the screens and the views for staff", async () => {
    const { deviceId, name } = await paired();
    await show(admin, deviceId, `${PACK}.board`);
    const listed = await invoke("screen.list", {}, context(admin));
    // The host's time comes with the list: the staff screen times a timer by it, not its own clock.
    expect(Math.abs(Date.parse(listed.now) - Date.now())).toBeLessThan(60_000);
    expect(listed.screens.find((s) => s.id === deviceId)).toMatchObject({
      name,
      paired: true,
      showing: { view: `${PACK}.board` },
    });
    expect(listed.views.filter((v) => v.key.startsWith(`${PACK}.`))).toEqual([
      { key: `${PACK}.board`, label: "Board", description: null, selfSelect: true, over: false },
      { key: `${PACK}.class`, label: "Class", description: null, selfSelect: true, over: false },
      { key: `${PACK}.client`, label: "Client", description: null, selfSelect: false, over: false },
      { key: `${PACK}.timer`, label: "Timer", description: null, selfSelect: true, over: true },
    ]);
  });
});

describe("a screen's settings and its remote (stage 83 step 5)", () => {
  it("staff set its home view, quiet hours and slide interval; the screen reads them with what it shows", async () => {
    const { tv, deviceId } = await paired();
    const events: CommitEvent[] = [];
    const set = (await invokeByName(
      "screen.configure",
      {
        deviceId,
        homeView: `${PACK}.class`,
        homeArgs: { classId: "cls_home" },
        idle: { from: "22:00", until: "05:30" },
        intervalSeconds: 20,
      },
      { ...context(controller), onCommitted: (e: CommitEvent) => events.push(e) },
    )) as { deviceId: string; settings: Record<string, unknown> };
    expect(set).toEqual({
      deviceId,
      settings: {
        home: { view: `${PACK}.class`, label: "Class", args: { classId: "cls_home" } },
        idle: { from: "22:00", until: "05:30" },
        intervalSeconds: 20,
      },
    });
    // The screen hears at once.
    expect(events.flatMap((e) => e.topics)).toContain(`screen.device=${deviceId}`);
    await show(admin, deviceId, `${PACK}.board`);
    const now = await tv.call("screen.current");
    expect(now).toMatchObject({
      showing: { view: `${PACK}.board`, block: `${PACK}-board`, export: "BoardView" },
      settings: set.settings,
    });
    expect(typeof now.zone).toBe("string");
    expect(typeof now.now).toBe("string");
    const listed = (await invoke("screen.list", {}, context(controller))).screens.find(
      (s) => s.id === deviceId,
    );
    expect(listed?.settings).toEqual(set.settings);
    // Set again, it replaces all three: no home and no quiet hours, the interval by default.
    const cleared = await invoke("screen.configure", { deviceId }, context(controller));
    expect(cleared.settings).toEqual({ home: null, idle: null, intervalSeconds: 15 });
  });

  it("are staff's with screens:control: a member is refused by hand, through the assistant and over MCP, and nothing changes", async () => {
    const { deviceId } = await paired();
    const set = await invoke(
      "screen.configure",
      { deviceId, intervalSeconds: 30 },
      context(controller),
    );
    for (const [who, ctx] of [
      ["member", context(member)],
      ["assistant", context(member, { actor: "assistant", origin: { surface: "assistant" } })],
      ["mcp", context(member, { actor: "mcp", origin: { surface: "mcp" } })],
    ] as const) {
      expect(
        (await refusal(invoke("screen.configure", { deviceId, intervalSeconds: 5 }, ctx))).code,
        who,
      ).toBe("forbidden");
      expect((await refusal(invoke("screen.list", {}, ctx))).code, who).toBe("forbidden");
    }
    const listed = (await invoke("screen.list", {}, context(controller))).screens.find(
      (s) => s.id === deviceId,
    );
    expect(listed?.settings).toEqual(set.settings);
  });

  it("configures a paired screen only: another id is not found", async () => {
    for (const deviceId of ["dev_01NOSUCHSCREEN000000000000", admin.id]) {
      expect(
        (await refusal(invoke("screen.configure", { deviceId }, context(controller)))).code,
        deviceId,
      ).toBe("not_found");
    }
  });

  it("refuses arguments without a view, a home view that is not installed, and bad hours", async () => {
    const { deviceId } = await paired();
    const args = await refusal(
      invoke(
        "screen.configure",
        { deviceId, homeArgs: { classId: "x" } } as never,
        context(controller),
      ),
    );
    expect(args.details).toMatchObject({ rule: "screen_args" });
    const missing = await refusal(
      invoke("screen.configure", { deviceId, homeView: `${PACK}.nothing` }, context(controller)),
    );
    expect(missing.details).toMatchObject({ rule: "screen_view" });
    const badArgs = await refusal(
      invoke(
        "screen.configure",
        { deviceId, homeView: `${PACK}.class`, homeArgs: { classId: 3 } },
        context(controller),
      ),
    );
    expect(badArgs.details).toMatchObject({ rule: "screen_args" });
    for (const idle of [
      { from: "22:00", until: "22:00" },
      { from: "25:00", until: "05:00" },
    ]) {
      const refused = await refusal(
        invoke("screen.configure", { deviceId, idle }, context(controller)),
      );
      expect(refused.code).toBe("invalid_input");
    }
    const interval = await refusal(
      invoke("screen.configure", { deviceId, intervalSeconds: 2 }, context(controller)),
    );
    expect(interval.code).toBe("invalid_input");
    const member_ = await refusal(invoke("screen.configure", { deviceId }, context(member)));
    expect(member_.code).toBe("forbidden");
  });

  it("the remote pages through a view: each page it chooses is the only one it may read", async () => {
    const { tv } = await paired();
    for (const block of [0, 1, 2]) {
      await tv.call("screen.select", { view: `${PACK}.class`, args: { classId: "cls_p", block } });
      await tv.call(`x.${PACK}.classRead`, { classId: "cls_p", block });
      if (block > 0) {
        const before = await refusal(
          tv.call(`x.${PACK}.classRead`, { classId: "cls_p", block: block - 1 }),
        );
        expect(before.details).toMatchObject({ rule: "screen_view" });
      }
    }
    // From the page back to its list: a view's other arguments.
    await tv.call("screen.select", { view: `${PACK}.board` });
    const now = await tv.call("screen.current");
    expect(now.showing).toMatchObject({ view: `${PACK}.board`, setBy: { kind: "screen" } });
    // And never a view that is not installed.
    const nothing = await refusal(tv.call("screen.select", { view: `${PACK}.nothing` }));
    expect(nothing.details).toMatchObject({ rule: "screen_view" });
  });
});

describe("the pictures a screen's slides name (issue #851)", () => {
  const bucket = localBucket();
  const store: MediaStore = {
    put: async (key, bytes, type) => {
      await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
    },
    get: async (key) => {
      const object = await bucket.get(key);
      return object ? { body: object.body, size: object.size } : null;
    },
    delete: async (keys) => {
      await bucket.delete(keys);
    },
  };
  /** A PNG header (signature, IHDR) and some bytes: enough for the host to know it. */
  const png = () => {
    const bytes = new Uint8Array(64);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, 40);
    view.setUint32(20, 30);
    bytes[63] = 7;
    return bytes;
  };
  const upload = (name: string, bytes: Uint8Array) =>
    invoke(
      "media.upload",
      { name, alt: "The hall" },
      context(admin, { media: store, upload: { bytes } } as never),
    ) as Promise<{ id: string }>;

  it("a paired screen is handed a live picture of the library, as base64 with its type", async () => {
    const { tv } = await paired();
    const bytes = png();
    const picture = await upload("hall.png", bytes);
    const answer = (await tv.call("screen.picture", { id: picture.id }, undefined, store)) as {
      type: string;
      data: string;
    };
    expect(answer.type).toBe("image/png");
    const back = Uint8Array.from(atob(answer.data), (c) => c.charCodeAt(0));
    expect([...back]).toEqual([...bytes]);
  });

  it("never a file, a deleted picture or one that does not exist", async () => {
    const { tv } = await paired();
    const pdf = await upload("terms.pdf", new TextEncoder().encode("%PDF-1.4 fixture"));
    expect((await refusal(tv.call("screen.picture", { id: pdf.id }, undefined, store))).code).toBe(
      "not_found",
    );
    const gone = await upload("old.png", png());
    await invoke("media.delete", { id: gone.id }, context(admin, { media: store } as never));
    expect((await refusal(tv.call("screen.picture", { id: gone.id }, undefined, store))).code).toBe(
      "not_found",
    );
    expect(
      (await refusal(tv.call("screen.picture", { id: "med_nothere" }, undefined, store))).code,
    ).toBe("not_found");
  });

  it("only a paired screen: not a browser that is not one, and not staff", async () => {
    const picture = await upload("door.png", png());
    const stranger = new Tv("192.0.2.250");
    expect(
      (await refusal(stranger.call("screen.picture", { id: picture.id }, undefined, store))).code,
    ).toBeTruthy();
    const staff = await refusal(
      invoke("screen.picture" as never, { id: picture.id } as never, context(admin)),
    );
    expect(staff.code).toBeTruthy();
  });
});

describe("only a shipped pack declares screen views", () => {
  it("check and install refuse a runtime extension's", async () => {
    const now = new Date().toISOString();
    const id = extId("svrun");
    const copy = { ...MANIFEST, id } as typeof MANIFEST;
    copy.tools = Object.fromEntries(
      Object.entries(MANIFEST.tools).map(([name, t]) => [
        name,
        { ...t, ...(t.permission ? { permission: String(t.permission).replace(PACK, id) } : {}) },
      ]),
    ) as typeof MANIFEST.tools;
    copy.screenViews = Object.fromEntries(
      Object.entries(MANIFEST.screenViews ?? {}).map(([name, v]) => [
        name,
        { ...v, block: v.block.replace(PACK, id) },
      ]),
    );
    const runtime = await checkManifest(db.query, id, copy, now, { source: "runtime" });
    expect(runtime.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "outside_audience", path: "screenViews.board" }),
      ]),
    );
    const shipped = await checkManifest(db.query, id, copy, now, { source: "shipped" });
    expect(shipped.issues.filter((i) => i.path.startsWith("screenViews"))).toEqual([]);
  });
});
