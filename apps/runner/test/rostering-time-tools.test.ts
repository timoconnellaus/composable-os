// Stage 58 step 5 (ADRs 0850, 0851 and 0853): Rostering's time and leave tools on the real host
// and sandbox, where a tool's own operation calls act as the extension's account and the person is
// the tool's verified caller. Recording is off until its setting is on; a cleaner on the team role
// starts and finishes, enters and withdraws their own time; time that matches the roster within the
// tolerance setting is approved by the host, the rest waits for a rosterer, who approves it changed
// or sends it back; leave of a type pay sets is asked for, approved with the shifts it covers
// offered, and the balance follows. Every tool but the list of leave types is a person's at the
// screen: an assistant and MCP are refused whatever is granted, and saving a leave type waits for
// a person. Nobody but a rosterer reads anyone's time; nobody but pay sets a balance. No note, why
// or amount reaches the audit log.
//
// Clocks: a tool's own calls read the real clock, so shifts and entries are placed from now.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  newId,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { atLocal } from "./at-local.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, host, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = {
  bookings: packFiles("bookings"),
  rostering: packFiles("rostering"),
};
const OURS = new Set(Object.keys(files));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "bookings", version: "0.1.0" },
    { id: "rostering", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const integrations = integrationRuntime(env);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ZONE = "Australia/Sydney";
const SHIFT = "rostering.shift";
const DUTY = "rostering.duty";
const MANAGE = "rostering:manage";
const PAY = "rostering:pay";

let admin: ActingUser;
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
  ...extra,
});
const asUser = (user: ActingUser, extra: Partial<InvocationContext> = {}) =>
  staff({ user, ...extra });
const ai = (user: ActingUser) =>
  asUser(user, { actor: "assistant", origin: { surface: "assistant" } });
const mcp = (user: ActingUser) => asUser(user, { actor: "mcp", origin: { surface: "mcp" } });
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;

async function account(name: string, role: "member" | "viewer"): Promise<ActingUser> {
  const id = newId("user");
  const email = `${unique("staff")}@example.com`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, 1, ?, ?, ?)",
  )
    .bind(id, name, email, now, now, role)
    .run();
  return { id, email, name, role };
}
async function teamMember(name: string): Promise<ActingUser> {
  const user = await account(name, "member");
  await run("user.setPackRole", { id: user.id, role: "rostering.team" }, staff());
  return { ...user, role: "viewer" };
}
const grant = (user: ActingUser, permissions: string[]) =>
  run("user.setPermissions", { id: user.id, permissions }, staff());

/** A whole minute `inMs` from now. */
const minuteFrom = (inMs: number) => Math.floor((Date.now() + inMs) / MINUTE) * MINUTE;
/** A one-off duty shift from `startMs` (epoch ms) for `lengthMs`, worked by `user`. */
async function dutyShift(startMs: number, user: string | null, lengthMs = HOUR): Promise<string> {
  return create(SHIFT, {
    duty,
    startsAt: new Date(startMs).toISOString(),
    endsAt: new Date(startMs + lengthMs).toISOString(),
    timezone: ZONE,
    ...(user ? { staff: user } : {}),
  });
}
const parts = (ms: number) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
/** A local date-time in the organisation's zone, YYYY-MM-DDTHH:MM. */
const local = (ms: number) => {
  const p = parts(ms);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const localDate = (ms: number) => local(ms).slice(0, 10);

async function noticesFor(user: ActingUser, since: string) {
  return (
    await env.DB.prepare(
      "SELECT title, body FROM core_notifications WHERE user_id = ? AND created_at >= ? ORDER BY created_at",
    )
      .bind(user.id, since)
      .all<{ title: string; body: string | null }>()
  ).results;
}
/** What refused a call: the host operation's rule and code, through the tool that asked it. */
async function refused(call: Promise<unknown>): Promise<{ code: string; rule: unknown }> {
  const e = (await refusal(call)) as {
    code: string;
    inner?: string;
    details?: { rule?: unknown; details?: { rule?: unknown } };
  };
  return { code: e.inner ?? e.code, rule: e.details?.details?.rule ?? e.details?.rule };
}
const setSettings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "rostering", values }, staff());

