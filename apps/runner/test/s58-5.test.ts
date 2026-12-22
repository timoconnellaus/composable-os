// Stage 58 step 5 on the shipped Rostering pack in the real host and sandbox: the team records
// time and asks for leave through Rostering's tools once the business switches recording on in
// Rostering's settings; whoever rosters approves time and leave; a pay holder keeps the leave
// types and balances; an assistant never makes a person's call. The host's rules are tested in
// packages/core; here, that the pack's tools, settings and permissions reach them.
//
// Clocks: a tool's own calls read the real clock, so dates are placed from now.

import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  newId,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = { rostering: packFiles("rostering") };
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in files)),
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
const DAY = 24 * 60 * 60_000;
const ZONE = "Australia/Sydney";
const MANAGE = "rostering:manage";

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
const asAssistant = (user: ActingUser) =>
  asUser(user, { actor: "assistant", origin: { surface: "assistant" } });
const asMcp = (user: ActingUser) => asUser(user, { actor: "mcp", origin: { surface: "mcp" } });

/** The rule a refusal names, whether the tool or the host's operation inside it refused. */
const rule = async (promise: Promise<unknown>) => {
  const e = await refusal(promise);
  const details = (e.details ?? {}) as Record<string, unknown>;
  const inner = (details.details ?? {}) as Record<string, unknown>;
  return String(inner.rule ?? details.rule ?? details.code ?? e.code);
};
const code = async (promise: Promise<unknown>) => (await refusal(promise)).code;

async function account(name: string, role: "member" | "viewer"): Promise<ActingUser> {
  const id = newId("user");
  const email = `${unique("staff")}@example.com`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, ?)",
    id,
    name,
    email,
    now,
    now,
    role,
  );
  return { id, email, name, role };
}
/** A cleaner: the rostered team role and nothing else. */
async function cleaner(name: string): Promise<ActingUser> {
  const user = await account(name, "member");
  await run("user.setPackRole", { id: user.id, role: "rostering.team" }, staff());
  return { ...user, role: "viewer" };
}
const grant = (user: ActingUser, permissions: string[]) =>
  run("user.setPermissions", { id: user.id, permissions }, staff());
const settings = (values: Record<string, unknown>, ctx = staff()) =>
  run("extensionSettings.update", { extension: "rostering", values }, ctx);
const localDate = (inMs: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(Date.now() + inMs));
async function noticesFor(user: ActingUser, since: string) {
  const rows = await rawSql.all<{ title: string; body: string | null }>(
    "SELECT title, body FROM core_notifications WHERE user_id = ? AND created_at >= ? ORDER BY created_at",
    user.id,
    since,
  );
  return rows;
}

type Entry = { id: string; state: string };
type Mine = { open: Entry | null; items: Entry[] };
type Request = { id: string; state: string; total: number };

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  await run("extension.install", { id: "rostering", shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff()).catch(() => undefined);
}, 120_000);

