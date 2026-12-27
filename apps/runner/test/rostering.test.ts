// Stage 45 step 4 (ADRs 0625 and 0626): restricted pack permissions, the `rostering.team` role and
// the Rostering pack, on the shipped packs (Programs, Bookings, Rostering) in the real host and
// sandbox, where a tool's own operation calls act as the extension's account and the person is the
// tool's verified caller.
//
// The acceptance criteria of this step: 6 (the coach's reach: the roster through the grant, the
// role's today unchanged, nothing of bookings or members), 7 (the team role is refused everything
// but its tools), 8 (restricted permissions: a member is refused the rosterers' tools until an
// admin grants them, an admin holds them, an assistant never reaches a person's tool whatever is
// granted, and its `assign` waits for a person), and the part of 3 the pack owns (a duty series
// fills the horizon, which its setting sets). Also: who grants (a human admin, never oneself, never
// an AI), what a fixed-role account may be given, a restricted tool out of another extension's
// reach, a runtime extension refused the declarations, rosterers by grant told and warned, and
// Bookings' coach fields a person's to change.
//
// Clocks: a tool's own calls read the real clock, so shifts are placed from now.

import {
  type ActingUser,
  type AnyOperation,
  coreRegistry,
  type ExtensionHost,
  type InvocationContext,
  loadExtensionOperations,
  newId,
  objectTableOf,
  readStaffFeed,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { atLocal } from "./at-local.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = {
  programs: packFiles("programs"),
  bookings: packFiles("bookings"),
  rostering: packFiles("rostering"),
};
// A shipped fixture pack whose tool calls Rostering's restricted tool and the host's roster read:
// a restricted tool is never reached from another extension's code, whoever called it.
files.rosterrelay = {
  "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";
export default defineExtension({
  id: "rosterrelay",
  version: "0.1.0",
  contractVersion: 1,
  label: "Roster relay (fixture)",
  requires: ["rostering"],
  permissions: {
    operations: ["x.rostering.uncovered", "x.rostering.week", "x.rostering.myPay", "staffing.myPay"],
    modules: ["ops"],
  },
  objects: {},
  tools: {
    relay: defineTool({
      description: "Test fixture: asks Rostering's restricted tool for the uncovered shifts.",
      input: z.object({}),
      output: z.object({}).passthrough(),
      risk: "read",
      handler: async (_input, ctx) => ({ uncovered: await ctx.ops.call("x.rostering.uncovered", {}) }),
    }),
    weekRelay: defineTool({
      description: "Test fixture: asks Rostering's team read for the roster, from another pack's code.",
      input: z.object({}),
      output: z.object({}).passthrough(),
      risk: "read",
      handler: async (_input, ctx) => ({ week: await ctx.ops.call("x.rostering.week", {}) }),
    }),
    payRelay: defineTool({
      description: "Test fixture: asks Rostering's own-hours tool, from another pack's code.",
      input: z.object({}),
      output: z.object({}).passthrough(),
      risk: "read",
      humanOnly: true,
      handler: async (_input, ctx) => ({ mine: await ctx.ops.call("x.rostering.myPay", {}) }),
    }),
    ownPayRelay: defineTool({
      description: "Test fixture: a person's own tool of another pack asking the host for their hours.",
      input: z.object({}),
      output: z.object({}).passthrough(),
      risk: "read",
      humanOnly: true,
      handler: async (_input, ctx) => ({ mine: await ctx.ops.call("staffing.myPay", {}) }),
    }),
  },
});
`,
};
const OURS = new Set(Object.keys(files));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "programs", version: "0.1.0" },
    { id: "bookings", version: "0.1.0" },
    { id: "rostering", version: "0.1.0" },
    { id: "rosterrelay", version: "0.1.0" },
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
const DAY = 24 * HOUR;
const ZONE = "Australia/Sydney";
const CLASS = "bookings.class";
const SHIFT = "rostering.shift";
const DUTY = "rostering.duty";
const SERIES = "rostering.dutyseries";
const MANAGE = "rostering:manage";
const ROSTER = "rostering:roster";

/** The team's tools: what the team role, or the grant `rostering:roster`, opens. */
const TEAM_TOOLS = [
  "me",
  "week",
  "mine",
  "offers",
  "offer",
  "withdraw",
  "take",
  "away",
  "back",
  "myAway",
  "feed",
  "feedRotate",
  "feedRevoke",
  "myPayPeriods",
  "myPay",
  "checklist",
  "tick",
  "checklistDone",
  // Their own time and leave (stage 58 step 5).
  "clockIn",
  "clockOut",
  "enterTime",
  "editTime",
  "withdrawTime",
  "myTime",
  "leaveTypes",
  "requestLeave",
  "cancelLeave",
  "myLeave",
  "myBalances",
  // What is asked of the team, and their own certificates (stage 186).
  "certificatesAsked",
  "certificatesPerson",
  "certificateHold",
  "certificateShow",
  "certificateDrop",
].map((t) => `x.rostering.${t}`);
/** The rosterers' tools: restricted. */
const MANAGE_TOOLS = [
  "certificateSave",
  "certificateRemove",
  "certificatesTeam",
  "certificateCheck",
  "assign",
  "check",
  "qualify",
  "qualifications",
  "awayFor",
  "awayList",
  "uncovered",
  "markNotWorked",
  "candidates",
  "follow",
  "people",
  "patterns",
  "setPattern",
  "planCheck",
  "checklistRuns",
  "checklistCorrect",
].map((t) => `x.rostering.${t}`);
/** Pay (step 6): restricted, and a person's only. */
const PAY = "rostering:pay";
const PAY_TOOLS = [
  "payBasis",
  "payBases",
  "periods",
  "periodTotals",
  "lock",
  "reopen",
  "export",
].map((t) => `x.rostering.${t}`);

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
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;
/** A staff account with the role `role` and nothing else. */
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
/** A staff account given a pack role by a human admin. */
async function fixedRole(name: string, role: string): Promise<ActingUser> {
  const user = await account(name, "member");
  await run("user.setPackRole", { id: user.id, role }, staff());
  return { ...user, role: "viewer" };
}
const grant = (user: ActingUser, permissions: string[]) =>
  run("user.setPermissions", { id: user.id, permissions }, staff());
/** A coach: the Bookings coach role, and a coach profile naming the account. */
async function staffMember(name: string): Promise<{ user: ActingUser; profile: string }> {
  const user = await fixedRole(name, "bookings.staffmember");
  const profile = await create("bookings.staffmember", { name, user: user.id });
  return { user, profile };
}
/** A one-off class starting `in` ms from now, an hour long, coached by `profile`. */
async function klass(inMs: number, profile: string | null): Promise<string> {
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return create(CLASS, {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    places: 10,
    ...(profile ? { staffMember: profile } : {}),
  });
}
/** A one-off duty shift starting `in` ms from now, an hour long, worked by `user`. */
async function dutyShift(inMs: number, user: string | null): Promise<string> {
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return create(SHIFT, {
    duty,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    ...(user ? { staff: user } : {}),
  });
}
const localDate = (inMs: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(Date.now() + inMs));

/** Every operation in the registry that `ctx`'s account is not refused, called with no input. */
async function reach(ctx: InvocationContext): Promise<Set<string>> {
  const all: AnyOperation[] = [
    ...coreRegistry.list(),
    ...(await loadExtensionOperations(db.query)),
  ];
  const open = new Set<string>();
  const next = all.values();
  // Eight at a time: one after another, over a thousand calls near the test's limit on a busy
  // machine, and every pack adds more.
  const walk = async () => {
    for (const op of next) {
      const outcome = await run(op.name, {}, ctx).then(
        () => ({ code: "ran" }),
        (e: { code?: string }) => ({ code: e.code ?? "error" }),
      );
      // A staff-facing operation answers `forbidden`; one open to customers or the public only,
      // or a tool-only one, does not exist for staff at all.
      if (outcome.code !== "forbidden" && outcome.code !== "unknown_operation") open.add(op.name);
    }
  };
  await Promise.all(Array.from({ length: 8 }, walk));
  return open;
}

async function noticesFor(user: ActingUser, since: string) {
  const rows = await rawSql.all<{ title: string; body: string | null }>(
    "SELECT title, body FROM core_notifications WHERE user_id = ? AND created_at >= ? ORDER BY created_at",
    user.id,
    since,
  );
  return rows;
}

let type: string;
let duty: string;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "rostering", "rosterrelay"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff()).catch(() => undefined);
  type = await create("bookings.classtype", { name: unique("Strength") });
  duty = await create(DUTY, { name: unique("Cleaning"), place: "Main floor" });
}, 120_000);

// --- Criterion 3 (the pack's part): a duty series fills the horizon ---------------------------

describe("duty series and duty shifts", () => {
  it("a duty series makes its shifts with its regular person for the horizon, which its setting sets", async () => {
    const cleaner = await fixedRole("Cleaner Pat", "rostering.team");
    const now = new Date();
    const first = localDate(DAY);
    const series = await create(SERIES, {
      duty,
      weekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
      time: "18:00",
      length: 60,
      firstDate: first,
      timezone: ZONE,
      staff: cleaner.id,
    });
    const generate = async () => {
      for (let i = 0; i < 20; i++) {
        const out = await run<{ more: boolean }>(
          "recurring.generate",
          { object: SERIES, id: series },
          staff({ actor: "automation", clock: () => now }),
        );
        if (!out.more) break;
      }
    };
    const made = async () =>
      (
        await run<{ items: { values: Record<string, unknown> }[] }>(
          "record.list",
          { object: SHIFT, filter: { field: "series", op: "eq", value: series }, limit: 200 },
          staff(),
        )
      ).items;
    await generate();
    const eight = await made();
    // Every day from tomorrow for 8 weeks (56 days ahead of today), each the cleaner's.
    expect(eight.length).toBeGreaterThanOrEqual(55);
    expect(eight.length).toBeLessThanOrEqual(57);
    expect(eight.every((s) => s.values.staff === cleaner.id)).toBe(true);
    // The setting reaches further: 70 days.
    await run(
      "extensionSettings.update",
      { extension: "rostering", values: { dutyHorizonDays: 70 } },
      staff(),
    );
    try {
      await generate();
      expect((await made()).length).toBeGreaterThanOrEqual(69);
    } finally {
      await run(
        "extensionSettings.update",
        { extension: "rostering", values: { dutyHorizonDays: null } },
        staff(),
      );
    }
    // The cleaner's roster shows them, through the team role's tools only.
    const mine = await run<{ shifts: { id: string; mine: boolean; title: string }[] }>(
      "x.rostering.mine",
      {},
      asUser(cleaner),
    );
    expect(mine.shifts.length).toBeGreaterThan(20);
    expect(mine.shifts.every((s) => s.mine)).toBe(true);
    await run("record.update", { object: SERIES, id: series, values: { state: "ended" } }, staff());
  }, 120_000);

  it("one person is never on a class and a duty at once, whoever writes", async () => {
    const { user, profile } = await staffMember("Coach Double");
    const at = 9 * DAY + 3 * HOUR;
    await klass(at, profile);
    const error = await refusal(dutyShift(at + 30 * MINUTE, user.id));
    expect(error.code).toBe("conflict");
    expect(error.details?.rule).toBe("double_booked");
    // Back to back is fine.
    await dutyShift(at + HOUR, user.id);
  });
});

// --- Criterion 6: the coach's reach -----------------------------------------------------------

describe("the coach's reach (criterion 6)", () => {
  it("a coach reads every future shift and their own, offers and takes, and reads any day's class list", async () => {
    const kim = await staffMember("Coach Kim");
    const lee = await staffMember("Coach Lee");
    // A coach reads the roster with no grant (stage 79 step 12: Rostering's part of the coach
    // role); the grant, which a coach once needed, still adds nothing beyond it.
    await run("x.rostering.week", {}, asUser(kim.user));
    await grant(kim.user, [ROSTER]);
    await grant(lee.user, [ROSTER]);
    // Both may coach the class type (an admin, a rosterer, applies it).
    for (const who of [kim, lee]) {
      await run(
        "x.rostering.qualify",
        { account: who.user.id, kind: { object: "bookings.classtype", id: type } },
        staff(),
      );
    }
    const ahead = await klass(5 * DAY, kim.profile);
    // A member booked on it (a walk-in at the desk): never on the roster.
    const walkIn = await run<{ bookingId: string; personId: string }>(
      "x.bookings.bookFor",
      { classId: ahead, newPerson: { givenName: unique("Walkin") }, paidAtDesk: true },
      staff(),
    );
    const week = await run<{ shifts: Record<string, unknown>[] }>(
      "x.rostering.week",
      { from: localDate(0), to: localDate(14 * DAY) },
      asUser(kim.user),
    );
    const row = week.shifts.find((s) => s.id === ahead);
    expect(row).toMatchObject({ object: CLASS, mine: true, name: "Coach Kim", warnings: null });
    const text = JSON.stringify(week);
    expect(text).not.toContain(walkIn.bookingId);
    expect(text).not.toContain(walkIn.personId);
    expect(text).not.toMatch(/"(places|taken|available|bookings?)"/);
    const mine = await run<{ shifts: { id: string }[] }>("x.rostering.mine", {}, asUser(kim.user));
    expect(mine.shifts.map((s) => s.id)).toContain(ahead);
    // The coach reads another day's list and class (stage 79 step 12: the whole timetable).
    await run("x.bookings.roster", { classId: ahead }, asUser(kim.user));
    expect(
      (await run<{ id: string }>("record.get", { object: CLASS, id: ahead }, asUser(kim.user))).id,
    ).toBe(ahead);
    // Kim offers it; Lee sees it and takes it; nobody approves; the shift is Lee's.
    const since = new Date().toISOString();
    const offered = await run<{ offer: { id: string } }>(
      "x.rostering.offer",
      { object: CLASS, id: ahead },
      asUser(kim.user),
    );
    const open = await run<{ open: { id: string }[] }>("x.rostering.offers", {}, asUser(lee.user));
    expect(open.open.map((o) => o.id)).toContain(offered.offer.id);
    await run("x.rostering.take", { offer: offered.offer.id }, asUser(lee.user));
    expect((await get(CLASS, ahead)).staffMember).toBe(lee.profile);
    // Made for the people who called the tools, never the extension's own account.
    const row2 = await rawSql.first(
      "SELECT from_account, made_by, taken_by, state FROM core_staff_offer WHERE id = ?",
      offered.offer.id,
    );
    expect(row2).toEqual({
      from_account: kim.user.id,
      made_by: kim.user.id,
      taken_by: lee.user.id,
      state: "taken",
    });
    // The manager is told, not asked; the offerer is told who took it.
    expect((await noticesFor(admin, since)).map((n) => n.title).join("\n")).toContain(
      "Coach Lee took a shift",
    );
    expect((await noticesFor(kim.user, since)).map((n) => n.title).join("\n")).toContain(
      "Coach Lee took your shift",
    );
    // About 20 tool calls: 7 to 10 seconds on GitHub's machines, and 20 on a slow one.
  }, 120_000);

  it("a registry walk of a coach's account: Rostering's team tools with no grant, and the grant adds nothing", async () => {
    // Stage 79 step 12: Rostering declares a part of the coach role (ADR 0990).
    const { user } = await staffMember("Coach Walk");
    const before = await reach(asUser(user));
    for (const tool of TEAM_TOOLS) expect([tool, before.has(tool)]).toEqual([tool, true]);
    await grant(user, [ROSTER]);
    const after = await reach(asUser(user));
    expect([...after].filter((n) => !before.has(n))).toEqual([]);
    expect([...before].filter((n) => !after.has(n))).toEqual([]);
  }, 240_000);
});

// --- Criterion 7: the team role ---------------------------------------------------------------

describe("the team role (criterion 7)", () => {
  it("is refused every operation in the registry but Rostering's team tools", async () => {
    const cleaner = await fixedRole("Cleaner Walk", "rostering.team");
    const open = await reach(asUser(cleaner));
    // And the screens of the admin it may open (stage 47, ADR 0660), every pack role's own
    // read-and-understood list and confirmations (ADR 0702), and the published versions every
    // staff account reads (ADR 0701, allowed on a staff-read object only).
    expect([...open].sort()).toEqual(
      [
        ...TEAM_TOOLS,
        "screens.mine",
        "places.mine",
        // The organisation's time zone alone (ADR 0402 amended 2026-12-22).
        "settings.timezone",
        // What it may do, for a screen to offer only that (ADR 1001).
        "access.mine",
        "ack.confirm",
        "ack.mine",
        "content.search",
        // A photo of their own certificate, and that file back: no other file is served
        // (stage 186, `staff-certificates.test.ts` in core).
        "file.checkUpload",
        "file.upload",
        "file.serve",
        "content.staffGet",
        "content.staffList",
        // Its own Today (stage 60, ADR 0874), each item gated by what the account could already
        // call.
        "today.get",
        "today.rows",
      ].sort(),
    );
    // No record read, not even of Rostering's own objects.
    for (const object of [SHIFT, DUTY, SERIES, CLASS, "person"]) {
      expect((await refusal(run("record.list", { object }, asUser(cleaner)))).code, object).toBe(
        "forbidden",
      );
    }
  }, 240_000);

  it("sees the roster and adds leave; the rosterers are told, other staff never learn it", async () => {
    const cleaner = await fixedRole("Cleaner Jo", "rostering.team");
    const colleague = await account("Colleague", "member");
    const shift = await dutyShift(11 * DAY, cleaner.id);
    const since = new Date().toISOString();
    const away = await run<{ count: number; shifts: { id: string }[] }>(
      "x.rostering.away",
      {
        kind: "leave",
        note: "A private reason",
        startsAt: `${localDate(10 * DAY)}T00:00`,
        endsAt: `${localDate(13 * DAY)}T00:00`,
      },
      asUser(cleaner),
    );
    expect(away.shifts.map((s) => s.id)).toContain(shift);
    // An admin (a rosterer) is told; the colleague is not, and their roster shows no warning.
    expect((await noticesFor(admin, since)).map((n) => n.title).join("\n")).toContain(
      "Cleaner Jo is away",
    );
    const theirs = await run<{ shifts: { id: string; warnings: unknown }[] }>(
      "x.rostering.week",
      { from: localDate(10 * DAY), to: localDate(12 * DAY) },
      asUser(colleague),
    );
    expect(theirs.shifts.find((s) => s.id === shift)?.warnings).toBeNull();
    const rosterers = await run<{ shifts: { id: string; warnings: { code: string }[] }[] }>(
      "x.rostering.week",
      { from: localDate(10 * DAY), to: localDate(12 * DAY) },
      staff(),
    );
    expect(rosterers.shifts.find((s) => s.id === shift)?.warnings.map((w) => w.code)).toContain(
      "unavailable",
    );
    // Their own time off, with the note; nobody else's.
    const mine = await run<{ items: { note: string | null }[] }>(
      "x.rostering.myAway",
      {},
      asUser(cleaner),
    );
    expect(mine.items.map((i) => i.note)).toContain("A private reason");
    // An assistant acting for them reads the times, never the note.
    const asAi = await run<{ items: { note: string | null }[] }>(
      "x.rostering.myAway",
      {},
      asUser(cleaner, { actor: "assistant", origin: { surface: "assistant" } }),
    );
    expect(asAi.items.length).toBe(mine.items.length);
    expect(asAi.items.every((i) => i.note === null)).toBe(true);
    expect((await refusal(run("x.rostering.awayList", {}, asUser(colleague)))).code).toBe(
      "forbidden",
    );
    // The note never reaches the audit log.
    const audit = await rawSql.all<{ operation: string }>(
      "SELECT operation FROM core_audit WHERE CAST(input AS text) LIKE '%A private reason%' OR CAST(result AS text) LIKE '%A private reason%' OR CAST(error AS text) LIKE '%A private reason%'",
    );
    expect(audit).toEqual([]);
    const called = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_audit WHERE operation = 'x.rostering.away' AND user_id = ?",
      cleaner.id,
    );
    expect(called?.n).toBe(1);
  });
});

// --- Criterion 8: restricted permissions -------------------------------------------------------

describe("restricted permissions (criterion 8, ADR 0625)", () => {
  it("a member is refused every rosterers' tool until granted; an admin holds them", async () => {
    const member = await account("Member Max", "member");
    const viewer = await account("Viewer Val", "viewer");
    const shift = await dutyShift(12 * DAY, null);
    const inputs: Record<string, unknown> = {
      "x.rostering.assign": { object: SHIFT, id: shift, account: member.id },
      "x.rostering.check": { object: SHIFT, id: shift },
      "x.rostering.qualify": { account: member.id, kind: { object: DUTY, id: duty } },
      "x.rostering.qualifications": {},
      "x.rostering.awayFor": {
        account: member.id,
        kind: "leave",
        startsAt: `${localDate(20 * DAY)}T00:00`,
        endsAt: `${localDate(21 * DAY)}T00:00`,
      },
      "x.rostering.awayList": {},
      "x.rostering.uncovered": {},
      "x.rostering.markNotWorked": { object: SHIFT, id: shift, reason: "Not here" },
      "x.rostering.candidates": { object: SHIFT, id: shift },
      "x.rostering.follow": { object: SHIFT, id: shift },
      "x.rostering.people": {},
      "x.rostering.patterns": {},
      "x.rostering.setPattern": { object: SERIES, id: "missing", account: null },
      "x.rostering.planCheck": {
        plans: [{ account: member.id, date: localDate(30 * DAY), time: "06:00", length: 60 }],
      },
      "x.rostering.checklistRuns": { from: localDate(0), to: localDate(0) },
      "x.rostering.checklistCorrect": { run: "ckr_missing", text: "x" },
      "x.rostering.certificateSave": {
        name: "First aid",
        needed: false,
        lastsMonths: null,
        needs: [],
      },
      "x.rostering.certificateRemove": { id: "crt_missing" },
      "x.rostering.certificatesTeam": {},
      "x.rostering.certificateCheck": { id: "sct_missing", checked: true },
    };
    for (const name of MANAGE_TOOLS) {
      for (const who of [member, viewer]) {
        const error = await refusal(run(name, inputs[name], asUser(who)));
        expect([name, who.role, error.code]).toEqual([name, who.role, "forbidden"]);
      }
    }
    // The member still holds the team's tools (a tool permission only adds a way in).
    await run("x.rostering.week", {}, asUser(member));
    // An admin holds them.
    const listed = await run<{ items: { id: string }[] }>("x.rostering.uncovered", {}, staff());
    expect(listed.items.map((i) => i.id)).toContain(shift);
    // Granted by a human admin, the member holds them, and is a rosterer: told and warned.
    await grant(member, [MANAGE]);
    await run("x.rostering.uncovered", {}, asUser(member));
    await run("x.rostering.assign", inputs["x.rostering.assign"], asUser(member));
    expect((await get(SHIFT, shift)).staff).toBe(member.id);
    // Taken away, the next call is refused.
    await grant(member, []);
    expect((await refusal(run("x.rostering.uncovered", {}, asUser(member)))).code).toBe(
      "forbidden",
    );
  });

  it("an assistant never makes a person's call, whatever is granted; its assign waits for a person", async () => {
    const granted = await account("Granted Gus", "member");
    await grant(granted, [MANAGE]);
    const shift = await dutyShift(13 * DAY, null);
    for (const actor of ["assistant", "mcp"] as const) {
      const ctx = asUser(granted, {
        actor,
        origin: { surface: actor === "mcp" ? "mcp" : "assistant" },
      });
      // Everyone's time off, and saying someone is away: a person's.
      expect((await refusal(run("x.rostering.awayList", {}, ctx))).code).toBe("forbidden");
      expect(
        (
          await refusal(
            run(
              "x.rostering.awayFor",
              {
                account: granted.id,
                kind: "leave",
                startsAt: `${localDate(20 * DAY)}T00:00`,
                endsAt: `${localDate(21 * DAY)}T00:00`,
              },
              ctx,
            ),
          )
        ).code,
      ).toBe("forbidden");
      // A roster change waits for a person.
      expect(
        (
          await refusal(
            run("x.rostering.assign", { object: SHIFT, id: shift, account: granted.id }, ctx),
          )
        ).code,
      ).toBe("pending_approval");
      // Reads are applied.
      await run("x.rostering.uncovered", {}, ctx);
    }
    expect((await get(SHIFT, shift)).staff ?? null).toBeNull();
    // A member without the grant gets nothing by asking through an assistant either.
    const plain = await account("Plain Pia", "member");
    expect(
      (
        await refusal(
          run(
            "x.rostering.uncovered",
            {},
            asUser(plain, { actor: "assistant", origin: { surface: "assistant" } }),
          ),
        )
      ).code,
    ).toBe("forbidden");
  });

  it("only a human admin grants it: never oneself, never an assistant or MCP, never a member", async () => {
    const member = await account("Member Mo", "member");
    // An admin cannot grant it to their own account (they would keep it once made a member).
    expect(
      (await refusal(run("user.setPermissions", { id: admin.id, permissions: [MANAGE] }, staff())))
        .code,
    ).toBe("forbidden");
    expect(
      (
        await refusal(
          run(
            "user.setPermissions",
            { id: member.id, permissions: [MANAGE] },
            staff({ actor: "assistant", origin: { surface: "assistant" } }),
          ),
        )
      ).code,
    ).toBe("forbidden");
    expect(
      (
        await refusal(
          run(
            "user.setPermissions",
            { id: member.id, permissions: [MANAGE] },
            staff({ actor: "mcp", origin: { surface: "mcp" } }),
          ),
        )
      ).code,
    ).toBe("forbidden");
    expect(
      (
        await refusal(
          run("user.setPermissions", { id: member.id, permissions: [MANAGE] }, asUser(member)),
        )
      ).code,
    ).toBe("forbidden");
    // The list says which are restricted.
    const list = await run<{ items: { permission: string; restricted: boolean }[] }>(
      "user.grantablePermissions",
      {},
      staff(),
    );
    expect(list.items.find((i) => i.permission === MANAGE)?.restricted).toBe(true);
    expect(list.items.find((i) => i.permission === ROSTER)?.restricted).toBe(false);
  });

  it("a fixed-role account may be granted the rosterers' permission, never a core one", async () => {
    const coachAcct = await staffMember("Coach Rosters");
    await grant(coachAcct.user, [ROSTER, MANAGE]);
    await run("x.rostering.uncovered", {}, asUser(coachAcct.user));
    expect(
      (
        await refusal(
          run(
            "user.setPermissions",
            { id: coachAcct.user.id, permissions: [MANAGE, "orders:refund"] },
            staff(),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    // Still nothing of what the coach role does not reach.
    expect((await refusal(run("person.list", {}, asUser(coachAcct.user)))).code).toBe("forbidden");
  });

  it("is never reached from another extension's code, whoever called it", async () => {
    // An admin holds the restricted tool, but a run of another pack's tool cannot call it for them.
    const error = await refusal(run("x.rosterrelay.relay", {}, staff()));
    expect(JSON.stringify(error)).toContain("forbidden");
  });

  it("a runtime extension may not declare a restricted permission or the roster's rules", async () => {
    const tool = `relay: defineTool({ description: "Runtime fixture tool with a permission.", input: z.object({}), output: z.object({}), risk: "read", permission: "rogue:pay", handler: async () => ({}) }),`;
    const source = (
      extra: string,
    ) => `import { defineExtension, defineTool, z } from "@composable-os/sdk";
export default defineExtension({
  id: "rogue",
  version: "0.1.0",
  contractVersion: 1,
  objects: {},
  ${extra}
  tools: { ${tool} },
});
`;
    for (const extra of [
      `restricted: ["rogue:pay"],`,
      `restricted: ["rogue:pay"], staffing: { rosters: "rogue:pay" },`,
    ]) {
      const out = await run<{ ok: boolean; issues: { code: string; path: string }[] }>(
        "extension.check",
        { id: "rogue", files: { "index.ts": source(extra) } },
        staff(),
      );
      expect(out.issues.some((i) => i.code === "outside_audience" && i.path === "restricted")).toBe(
        true,
      );
    }
  });
});

// --- Bookings' additions --------------------------------------------------------------------------

describe("Bookings' coach fields are a person's to change (ADR 0626)", () => {
  it("an assistant's swap of a class's or a series' coach waits for a person; a person's is made", async () => {
    const { profile } = await staffMember("Coach Swap");
    const other = await staffMember("Coach Other");
    const k = await klass(15 * DAY, profile);
    const ai = staff({ actor: "assistant", origin: { surface: "assistant" } });
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: CLASS, id: k, values: { staffMember: other.profile } },
            ai,
          ),
        )
      ).code,
    ).toBe("pending_approval");
    expect((await get(CLASS, k)).staffMember).toBe(profile);
    // The other fields are not: an assistant's note on the class is made.
    await run("record.update", { object: CLASS, id: k, values: { notes: "Bring water" } }, ai);
    await run(
      "record.update",
      { object: CLASS, id: k, values: { staffMember: other.profile } },
      staff(),
    );
    expect((await get(CLASS, k)).staffMember).toBe(other.profile);
  });
});

// --- The review of PR #284 ---------------------------------------------------------------------

/** Whether a call was refused because only a rosterer may say who works a shift. */
async function rosteringRefusal(promise: Promise<unknown>) {
  const error = await refusal(promise);
  expect([error.code, error.details?.rule]).toEqual(["forbidden", "rostering"]);
}

describe("who works a shift is a rosterer's to say, by every path (the review of PR #284, ADR 0626)", () => {
  let member: ActingUser;
  let viewer: ActingUser;
  let coachUser: ActingUser;
  let rosterer: ActingUser;
  let victim: ActingUser;
  beforeAll(async () => {
    member = await account("Member Rex", "member");
    viewer = await account("Viewer Vi", "viewer");
    coachUser = (await staffMember("Coach Pat")).user;
    rosterer = await account("Rosterer Ro", "member");
    await grant(rosterer, [MANAGE]);
    victim = await account("Victim Vic", "member");
  });
  const shiftValues = (inMs: number, staffId: string | null) => {
    const startsAt = new Date(Date.now() + inMs).toISOString();
    return {
      duty,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
      timezone: ZONE,
      ...(staffId ? { staff: staffId } : {}),
    };
  };

  it("a duty shift's person by record.update and record.create: refused to a member, a viewer and a coach; made by a rosterer and an admin", async () => {
    let at = 30 * DAY;
    const next = () => {
      at += 3 * HOUR;
      return at;
    };
    for (const who of [member, viewer, coachUser]) {
      const shift = await dutyShift(next(), null);
      const error = await refusal(
        run(
          "record.update",
          { object: SHIFT, id: shift, values: { staff: victim.id } },
          asUser(who),
        ),
      );
      expect(error.code, who.name).toBe("forbidden");
      expect((await get(SHIFT, shift)).staff ?? null).toBeNull();
    }
    // A member: refused for the rosterers' reason, on themselves too, and on a create.
    const open = await dutyShift(next(), null);
    await rosteringRefusal(
      run(
        "record.update",
        { object: SHIFT, id: open, values: { staff: victim.id } },
        asUser(member),
      ),
    );
    await rosteringRefusal(
      run(
        "record.update",
        { object: SHIFT, id: open, values: { staff: member.id } },
        asUser(member),
      ),
    );
    await rosteringRefusal(
      run(
        "record.create",
        { object: SHIFT, values: shiftValues(next(), victim.id) },
        asUser(member),
      ),
    );
    // Creating one with nobody on it, and other fields of it, stay open to a member.
    const theirs = await run<{ id: string }>(
      "record.create",
      { object: SHIFT, values: shiftValues(next(), null) },
      asUser(member),
    );
    await run(
      "record.update",
      { object: SHIFT, id: theirs.id, values: { notes: "Mop" } },
      asUser(member),
    );
    // A rosterer by grant, and an admin.
    await run(
      "record.update",
      { object: SHIFT, id: open, values: { staff: victim.id } },
      asUser(rosterer),
    );
    expect((await get(SHIFT, open)).staff).toBe(victim.id);
    await run(
      "record.update",
      { object: SHIFT, id: theirs.id, values: { staff: victim.id } },
      staff(),
    );
    // Nor may a member take someone, or themselves, off: they offer it instead.
    await rosteringRefusal(
      run("record.update", { object: SHIFT, id: open, values: { staff: null } }, asUser(member)),
    );
    await rosteringRefusal(
      run("record.update", { object: SHIFT, id: open, values: { staff: null } }, asUser(victim)),
    );
  });

  it("record.createMany and record.import: refused to a member, made by a rosterer", async () => {
    await rosteringRefusal(
      run(
        "record.createMany",
        { object: SHIFT, records: [shiftValues(40 * DAY, victim.id)] },
        asUser(member),
      ),
    );
    const imported = await run(
      "record.import",
      {
        object: SHIFT,
        records: [{ key: unique("k"), values: shiftValues(40 * DAY + 2 * HOUR, victim.id) }],
      },
      asUser(member),
    ).catch((e: unknown) => e);
    expect(JSON.stringify(imported)).toMatch(/rosters|rostering/);
    expect(JSON.stringify(imported)).not.toContain('"created"');
    const made = await run<{ ids: string[] }>(
      "record.createMany",
      { object: SHIFT, records: [shiftValues(40 * DAY + 4 * HOUR, victim.id)] },
      asUser(rosterer),
    );
    expect(made.ids).toHaveLength(1);
  });

  it("a duty series' regular person, by record.create, record.update and recurring.change: a rosterer's", async () => {
    const values = {
      duty,
      weekdays: ["mon"],
      time: "05:00",
      length: 30,
      firstDate: localDate(60 * DAY),
      timezone: ZONE,
    };
    await rosteringRefusal(
      run(
        "record.create",
        { object: SERIES, values: { ...values, staff: victim.id } },
        asUser(member),
      ),
    );
    // With nobody on it, a member may make one; naming a person is a rosterer's.
    const series = await run<{ id: string }>(
      "record.create",
      { object: SERIES, values },
      asUser(member),
    );
    await rosteringRefusal(
      run(
        "record.update",
        { object: SERIES, id: series.id, values: { staff: victim.id } },
        asUser(member),
      ),
    );
    await rosteringRefusal(
      run(
        "recurring.change",
        { object: SERIES, id: series.id, values: { staff: victim.id }, confirm: 1 },
        asUser(member),
      ),
    );
    await run(
      "record.update",
      { object: SERIES, id: series.id, values: { staff: victim.id } },
      asUser(rosterer),
    );
    await run(
      "record.update",
      { object: SERIES, id: series.id, values: { state: "ended" } },
      staff(),
    );
  });

  it("recurring.follow back to the pattern's person: a rosterer's", async () => {
    const series = await create(SERIES, {
      duty,
      weekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
      time: "04:00",
      length: 20,
      firstDate: localDate(2 * DAY),
      lastDate: localDate(4 * DAY),
      timezone: ZONE,
      staff: victim.id,
    });
    await run("recurring.generate", { object: SERIES, id: series }, staff({ actor: "automation" }));
    const made = await run<{ items: { id: string }[] }>(
      "record.list",
      { object: SHIFT, filter: { field: "series", op: "eq", value: series }, limit: 5 },
      staff(),
    );
    const one = made.items[0]?.id as string;
    await run("record.update", { object: SHIFT, id: one, values: { staff: rosterer.id } }, staff());
    await rosteringRefusal(run("recurring.follow", { object: SHIFT, id: one }, asUser(member)));
    expect((await get(SHIFT, one)).staff).toBe(rosterer.id);
    await run("recurring.follow", { object: SHIFT, id: one }, asUser(rosterer));
    expect((await get(SHIFT, one)).staff).toBe(victim.id);
    await run("record.update", { object: SERIES, id: series, values: { state: "ended" } }, staff());
  });

  it("restoring a shift with its person from the Trash: a rosterer's", async () => {
    const shift = await dutyShift(70 * DAY, victim.id);
    await run("record.delete", { object: SHIFT, id: shift }, staff());
    await rosteringRefusal(run("record.restore", { object: SHIFT, id: shift }, asUser(member)));
    await run("record.restore", { object: SHIFT, id: shift }, asUser(rosterer));
    expect((await get(SHIFT, shift)).staff).toBe(victim.id);
  });

  it("Bookings with Rostering: a class's coach, and a coach profile's account, are a rosterer's", async () => {
    const a = await staffMember("Coach Ash");
    const classValues = (inMs: number) => ({
      classType: type,
      startsAt: new Date(Date.now() + inMs).toISOString(),
      endsAt: new Date(Date.now() + inMs + HOUR).toISOString(),
      timezone: ZONE,
      places: 10,
    });
    // A member makes a class with no coach, as before; naming one is a rosterer's.
    const k = await run<{ id: string }>(
      "record.create",
      { object: CLASS, values: classValues(33 * DAY) },
      asUser(member),
    );
    await rosteringRefusal(
      run(
        "record.update",
        { object: CLASS, id: k.id, values: { staffMember: a.profile } },
        asUser(member),
      ),
    );
    await rosteringRefusal(
      run(
        "record.create",
        { object: CLASS, values: { ...classValues(34 * DAY), staffMember: a.profile } },
        asUser(member),
      ),
    );
    await run(
      "record.update",
      { object: CLASS, id: k.id, values: { staffMember: a.profile } },
      asUser(rosterer),
    );
    // Giving a's profile to another account would put it on every class of the profile.
    const spare = await account("Spare Sam", "member");
    await rosteringRefusal(
      run(
        "record.update",
        { object: "bookings.staffmember", id: a.profile, values: { user: spare.id } },
        asUser(member),
      ),
    );
    // A new profile with an account is nobody's shift yet: open to whoever may write it.
    await run(
      "record.create",
      { object: "bookings.staffmember", values: { name: unique("Coach"), user: victim.id } },
      asUser(member),
    );
  });

  it("the host's own writes are not the caller's: a leaver is taken off their shifts", async () => {
    const leaver = await account("Leaver Lou", "member");
    const shift = await dutyShift(80 * DAY, leaver.id);
    const asked = await refusal(run("user.deactivate", { id: leaver.id }, staff()));
    const count = Number((asked.details as { count?: number } | undefined)?.count ?? 1);
    await run("user.deactivate", { id: leaver.id, confirm: count }, staff());
    expect((await get(SHIFT, shift)).staff ?? null).toBeNull();
  });
});

describe("an AI's roster change is approved only by someone who could make it (the review of PR #284)", () => {
  async function pendingId(promise: Promise<unknown>): Promise<string> {
    const e = await refusal(promise);
    expect(e.code).toBe("pending_approval");
    return (e.details as { actionId: string }).actionId;
  }
  const ai = (user: ActingUser) =>
    asUser(user, { actor: "assistant", origin: { surface: "assistant" } });

  it("a restricted tool's call: a member's approval is refused, a rosterer's applies", async () => {
    const proposer = await account("Proposer Pam", "member");
    await grant(proposer, [MANAGE]);
    const approver = await account("Approver Al", "member");
    await grant(approver, [MANAGE]);
    const target = await account("Target Tia", "member");
    const plain = await account("Plain Pete", "member");
    const shift = await dutyShift(90 * DAY, null);
    const id = await pendingId(
      run("x.rostering.assign", { object: SHIFT, id: shift, account: target.id }, ai(proposer)),
    );
    expect((await refusal(run("approval.approve", { actionIds: [id] }, asUser(plain)))).code).toBe(
      "forbidden",
    );
    expect((await get(SHIFT, shift)).staff ?? null).toBeNull();
    await run("approval.approve", { actionIds: [id] }, asUser(approver));
    expect((await get(SHIFT, shift)).staff).toBe(target.id);
  });

  it("revoking the proposer's grant still fails the apply, whoever approves", async () => {
    const proposer = await account("Proposer Pia", "member");
    await grant(proposer, [MANAGE]);
    const target = await account("Target Ty", "member");
    const shift = await dutyShift(91 * DAY, null);
    const id = await pendingId(
      run("x.rostering.assign", { object: SHIFT, id: shift, account: target.id }, ai(proposer)),
    );
    await grant(proposer, []);
    await run("approval.approve", { actionIds: [id] }, staff()).catch(() => undefined);
    expect((await get(SHIFT, shift)).staff ?? null).toBeNull();
  });

  it("an AI's change of a class's coach: a member's approval is refused, a rosterer's applies", async () => {
    const a = await staffMember("Coach Cy");
    const b = await staffMember("Coach Di");
    const k = await klass(35 * DAY, a.profile);
    const rosterer = await account("Rosterer Ray", "member");
    await grant(rosterer, [MANAGE]);
    const plain = await account("Plain Peg", "member");
    const id = await pendingId(
      run(
        "record.update",
        { object: CLASS, id: k, values: { staffMember: b.profile } },
        staff({ actor: "assistant", origin: { surface: "assistant" } }),
      ),
    );
    expect((await refusal(run("approval.approve", { actionIds: [id] }, asUser(plain)))).code).toBe(
      "forbidden",
    );
    expect((await get(CLASS, k)).staffMember).toBe(a.profile);
    await run("approval.approve", { actionIds: [id] }, asUser(rosterer));
    expect((await get(CLASS, k)).staffMember).toBe(b.profile);
  });

  it("an AI's restore of a shift or a series with someone on it: a member's approval is refused, a rosterer's applies (issue #285)", async () => {
    const rosterer = await account("Rosterer Rae", "member");
    await grant(rosterer, [MANAGE]);
    const plain = await account("Plain Pip", "member");
    const on = await account("On Shift Oli", "member");
    const assistant = staff({ actor: "assistant", origin: { surface: "assistant" } });
    // A restore waits for a person when the policy asks for writes to (the cautious preset).
    const restoreOf = async (object: string, id: string) => {
      await run("record.delete", { object, id }, staff());
      await setPreset("cautious");
      try {
        return await pendingId(run("record.restore", { object, id }, assistant));
      } finally {
        await setPreset("balanced");
      }
    };
    const trashed = async (object: string, id: string) =>
      (
        await rawSql.first<{ deleted_at: string | null }>(
          `SELECT deleted_at FROM ${objectTableOf(object)} WHERE id = ?`,
          id,
        )
      )?.deleted_at;
    // A shift with its person.
    const shift = await dutyShift(92 * DAY, on.id);
    const shiftAction = await restoreOf(SHIFT, shift);
    expect(
      (await refusal(run("approval.approve", { actionIds: [shiftAction] }, asUser(plain)))).code,
    ).toBe("forbidden");
    expect(await trashed(SHIFT, shift)).not.toBeNull();
    await run("approval.approve", { actionIds: [shiftAction] }, asUser(rosterer));
    expect((await get(SHIFT, shift)).staff).toBe(on.id);
    // A series with its regular person.
    const series = await create(SERIES, {
      duty,
      weekdays: ["mon"],
      time: "05:30",
      length: 30,
      firstDate: localDate(120 * DAY),
      timezone: ZONE,
      staff: on.id,
    });
    const seriesAction = await restoreOf(SERIES, series);
    expect(
      (await refusal(run("approval.approve", { actionIds: [seriesAction] }, asUser(plain)))).code,
    ).toBe("forbidden");
    expect(await trashed(SERIES, series)).not.toBeNull();
    await run("approval.approve", { actionIds: [seriesAction] }, asUser(rosterer));
    expect(await trashed(SERIES, series)).toBeNull();
    await run("record.update", { object: SERIES, id: series, values: { state: "ended" } }, staff());
    // With nobody on it, it says nothing of who works it: anyone who may approve applies it.
    const empty = await dutyShift(93 * DAY, null);
    const emptyAction = await restoreOf(SHIFT, empty);
    await run("approval.approve", { actionIds: [emptyAction] }, asUser(plain));
    expect(await trashed(SHIFT, empty)).toBeNull();
  });
});

describe("a tool's caller is the person the host verified (ADR 0625)", () => {
  it("another pack's code, or an automation, calling a team tool is refused as no staff caller", async () => {
    const viaPack = await refusal(run("x.rosterrelay.weekRelay", {}, staff()));
    expect(JSON.stringify(viaPack)).toContain("staff_caller");
    const viaAutomation = await refusal(
      run(
        "x.rostering.week",
        {},
        staff({
          actor: "automation",
          origin: { surface: "automation", automationId: "fixture.probe" },
        }),
      ),
    );
    expect(JSON.stringify(viaAutomation)).toContain("staff_caller");
  });

  it("a runtime extension may not declare the roster's rules", async () => {
    const out = await run<{ issues: { code: string; path: string }[] }>(
      "extension.check",
      {
        id: "rogue",
        files: {
          "index.ts": `import { defineExtension } from "@composable-os/sdk";
export default defineExtension({ id: "rogue", version: "0.1.0", contractVersion: 1, objects: {}, staffing: { rosters: "rogue:x" } });
`,
        },
      },
      staff(),
    );
    expect(out.issues.some((i) => i.code === "outside_audience" && i.path === "staffing")).toBe(
      true,
    );
  });
});

// --- Pay (step 6, ADR 0627) -----------------------------------------------------------------------

describe("pay (step 6: criteria 8 and 10 on the shipped packs)", () => {
  const start = () => localDate(-28 * DAY);
  const inputs = (account: string): Record<string, unknown> => ({
    "x.rostering.payBasis": { account, basis: "by_time" },
    "x.rostering.payBases": {},
    "x.rostering.periods": {},
    "x.rostering.periodTotals": { start: start() },
    "x.rostering.lock": { start: start() },
    "x.rostering.reopen": { start: start(), reason: "A correction" },
    "x.rostering.export": { start: start() },
  });
  const setStart = () =>
    run(
      "extensionSettings.update",
      { extension: "rostering", values: { payPeriodStart: start() } },
      staff(),
    );

  it("a member, a viewer and a rosterer are refused every pay tool until granted pay; an AI always", async () => {
    await setStart();
    const member = await account("Member Pay", "member");
    const viewer = await account("Viewer Pay", "viewer");
    const rosterer = await account("Rosterer Pay", "member");
    await grant(rosterer, [MANAGE]);
    for (const name of PAY_TOOLS) {
      for (const who of [member, viewer, rosterer]) {
        const error = await refusal(run(name, inputs(who.id)[name], asUser(who)));
        expect([name, who.name, error.code]).toEqual([name, who.name, "forbidden"]);
      }
    }
    // An admin holds them; a member granted pay holds them.
    await run("x.rostering.periods", {}, staff());
    await grant(member, [PAY]);
    await run("x.rostering.periods", {}, asUser(member));
    await run("x.rostering.periodTotals", { start: start() }, asUser(member));
    // An assistant or an MCP client acting for an admin or a granted member: refused, every one.
    for (const who of [admin, member]) {
      for (const actor of ["assistant", "mcp"] as const) {
        const ctx = asUser(who, {
          actor,
          origin: { surface: actor === "mcp" ? "mcp" : "assistant" },
        });
        for (const name of PAY_TOOLS) {
          const error = await refusal(run(name, inputs(who.id)[name], ctx));
          expect([name, actor, error.code]).toEqual([name, actor, "forbidden"]);
        }
      }
    }
    // Marking a shift not worked: an assistant's request waits for a person.
    const shift = await dutyShift(-2 * HOUR, admin.id);
    const asked = await refusal(
      run(
        "x.rostering.markNotWorked",
        { object: SHIFT, id: shift, reason: "Not here" },
        staff({ actor: "assistant", origin: { surface: "assistant" } }),
      ),
    );
    expect(asked.code).toBe("pending_approval");
  });

  it("a class with set-up minutes is totalled, locked, exported and then kept", async () => {
    await setStart();
    const paid = await staffMember("Paid Coach Pat");
    const withSetup = await create("bookings.classtype", {
      name: unique("Spin"),
      rosterBeforeMinutes: 15,
      rosterAfterMinutes: 5,
    });
    const startsAt = new Date(atLocal(-20, 12, ZONE)).toISOString();
    const klassId = await create(CLASS, {
      classType: withSetup,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
      timezone: ZONE,
      places: 10,
      staffMember: paid.profile,
    });
    await run(
      "x.rostering.payBasis",
      { account: paid.user.id, basis: "by_class", from: localDate(-60 * DAY) },
      staff(),
    );
    type Totals = {
      totals: { account: string; shifts: number; minutes: number; hours: string }[];
      period: { locked: boolean };
    };
    const preview = await run<Totals>("x.rostering.periodTotals", { start: start() }, staff());
    expect(preview.period.locked).toBe(false);
    expect(preview.totals.find((t) => t.account === paid.user.id)).toMatchObject({
      shifts: 1,
      minutes: 80,
      hours: "1.33",
    });
    await run("x.rostering.lock", { start: start() }, staff());
    const locked = await run<Totals>("x.rostering.periodTotals", { start: start() }, staff());
    expect(locked.period.locked).toBe(true);
    const file = await run<{ csv: string; locked: boolean }>(
      "x.rostering.export",
      { start: start() },
      staff(),
    );
    expect(file.locked).toBe(true);
    expect(file.csv).toContain("Paid Coach Pat");
    expect(file.csv).not.toContain("PREVIEW");
    // The class is kept: its time is refused, for an admin too.
    const moved = await refusal(
      run(
        "record.update",
        {
          object: CLASS,
          id: klassId,
          values: { endsAt: new Date(Date.parse(startsAt) + 2 * HOUR).toISOString() },
        },
        staff(),
      ),
    );
    expect(moved.details?.rule).toBe("pay_period_locked");
    // Nothing of what it totals in the audit log: which period, and who.
    const audit = await rawSql.all<{ input: string | null; result: string | null }>(
      "SELECT input, result FROM core_audit WHERE operation LIKE 'staffing.pay%' OR operation LIKE 'x.rostering.%'",
    );
    for (const r of audit) {
      expect(`${r.input} ${r.result}`).not.toMatch(/"minutes"|"hours"|by_class|"csv"/);
    }
    await run("x.rostering.reopen", { start: start(), reason: "Checked again" }, staff());
  });
});

// --- A person's own hours (the owner's decision of 2026-11-24, ADR 0627's amendment) ----------------

describe("a staff member's own pay-period totals on the shipped pack", () => {
  const start = () => localDate(-28 * DAY);
  type Own = {
    period: { start: string; locked: boolean; preview: boolean; version: number | null };
    counted: boolean;
    basis: string;
    totals: { kindName: string; shifts: number; minutes: number; hours: string }[];
    lines: { id: string; countedMinutes: number; notWorked: boolean }[];
    minutes: number | null;
    hours: string | null;
  };
  type Holder = {
    period: { locked: boolean; version: { version: number } | null };
    totals: { account: string; kindName: string; shifts: number; minutes: number; hours: string }[];
    lines: { account: string; id: string; countedMinutes: number; counted: boolean }[];
  };

  /** A coach's own figures equal the pay holder's for them. */
  async function same(user: ActingUser) {
    const own = await run<Own>("x.rostering.myPay", { start: start() }, asUser(user));
    const holder = await run<Holder>("x.rostering.periodTotals", { start: start() }, staff());
    expect(own.counted).toBe(true);
    expect(own.period.locked).toBe(holder.period.locked);
    expect(own.period.version).toBe(holder.period.version?.version ?? null);
    expect(
      own.totals.map(({ kindName, shifts, minutes, hours }) => ({
        kindName,
        shifts,
        minutes,
        hours,
      })),
    ).toEqual(
      holder.totals
        .filter((t) => t.account === user.id)
        .map(({ kindName, shifts, minutes, hours }) => ({ kindName, shifts, minutes, hours })),
    );
    expect(own.lines.map((l) => [l.id, l.countedMinutes, l.notWorked])).toEqual(
      holder.lines
        .filter((l) => l.account === user.id)
        .map((l) => [l.id, l.countedMinutes, !l.counted]),
    );
    return own;
  }

  it("a coach sees exactly what the pay holder sees for them, open and locked; nothing of anyone else", async () => {
    await run(
      "extensionSettings.update",
      { extension: "rostering", values: { payPeriodStart: start() } },
      staff(),
    );
    // Coaches granted Rostering's team tools (`rostering:roster`), as a coach on the roster is.
    const mine = await staffMember("Own Hours Ola");
    const other = await staffMember("Own Hours Oli");
    await grant(mine.user, [ROSTER]);
    await grant(other.user, [ROSTER]);
    const spin = await create("bookings.classtype", {
      name: unique("Own spin"),
      rosterBeforeMinutes: 10,
    });
    const at = (ms: number) => new Date(Date.now() + ms).toISOString();
    for (const [who, days] of [
      [mine, 21],
      [mine, 19],
      [other, 18],
    ] as const) {
      const startsAt = at(-days * DAY);
      await create(CLASS, {
        classType: spin,
        startsAt,
        endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
        timezone: ZONE,
        places: 10,
        staffMember: who.profile,
      });
    }
    for (const who of [mine, other]) {
      await run(
        "x.rostering.payBasis",
        { account: who.user.id, basis: "by_time", from: localDate(-60 * DAY) },
        staff(),
      );
    }
    // The period an earlier test locked and reopened: open now, a preview.
    const open = await same(mine.user);
    expect(open.period).toMatchObject({ locked: false, preview: true });
    expect(open.lines).toHaveLength(2);
    expect(open.totals.find((t) => t.kindName.startsWith("Own spin"))).toMatchObject({
      shifts: 2,
      minutes: 140,
      hours: "2.33",
    });
    const text = JSON.stringify(open);
    expect(text).not.toContain(other.user.id);
    expect(text).not.toContain("Own Hours Oli");
    // An account in the input names nobody: still their own.
    const asked = await run<Own>(
      "x.rostering.myPay",
      { start: start(), account: other.user.id },
      asUser(mine.user),
    );
    expect(asked.lines.map((l) => l.id)).toEqual(open.lines.map((l) => l.id));
    // Locked: the locked lines, the same as the pay holder's.
    await run("x.rostering.lock", { start: start() }, staff());
    const locked = await same(mine.user);
    expect(locked.period).toMatchObject({ locked: true, preview: false });
    await run("x.rostering.reopen", { start: start(), reason: "Checked again" }, staff());
    // The periods: dates and state only.
    const periods = await run<{ periods: Record<string, unknown>[] }>(
      "x.rostering.myPayPeriods",
      {},
      asUser(mine.user),
    );
    expect(periods.periods.length).toBeLessThanOrEqual(13);
    for (const p of periods.periods) {
      expect(Object.keys(p).sort()).toEqual(["end", "ended", "start", "state", "version", "zone"]);
    }
  });

  it("a cleaner granted nothing extra reads only their own, and is told when not counted", async () => {
    const cleaner = await fixedRole("Cleaner Own", "rostering.team");
    const own = await run<Own>("x.rostering.myPay", { start: start() }, asUser(cleaner));
    expect(own).toMatchObject({ counted: false, basis: "not_counted", lines: [], totals: [] });
    expect(own.minutes).toBeNull();
    // The pay holder's tools stay out of reach.
    for (const name of ["x.rostering.periods", "x.rostering.periodTotals", "x.rostering.export"]) {
      expect((await refusal(run(name, { start: start() }, asUser(cleaner)))).code, name).toBe(
        "forbidden",
      );
    }
  });

  it("an assistant, MCP, an automation and another pack's code are refused", async () => {
    const { user } = await staffMember("Own Hours Ai");
    await grant(user, [ROSTER]);
    for (const name of ["x.rostering.myPay", "x.rostering.myPayPeriods"]) {
      for (const actor of ["assistant", "mcp"] as const) {
        const ctx = asUser(user, {
          actor,
          origin: { surface: actor === "mcp" ? "mcp" : "assistant" },
        });
        expect((await refusal(run(name, {}, ctx))).code, `${name} ${actor}`).toBe("forbidden");
      }
      const viaAutomation = await refusal(
        run(
          name,
          {},
          staff({
            actor: "automation",
            origin: { surface: "automation", automationId: "fixture.probe" },
          }),
        ),
      );
      // A person's own read: an automation is not a person.
      expect(viaAutomation.code, name).toBe("forbidden");
    }
    // Rostering's tool from another pack's code: an extension is not a person.
    const viaPack = await refusal(run("x.rosterrelay.payRelay", {}, staff()));
    expect(JSON.stringify(viaPack)).toContain("cannot be called by extension actors");
    // A person's own tool of another pack asking the host directly: the operation's own guard.
    expect(JSON.stringify(await refusal(run("x.rosterrelay.ownPayRelay", {}, staff())))).toContain(
      "pay_pack",
    );
  });

  it("the read is audited as which period, never its figures", async () => {
    const results = await rawSql.all<{ input: string | null; result: string | null }>(
      "SELECT input, result FROM core_audit WHERE operation IN ('staffing.myPay', 'x.rostering.myPay')",
    );
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(`${r.input} ${r.result}`).not.toMatch(/"minutes"|"hours"|by_time|by_class|counted/);
    }
  });
});

// --- The review of PR #287 -----------------------------------------------------------------------

describe("a redacted input in the approval queue is read only by who could approve it", () => {
  it("why a shift was not worked: a viewer and a member see it redacted; a rosterer and an admin see it", async () => {
    const shift = await dutyShift(-30 * HOUR, admin.id);
    const asked = await refusal(
      run(
        "x.rostering.markNotWorked",
        { object: SHIFT, id: shift, reason: "A private reason" },
        staff({ actor: "assistant", origin: { surface: "assistant" } }),
      ),
    );
    expect(asked.code).toBe("pending_approval");
    const actionId = (asked.details as { actionId: string }).actionId;
    const row = await rawSql.first<{ change_set_id: string }>(
      "SELECT change_set_id FROM core_pending_action WHERE id = ?",
      actionId,
    );
    const changeSetId = row?.change_set_id as string;
    const viewer = await account("Viewer Rex", "viewer");
    const member = await account("Member Rex", "member");
    const rosterer = await account("Rosterer Rex", "member");
    await grant(rosterer, [MANAGE]);
    const reads = async (user: ActingUser) => {
      const got = JSON.stringify(await run("approval.get", { changeSetId }, asUser(user)));
      const status = JSON.stringify(await run("approval.status", { actionId }, asUser(user)));
      const list = JSON.stringify(await run("approval.list", { status: "all" }, asUser(user)));
      expect(list).not.toContain("A private reason");
      expect(got.includes("A private reason")).toBe(status.includes("A private reason"));
      return got.includes("A private reason");
    };
    expect(await reads(viewer)).toBe(false);
    expect(await reads(member)).toBe(false);
    expect(await reads(rosterer)).toBe(true);
    expect(await reads(admin)).toBe(true);
    const redacted = await run<{ actions: { id: string; input: { reason?: unknown } }[] }>(
      "approval.get",
      { changeSetId },
      asUser(member),
    );
    expect(redacted.actions.find((a) => a.id === actionId)?.input.reason).toBe("[redacted]");
    // What the queue's notice says names nothing of it.
    const notices = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE title LIKE '%A private reason%' OR body LIKE '%A private reason%'",
    );
    expect(notices?.n).toBe(0);
  });
});

describe("what pay is totalled from is a rosterer's to change, with Rostering installed", () => {
  const minutes = "rosterBeforeMinutes";
  const ai = () => staff({ actor: "assistant", origin: { surface: "assistant" } });
  async function people() {
    const member = await account(unique("Member Min"), "member");
    const rosterer = await account(unique("Rosterer Min"), "member");
    await grant(rosterer, [MANAGE]);
    return { member, rosterer };
  }
  const rostering = async (promise: Promise<unknown>) => {
    const e = await refusal(promise);
    expect([e.code, e.details?.rule]).toEqual(["forbidden", "rostering"]);
  };

  it("a class type's set-up and pack-down minutes, by update, create and createMany", async () => {
    const { member, rosterer } = await people();
    const kind = await create("bookings.classtype", { name: unique("Pilates") });
    await rostering(
      run(
        "record.update",
        { object: "bookings.classtype", id: kind, values: { [minutes]: 30 } },
        asUser(member),
      ),
    );
    await rostering(
      run(
        "record.update",
        { object: "bookings.classtype", id: kind, values: { rosterAfterMinutes: 30 } },
        asUser(member),
      ),
    );
    await rostering(
      run(
        "record.create",
        { object: "bookings.classtype", values: { name: unique("Barre"), [minutes]: 30 } },
        asUser(member),
      ),
    );
    await rostering(
      run(
        "record.createMany",
        { object: "bookings.classtype", records: [{ name: unique("Barre"), [minutes]: 30 }] },
        asUser(member),
      ),
    );
    // The rest of a class type is still a member's, and a rosterer sets the minutes.
    await run(
      "record.update",
      { object: "bookings.classtype", id: kind, values: { colour: "#123456" } },
      asUser(member),
    );
    await run(
      "record.update",
      { object: "bookings.classtype", id: kind, values: { [minutes]: 15 } },
      asUser(rosterer),
    );
    expect((await get("bookings.classtype", kind))[minutes]).toBe(15);
  });

  it("an assistant's change of them waits, and only a rosterer's approval applies it", async () => {
    const { member, rosterer } = await people();
    const kind = await create("bookings.classtype", { name: unique("Spin") });
    const asked = await refusal(
      run(
        "record.update",
        { object: "bookings.classtype", id: kind, values: { [minutes]: 45 } },
        ai(),
      ),
    );
    expect(asked.code).toBe("pending_approval");
    const id = (asked.details as { actionId: string }).actionId;
    expect((await refusal(run("approval.approve", { actionIds: [id] }, asUser(member)))).code).toBe(
      "forbidden",
    );
    await run("approval.approve", { actionIds: [id] }, asUser(rosterer));
    expect((await get("bookings.classtype", kind))[minutes]).toBe(45);
  });

  it("the times of a class that has started: a rosterer's; a future class still a member's", async () => {
    const { member, rosterer } = await people();
    const c = await staffMember(unique("Coach Min"));
    const started = await klass(-2 * DAY, c.profile);
    const future = await klass(20 * DAY, c.profile);
    const later = (id: string, hours: number) =>
      get(CLASS, id).then((v) => ({
        endsAt: new Date(Date.parse(String(v.startsAt)) + hours * HOUR).toISOString(),
      }));
    await rostering(
      run(
        "record.update",
        { object: CLASS, id: started, values: await later(started, 5) },
        asUser(member),
      ),
    );
    // Nor moved into the past by a member.
    await rostering(
      run(
        "record.update",
        {
          object: CLASS,
          id: future,
          values: {
            startsAt: new Date(atLocal(-3, 12, ZONE)).toISOString(),
            endsAt: new Date(atLocal(-3, 12, ZONE) + HOUR).toISOString(),
          },
        },
        asUser(member),
      ),
    );
    await run(
      "record.update",
      { object: CLASS, id: future, values: await later(future, 2) },
      asUser(member),
    );
    await run(
      "record.update",
      { object: CLASS, id: started, values: await later(started, 2) },
      asUser(rosterer),
    );
  });
});

// --- Step 5 (ADR 0628): each rostered person's private calendar feed ------------------------------

describe("the calendar feed on the shipped pack (step 5, criterion 9)", () => {
  const tokenOf = (path: string) =>
    /^\/api\/v1\/staffing\/feed\/([A-Za-z0-9_-]{43})\.ics$/.exec(path)?.[1] as string;

  it("a cleaner makes their own; it shows their duty shifts and the address is kept nowhere", async () => {
    const cleaner = await fixedRole("Cleaner Feed", "rostering.team");
    const shift = await dutyShift(3 * DAY, cleaner.id);
    const other = await dutyShift(3 * DAY, null);
    const made = await run<{ path: string }>("x.rostering.feedRotate", {}, asUser(cleaner));
    const token = tokenOf(made.path);
    expect(token).toBeTruthy();
    expect(await run("x.rostering.feed", {}, asUser(cleaner))).toMatchObject({ active: true });
    const feed = await readStaffFeed(db.query, token, new Date());
    expect(feed?.shifts.map((s) => s.id)).toEqual([shift]);
    expect(feed?.shifts[0]).toMatchObject({ object: SHIFT, place: "Main floor" });
    expect(feed?.shifts.map((s) => s.id)).not.toContain(other);
    // The tool that made it is what the account must still be able to call.
    const row = await rawSql.first<{ tool: string }>(
      "SELECT tool FROM core_staff_feed WHERE account_id = ?",
      cleaner.id,
    );
    expect(row?.tool).toBe("x.rostering.feedRotate");
    // Not in the audit log, a tool run's record or a notice.
    for (const query of [
      "SELECT CAST(input AS text) || coalesce(CAST(result AS text), '') || coalesce(CAST(error AS text), '') AS t FROM core_audit",
      "SELECT coalesce(CAST(error AS text), '') || CAST(logs AS text) || CAST(operations AS text) AS t FROM core_extension_runs",
      "SELECT title || coalesce(body, '') AS t FROM core_notifications",
    ]) {
      const results = await rawSql.all<{ t: string }>(query);
      expect(results.map((r) => r.t).join("\n"), query).not.toContain(token);
    }
    // A new address: the old one reads nothing.
    const again = tokenOf(
      (await run<{ path: string }>("x.rostering.feedRotate", {}, asUser(cleaner))).path,
    );
    expect(await readStaffFeed(db.query, token, new Date())).toBeNull();
    expect(await readStaffFeed(db.query, again, new Date())).not.toBeNull();
  });

  it("an assistant or an MCP client never makes, changes or revokes one, and may say whether one exists", async () => {
    const cleaner = await fixedRole("Cleaner Ai", "rostering.team");
    for (const actor of ["assistant", "mcp"] as const) {
      for (const name of ["x.rostering.feedRotate", "x.rostering.feedRevoke"]) {
        const error = await refusal(run(name, {}, asUser(cleaner, { actor })));
        expect(error.code, `${name} ${actor}`).toBe("forbidden");
      }
    }
    expect(await run("x.rostering.feed", {}, asUser(cleaner, { actor: "assistant" }))).toEqual({
      active: false,
      createdAt: null,
    });
  });

  it("a coach's feed comes with the role (stage 79 step 12): a grant taken away leaves it", async () => {
    const { user, profile } = await staffMember("Coach Feed");
    await grant(user, [ROSTER]);
    const own = await klass(2 * DAY, profile);
    const token = tokenOf(
      (await run<{ path: string }>("x.rostering.feedRotate", {}, asUser(user))).path,
    );
    const feed = await readStaffFeed(db.query, token, new Date());
    expect(feed?.shifts.map((s) => s.id)).toEqual([own]);
    // A class's own title and the class type are the business's; the feed's title is the kind.
    expect(feed?.shifts[0]?.object).toBe(CLASS);
    // Rostering's part of the coach role still gives the team's tools: the feed stays.
    await grant(user, []);
    expect((await readStaffFeed(db.query, token, new Date()))?.shifts.map((s) => s.id)).toEqual([
      own,
    ]);
  });

  it("deactivating a cleaner revokes it with their shifts", async () => {
    const cleaner = await fixedRole("Cleaner Leaves", "rostering.team");
    await dutyShift(5 * DAY, cleaner.id);
    const token = tokenOf(
      (await run<{ path: string }>("x.rostering.feedRotate", {}, asUser(cleaner))).path,
    );
    const refused = await refusal(run("user.deactivate", { id: cleaner.id }, staff()));
    await run(
      "user.deactivate",
      { id: cleaner.id, confirm: refused.details?.count as number },
      staff(),
    );
    expect(await readStaffFeed(db.query, token, new Date())).toBeNull();
  });
});