type Entry = {
  id: string;
  state: string;
  approval: { by: string } | null;
  recorded: unknown;
  rejectedWhy: string | null;
};

let duty: string;
let cleaner: ActingUser;
let rosterer: ActingUser;
let payer: ActingUser;
let other: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "rostering"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff()).catch(() => undefined);
  duty = await create(DUTY, { name: unique("Cleaning"), place: "Main floor" });
  cleaner = await teamMember("Cleaner Sam");
  other = await teamMember("Cleaner Ann");
  rosterer = await account("Rosterer Ria", "member");
  await grant(rosterer, [MANAGE]);
  payer = await account("Payroll Pat", "member");
  await grant(payer, [PAY]);
}, 120_000);

describe("recording time is the business's switch", () => {
  it("is off until its setting is on, and the settings are a person's to change", async () => {
    const off = await refused(run("x.rostering.clockIn", {}, asUser(cleaner)));
    expect(off.rule).toBe("time_not_recorded");
    // An assistant's change of the switch waits for a person.
    const asked = await refused(
      run(
        "extensionSettings.update",
        { extension: "rostering", values: { recordsTime: true } },
        ai(admin),
      ),
    );
    expect(asked.code).toBe("pending_approval");
    await setSettings({ recordsTime: true });
    const mine = await run<{ items: unknown[]; open: unknown }>(
      "x.rostering.myTime",
      {},
      asUser(cleaner),
    );
    expect(mine.open).toBeNull();
  });
});

describe("the team record their own time", () => {
  it("start on the shift under way, finish, and it waits when it differs from the roster", async () => {
    const shift = await dutyShift(minuteFrom(-20 * MINUTE), cleaner.id);
    const started = await run<{ entry: Entry & { against: { id: string } }; proposed: boolean }>(
      "x.rostering.clockIn",
      { key: unique("start-key-0123456789") },
      asUser(cleaner),
    );
    expect(started.proposed).toBe(true);
    expect(started.entry.against.id).toBe(shift);
    expect(started.entry.state).toBe("open");
    // A second start while one is open is refused.
    expect(
      (await refused(run("x.rostering.clockIn", { against: null }, asUser(cleaner)))).rule,
    ).toBe("time_open");
    await new Promise((r) => setTimeout(r, 1100));
    const finished = await run<{ entry: Entry }>("x.rostering.clockOut", {}, asUser(cleaner));
    // Started 20 minutes late and finished 40 early: it waits for a rosterer.
    expect(finished.entry.state).toBe("waiting");
  });

  it("entered afterwards within the tolerance is approved by the host; outside it, it waits", async () => {
    const at = atLocal(-2, 12, ZONE);
    const shift = await dutyShift(at, cleaner.id);
    const matched = await run<{ entry: Entry }>(
      "x.rostering.enterTime",
      {
        startsAt: local(at + 3 * MINUTE),
        endsAt: local(at + HOUR),
        against: { object: SHIFT, id: shift },
      },
      asUser(cleaner),
    );
    expect(matched.entry.state).toBe("approved");
    expect(matched.entry.approval?.by).toBe("host");
    // The tolerance is the setting: at 0, three minutes late waits.
    await setSettings({ matchMinutes: 0 });
    try {
      const later = atLocal(-3, 12, ZONE);
      const laterShift = await dutyShift(later, cleaner.id);
      const waits = await run<{ entry: Entry }>(
        "x.rostering.enterTime",
        {
          startsAt: local(later + 3 * MINUTE),
          endsAt: local(later + HOUR),
          against: { object: SHIFT, id: laterShift },
          note: "Bus late",
        },
        asUser(cleaner),
      );
      expect(waits.entry.state).toBe("waiting");
      // Their own, before approval: corrected and withdrawn.
      await run("x.rostering.editTime", { id: waits.entry.id, breakMinutes: 5 }, asUser(cleaner));
      await run("x.rostering.withdrawTime", { id: waits.entry.id }, asUser(cleaner));
    } finally {
      await setSettings({ matchMinutes: null });
    }
    // How far back time may be entered is the setting.
    const old = await refused(
      run(
        "x.rostering.enterTime",
        { startsAt: local(atLocal(-20, 12, ZONE)), endsAt: local(atLocal(-20, 13, ZONE)) },
        asUser(cleaner),
      ),
    );
    expect(old.rule).toBe("time_too_old");
  });
});