describe("recording time through Rostering's tools (stage 58 step 5)", () => {
  it("is refused until the business switches it on in Rostering's settings; then a cleaner starts and finishes", async () => {
    const jo = await cleaner("Cleaner Jo");
    // Off by default: nothing changes for a business that does not record time.
    expect(await rule(run("x.rostering.clockIn", {}, asUser(jo)))).toBe("time_not_recorded");
    await settings({ recordsTime: true });
    await run("x.rostering.clockIn", { key: `start-${unique("k")}-0123456789` }, asUser(jo));
    let mine = await run<Mine>("x.rostering.myTime", {}, asUser(jo));
    expect(mine.open).not.toBeNull();
    // A second start while one is open is refused.
    expect(await rule(run("x.rostering.clockIn", {}, asUser(jo)))).toBe("time_open");
    await new Promise((r) => setTimeout(r, 1_200));
    await run("x.rostering.clockOut", {}, asUser(jo));
    mine = await run<Mine>("x.rostering.myTime", {}, asUser(jo));
    expect(mine.open).toBeNull();
    expect(mine.items.length).toBeGreaterThanOrEqual(1);
  });

  it("how far back time may be entered is Rostering's setting, read by the host", async () => {
    await settings({ recordsTime: true });
    const sam = await cleaner("Cleaner Sam");
    const old = localDate(-20 * DAY);
    const enter = () =>
      run(
        "x.rostering.enterTime",
        { startsAt: `${old}T09:00`, endsAt: `${old}T11:00`, against: null },
        asUser(sam),
      );
    // 14 days by default.
    expect(await rule(enter())).toBe("time_too_old");
    await settings({ recordsTime: true, enterDays: 30 });
    await enter();
    await settings({ recordsTime: true, enterDays: 14 });
  });

  it("an assistant or MCP never records or reads a person's time, whatever is granted", async () => {
    await settings({ recordsTime: true });
    const kim = await cleaner("Cleaner Kim");
    for (const ctx of [asAssistant(kim), asMcp(kim), asAssistant(admin)]) {
      expect(await code(run("x.rostering.clockIn", {}, ctx))).toBe("forbidden");
      expect(await code(run("x.rostering.myTime", {}, ctx))).toBe("forbidden");
      expect(await code(run("x.rostering.timeWaiting", {}, ctx))).toBe("forbidden");
    }
    const mine = await run<Mine>("x.rostering.myTime", {}, asUser(kim));
    expect(mine.open).toBeNull();
    expect(mine.items).toEqual([]);
  });

  it("whoever rosters approves or sends back the team's time; a cleaner may not, and is told when sent back", async () => {
    await settings({ recordsTime: true });
    const ari = await cleaner("Cleaner Ari");
    const day = localDate(-3 * DAY);
    const first = await run<{ id: string }>(
      "x.rostering.enterTime",
      { startsAt: `${day}T09:00`, endsAt: `${day}T11:00`, against: null },
      asUser(ari),
    );
    const second = await run<{ id: string }>(
      "x.rostering.enterTime",
      { startsAt: `${day}T13:00`, endsAt: `${day}T15:00`, against: null, note: "Private words" },
      asUser(ari),
    );
    // A cleaner holds none of the approvers' tools.
    for (const [tool, input] of [
      ["timeWaiting", {}],
      ["differences", { from: day, to: day }],
      ["approveTime", { ids: [first.id] }],
      ["rejectTime", { id: first.id, why: "No" }],
    ] as const) {
      expect([tool, await code(run(`x.rostering.${tool}`, input, asUser(ari)))]).toEqual([
        tool,
        "forbidden",
      ]);
    }
    // Time with no shift waits for an approver; an admin (who rosters) sees it.
    const waiting = await run<{ items: { entry: Entry | null }[] }>(
      "x.rostering.timeWaiting",
      { from: day, to: day },
      staff(),
    );
    const ids = waiting.items.map((i) => i.entry?.id);
    expect(ids).toEqual(expect.arrayContaining([first.id, second.id]));
    await run("x.rostering.approveTime", { ids: [first.id] }, staff());
    const since = new Date(Date.now() - 1_000).toISOString();
    await run("x.rostering.rejectTime", { id: second.id, why: "Wrong afternoon" }, staff());
    const mine = await run<Mine>("x.rostering.myTime", { from: day, to: day }, asUser(ari));
    const state = (id: string) => mine.items.find((e) => e.id === id)?.state;
    expect([state(first.id), state(second.id)]).toEqual(["approved", "rejected"]);
    const told = await noticesFor(ari, since);
    expect(told.length).toBeGreaterThanOrEqual(1);
    // The note and the reason never reach the audit log.
    const audit = await rawSql.all<{ operation: string }>(
      "SELECT operation FROM core_audit WHERE CAST(input AS text) LIKE '%Private words%' OR CAST(result AS text) LIKE '%Private words%' OR CAST(input AS text) LIKE '%Wrong afternoon%' OR CAST(result AS text) LIKE '%Wrong afternoon%'",
    );
    expect(audit).toEqual([]);
  });

  it("a member granted the rosterers' permission approves time", async () => {
    await settings({ recordsTime: true });
    const lee = await cleaner("Cleaner Lee");
    const boss = await account("Rosterer Ro", "member");
    const day = localDate(-2 * DAY);
    const entry = await run<{ id: string }>(
      "x.rostering.enterTime",
      { startsAt: `${day}T06:00`, endsAt: `${day}T08:00`, against: null },
      asUser(lee),
    );
    expect(await code(run("x.rostering.approveTime", { ids: [entry.id] }, asUser(boss)))).toBe(
      "forbidden",
    );
    await grant(boss, [MANAGE]);
    await run("x.rostering.approveTime", { ids: [entry.id] }, asUser(boss));
  });
});