describe("a rosterer approves what differs", () => {
  it("reads what waits beside the roster, approves it changed, sends one back; the person is told", async () => {
    const since = new Date().toISOString();
    const at = atLocal(-4, 12, ZONE);
    const shift = await dutyShift(at, cleaner.id);
    const late = await run<{ entry: Entry }>(
      "x.rostering.enterTime",
      {
        startsAt: local(at + 20 * MINUTE),
        endsAt: local(at + HOUR),
        against: { object: SHIFT, id: shift },
      },
      asUser(cleaner),
    );
    const otherWork = await run<{ entry: Entry }>(
      "x.rostering.enterTime",
      { startsAt: local(at + 2 * HOUR), endsAt: local(at + 3 * HOUR), against: null },
      asUser(cleaner),
    );
    const waiting = await run<{
      items: { entry: { id: string }; startMinutes: number | null; unrostered: boolean }[];
    }>("x.rostering.timeWaiting", { account: cleaner.id }, asUser(rosterer));
    const row = waiting.items.find((i) => i.entry.id === late.entry.id);
    expect(row?.startMinutes).toBe(20);
    expect(waiting.items.find((i) => i.entry.id === otherWork.entry.id)?.unrostered).toBe(true);
    const diff = await run<{ items: unknown[] }>(
      "x.rostering.differences",
      { from: localDate(at), to: localDate(at + 3 * HOUR), account: cleaner.id },
      asUser(rosterer),
    );
    expect(diff.items.length).toBeGreaterThanOrEqual(2);
    const approved = await run<{ approved: Entry[] }>(
      "x.rostering.approveTime",
      {
        ids: [late.entry.id],
        changes: [{ id: late.entry.id, startsAt: local(at + 10 * MINUTE) }],
      },
      asUser(rosterer),
    );
    expect(approved.approved[0]?.recorded).not.toBeNull();
    const back = await run<{ entry: Entry }>(
      "x.rostering.rejectTime",
      { id: otherWork.entry.id, why: "Which job was this?" },
      asUser(rosterer),
    );
    expect(back.entry.state).toBe("rejected");
    const told = (await noticesFor(cleaner, since)).map((n) => n.title);
    expect(told).toContain("Your recorded time was approved with changes");
    expect(told).toContain("Your recorded time was sent back");
    // The person reads why in My time; the notice never says it.
    const mine = await run<{ items: Entry[] }>(
      "x.rostering.myTime",
      { from: localDate(at), to: localDate(at + 3 * HOUR) },
      asUser(cleaner),
    );
    expect(mine.items.find((e) => e.id === otherWork.entry.id)?.rejectedWhy).toBe(
      "Which job was this?",
    );
    expect(JSON.stringify(await noticesFor(cleaner, since))).not.toContain("Which job");
    // Reopened while its period is open; entered for someone who forgot.
    await run(
      "x.rostering.reopenTime",
      { id: late.entry.id, why: "Check the start" },
      asUser(rosterer),
    );
    const forOther = await run<{ entry: Entry & { how: string } }>(
      "x.rostering.enterTimeFor",
      {
        account: other.id,
        startsAt: local(at),
        endsAt: local(at + HOUR),
        why: "No phone that day",
      },
      asUser(rosterer),
    );
    expect(forOther.entry).toMatchObject({ how: "by_approver", state: "waiting" });
  });

  it("someone who does not roster reads nobody's time and approves nothing", async () => {
    for (const name of ["x.rostering.timeWaiting", "x.rostering.leavePending"]) {
      expect((await refused(run(name, {}, asUser(other)))).code, name).toBe("forbidden");
    }
    expect(
      (
        await refused(
          run(
            "x.rostering.differences",
            { from: localDate(Date.now()), to: localDate(Date.now()) },
            asUser(payer),
          ),
        )
      ).code,
    ).toBe("forbidden");
    expect(
      (await refused(run("x.rostering.approveTime", { ids: ["tme_x"] }, asUser(other)))).code,
    ).toBe("forbidden");
    // A rosterer never approves their own time.
    const at = atLocal(-5, 12, ZONE);
    const own = await run<{ entry: Entry }>(
      "x.rostering.enterTime",
      { startsAt: local(at), endsAt: local(at + HOUR), against: null },
      asUser(rosterer),
    );
    const ownRefused = await refused(
      run("x.rostering.approveTime", { ids: [own.entry.id] }, asUser(rosterer)),
    );
    expect(ownRefused.code).toBe("forbidden");
  });
});

describe("leave", () => {
  it("pay sets a type and a balance; the cleaner asks; a rosterer approves and the shift is offered", async () => {
    const since = new Date().toISOString();
    const saved = await run<{ type: { id: string } }>(
      "x.rostering.saveLeaveType",
      { name: unique("Annual"), unit: "days", keepsBalance: true, belowZero: "refuse", paid: true },
      asUser(payer),
    );
    const type = saved.type.id;
    const types = await run<{ items: { id: string }[] }>(
      "x.rostering.leaveTypes",
      {},
      asUser(cleaner),
    );
    expect(types.items.map((t) => t.id)).toContain(type);
    await run(
      "x.rostering.setBalance",
      { account: cleaner.id, type, amount: 500, note: "Opening balance" },
      asUser(payer),
    );
    await run(
      "x.rostering.adjustBalance",
      { account: cleaner.id, type, amount: 100, note: "This fortnight" },
      asUser(payer),
    );
    // Only pay sets a balance: a rosterer is refused.
    expect(
      (
        await refused(
          run(
            "x.rostering.setBalance",
            { account: cleaner.id, type, amount: 1, note: "No" },
            asUser(rosterer),
          ),
        )
      ).code,
    ).toBe("forbidden");
    const shiftAt = atLocal(5, 12, ZONE);
    const shift = await dutyShift(shiftAt, cleaner.id);
    const day = localDate(shiftAt);
    const asked = await run<{
      request: { id: string };
      balance: number;
      balanceAfter: number;
      shiftCount: number;
    }>(
      "x.rostering.requestLeave",
      { type, startDate: day, note: "A family wedding" },
      asUser(cleaner),
    );
    expect(asked).toMatchObject({ balance: 600, balanceAfter: 500, shiftCount: 1 });
    const pending = await run<{ items: { id: string }[] }>(
      "x.rostering.leavePending",
      {},
      asUser(rosterer),
    );
    expect(pending.items.map((p) => p.id)).toContain(asked.request.id);
    const approved = await run<{
      offered: { id: string }[];
      uncovered: { id: string }[];
    }>("x.rostering.approveLeave", { id: asked.request.id }, asUser(rosterer));
    expect([...approved.offered, ...approved.uncovered].map((s) => s.id)).toContain(shift);
    expect((await get(SHIFT, shift)).staff ?? null).toBeNull();
    const mine = await run<{ items: { balance: number; type: { id: string } }[] }>(
      "x.rostering.myBalances",
      {},
      asUser(cleaner),
    );
    expect(mine.items.find((b) => b.type.id === type)?.balance).toBe(500);
    expect(
      (
        await run<{ items: { id: string }[] }>("x.rostering.myLeave", {}, asUser(cleaner))
      ).items.map((r) => r.id),
    ).toContain(asked.request.id);
    const told = (await noticesFor(cleaner, since)).map((n) => n.title);
    expect(told.some((t) => t.includes("leave is approved"))).toBe(true);
    expect(told.some((t) => t.includes("balance was set"))).toBe(true);
    expect(JSON.stringify(await noticesFor(cleaner, since))).not.toMatch(/wedding|500|600/);
    // Everyone's balances are pay's; the cleaner reads only their own.
    const all = await run<{ items: { account: string }[] }>(
      "x.rostering.leaveBalances",
      {},
      asUser(payer),
    );
    expect(all.items.map((b) => b.account)).toContain(cleaner.id);
    expect((await refused(run("x.rostering.leaveBalances", {}, asUser(cleaner)))).code).toBe(
      "forbidden",
    );
    // Declined, asked for someone, cancelled once approved.
    const second = await run<{ request: { id: string } }>(
      "x.rostering.requestLeave",
      { type, startDate: localDate(atLocal(9, 12, ZONE)) },
      asUser(cleaner),
    );
    await run(
      "x.rostering.declineLeave",
      { id: second.request.id, why: "Short-staffed" },
      asUser(rosterer),
    );
    await run(
      "x.rostering.setBalance",
      { account: other.id, type, amount: 300, note: "Opening" },
      asUser(payer),
    );
    const phoned = await run<{ request: { id: string; account: string; state: string } }>(
      "x.rostering.requestLeaveFor",
      { account: other.id, type, startDate: localDate(atLocal(10, 12, ZONE)), approve: true },
      asUser(rosterer),
    );
    expect(phoned.request).toMatchObject({ account: other.id, state: "approved" });
    const cancelled = await run<{ request: { state: string } }>(
      "x.rostering.cancelApprovedLeave",
      { id: phoned.request.id, why: "Plans changed" },
      asUser(rosterer),
    );
    expect(cancelled.request.state).toBe("cancelled");
    const own = await run<{ request: { id: string } }>(
      "x.rostering.requestLeave",
      { type, startDate: localDate(atLocal(12, 12, ZONE)) },
      asUser(cleaner),
    );
    expect(
      (
        await run<{ request: { state: string } }>(
          "x.rostering.cancelLeave",
          { id: own.request.id },
          asUser(cleaner),
        )
      ).request.state,
    ).toBe("cancelled");
  });
});