describe("leave through Rostering's tools (stage 58 step 5)", () => {
  it("a pay holder keeps types and balances; a cleaner asks; whoever rosters approves; the balance follows", async () => {
    const mia = await cleaner("Cleaner Mia");
    const typeName = unique("Annual");
    // An assistant's leave type is a draft that waits for a pay holder.
    expect(
      await code(
        run(
          "x.rostering.saveLeaveType",
          { name: typeName, unit: "days", keepsBalance: true, belowZero: "warn", paid: true },
          asAssistant(admin),
        ),
      ),
    ).toBe("pending_approval");
    const saved = await run<{ type: { id: string } }>(
      "x.rostering.saveLeaveType",
      { name: typeName, unit: "days", keepsBalance: true, belowZero: "warn", paid: true },
      staff(),
    );
    const type = saved.type.id;
    // Balances are a pay holder's: a cleaner is refused, an assistant always.
    const opening = { account: mia.id, type, amount: 1_000, note: "Opening balance" };
    expect(await code(run("x.rostering.setBalance", opening, asUser(mia)))).toBe("forbidden");
    expect(await code(run("x.rostering.setBalance", opening, asAssistant(admin)))).toBe(
      "forbidden",
    );
    await run("x.rostering.setBalance", opening, staff());
    // The cleaner reads the types and asks for a day.
    const types = await run<{ items: { id: string }[] }>("x.rostering.leaveTypes", {}, asUser(mia));
    expect(types.items.map((t) => t.id)).toContain(type);
    const date = localDate(30 * DAY);
    const since = new Date(Date.now() - 1_000).toISOString();
    const asked = await run<{ request: Request }>(
      "x.rostering.requestLeave",
      { type, startDate: date, amounts: [{ date, amount: 100 }] },
      asUser(mia),
    );
    // Whoever rosters is told, and sees it waiting; the cleaner may not decide it.
    expect((await noticesFor(admin, since)).length).toBeGreaterThanOrEqual(1);
    const pending = await run<{ items: { id: string }[] }>("x.rostering.leavePending", {}, staff());
    expect(pending.items.map((r) => r.id)).toContain(asked.request.id);
    expect(await code(run("x.rostering.leavePending", {}, asUser(mia)))).toBe("forbidden");
    expect(await code(run("x.rostering.approveLeave", { id: asked.request.id }, asUser(mia)))).toBe(
      "forbidden",
    );
    await run("x.rostering.approveLeave", { id: asked.request.id }, staff());
    const mine = await run<{ items: Request[] }>("x.rostering.myLeave", {}, asUser(mia));
    expect(mine.items.find((r) => r.id === asked.request.id)?.state).toBe("approved");
    const balances = await run<{ items: { type: { id: string }; balance: number }[] }>(
      "x.rostering.myBalances",
      {},
      asUser(mia),
    );
    expect(balances.items.find((b) => b.type.id === type)?.balance).toBe(900);
    // The amount and the note never reach the audit log.
    const audit = await rawSql.all<{ operation: string }>(
      "SELECT operation FROM core_audit WHERE CAST(input AS text) LIKE '%Opening balance%' OR CAST(result AS text) LIKE '%Opening balance%'",
    );
    expect(audit).toEqual([]);
  });

  it("an assistant never asks for, reads or decides leave for a person", async () => {
    const zed = await cleaner("Cleaner Zed");
    for (const ctx of [asAssistant(zed), asMcp(zed)]) {
      expect(await code(run("x.rostering.myLeave", {}, ctx))).toBe("forbidden");
      expect(await code(run("x.rostering.myBalances", {}, ctx))).toBe("forbidden");
    }
    expect(await code(run("x.rostering.leavePending", {}, asAssistant(admin)))).toBe("forbidden");
  });

  it("the settings are a person's to change: an assistant's change waits", async () => {
    expect(await code(settings({ recordsTime: false }, asAssistant(admin)))).toBe(
      "pending_approval",
    );
  });
});