describe("a person's own at the screen", () => {
  it("an assistant and MCP are refused every time and leave tool, whatever is granted", async () => {
    const tools: [string, Record<string, unknown>][] = [
      ["clockIn", {}],
      ["clockOut", {}],
      ["myTime", {}],
      [
        "enterTime",
        { startsAt: local(minuteFrom(-HOUR * 3)), endsAt: local(minuteFrom(-HOUR * 2)) },
      ],
      ["timeWaiting", {}],
      ["approveTime", { ids: ["tme_x"] }],
      ["requestLeave", { type: "lvt_x", startDate: localDate(Date.now()) }],
      ["myLeave", {}],
      ["myBalances", {}],
      ["leavePending", {}],
      ["leaveBalances", {}],
      ["setBalance", { account: cleaner.id, type: "lvt_x", amount: 1, note: "x" }],
    ];
    for (const [name, input] of tools) {
      for (const [label, ctx] of [
        ["assistant", ai(admin)],
        ["mcp", mcp(admin)],
      ] as const) {
        const error = await refused(run(`x.rostering.${name}`, input, ctx));
        expect(["forbidden", "unknown_operation"], `${name} ${label}`).toContain(error.code);
      }
    }
    // Reading the kinds of leave is open to an assistant; drafting one waits for pay.
    await run("x.rostering.leaveTypes", {}, ai(cleaner));
    const drafted = await refused(
      run(
        "x.rostering.saveLeaveType",
        { name: unique("Personal"), unit: "hours", keepsBalance: false, paid: true },
        ai(admin),
      ),
    );
    expect(drafted.code).toBe("pending_approval");
  });

  it("no note, why or amount reaches the audit log", async () => {
    const { results } = await env.DB.prepare(
      "SELECT input, result FROM core_audit WHERE operation LIKE 'x.rostering.%' OR operation LIKE 'staffing.time.%' OR operation LIKE 'staffing.leave.%'",
    ).all<{ input: string | null; result: string | null }>();
    expect(results.length).toBeGreaterThan(0);
    const text = results.map((r) => `${r.input} ${r.result}`).join("\n");
    for (const secret of [
      "Bus late",
      "Which job was this?",
      "Check the start",
      "No phone that day",
      "A family wedding",
      "Short-staffed",
      "Plans changed",
      "Opening balance",
      "This fortnight",
    ]) {
      expect(text, secret).not.toContain(secret);
    }
  });
});
