// Stage 58 step 3 (ADR 0852): pay counts approved recorded hours. The switch (`recordedFrom`, set
// only after the last stored period), a period's lines from approved entries beside the roster
// (a shift not recorded counted as rostered and flagged; a job entry and other work as lines of
// their own; breaks subtracted; set-up minutes not added to recorded lines; a by-class coach's
// entries change nothing; a shift marked not worked with an entry for review; a shift before the
// switch counted from the roster), leave lines for an hourly and a salaried person stored at the
// lock, the lock refused while an entry or a leave request waits, the lock's triggers over entries
// and leave, the export's added columns and leave section, a person's own pay, and reopening.
// Acceptance criteria 8 and 9.
//
// The fixture is worked out by hand: the fortnight Monday 2 to Sunday 15 November 2026 in Sydney
// (daylight time, +11:00 throughout); the period before it (19 October to 1 November) is locked
// first. Every operation is called as a shipped pack's tool run would call it. Every clock is
// injected.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const ext = extId("stprec");
const KIND = `${ext}.kind`;
const DUTY = `${ext}.duty`;
const KLASS = `${ext}.klass`;
const JOB = `${ext}.job`;
const JOBTYPE = `${ext}.jobtype`;
const ZONE = "Australia/Sydney";

const shiftFields = {
  name: { type: "text", label: "Name" },
  kind: { type: "relation", label: "Kind", to: `${ext}.kind` },
  staff: { type: "user", label: "Staff" },
  startsAt: { type: "datetime", label: "Starts at" },
  endsAt: { type: "datetime", label: "Ends at" },
  state: {
    type: "select",
    label: "State",
    options: [
      { value: "scheduled", label: "Scheduled" },
      { value: "cancelled", label: "Cancelled" },
    ],
  },
};
const shiftStates = {
  field: "state",
  initial: "scheduled",
  moves: [{ from: "scheduled", to: "cancelled", by: ["staff"] }],
};
const staffed = {
  who: { field: "staff" },
  starts: "startsAt",
  ends: "endsAt",
  kind: "kind",
  live: ["scheduled"],
  payBefore: { field: "kind.before" },
  payAfter: { field: "kind.after" },
};

const fixture = manifest(ext, {
  objects: {
    kind: {
      label: "Kind",
      plural: "Kinds",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        before: { type: "number", label: "Set-up minutes" },
        after: { type: "number", label: "Pack-down minutes" },
      },
    },
    duty: {
      label: "Duty shift",
      plural: "Duty shifts",
      titleField: "name",
      fields: shiftFields,
      states: shiftStates,
      staffed,
      indexes: [["startsAt"]],
    },
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: shiftFields,
      states: shiftStates,
      staffed,
      indexes: [["startsAt"]],
    },
    jobtype: {
      label: "Job type",
      plural: "Job types",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
    job: {
      label: "Job",
      plural: "Jobs",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        jobType: { type: "relation", label: "Job type", to: `${ext}.jobtype` },
        state: {
          type: "select",
          label: "State",
          options: [{ value: "scheduled", label: "Scheduled" }],
        },
      },
      states: { field: "state", initial: "scheduled", moves: [] },
      workedOn: { live: ["scheduled"], title: "name", kind: "jobType", readers: `${ext}:jobs` },
    },
  },
} as never);

/** The installed manifest's parts the host reads: who rosters and pays, and the settings. */
const installed = {
  grantable: [`${ext}:manage`, `${ext}:pay`],
  restricted: [`${ext}:manage`, `${ext}:pay`],
  settings: {
    payPeriod: {
      type: "select",
      label: "Pay period",
      default: "fortnightly",
      options: [
        { value: "weekly", label: "Weekly" },
        { value: "fortnightly", label: "Fortnightly" },
        { value: "monthly", label: "Monthly" },
      ],
    },
    payPeriodStart: { type: "text", label: "Starts" },
    payPeriodDay: { type: "number", label: "Day", default: 1 },
    recordsTime: { type: "boolean", label: "Staff record their time", default: false },
    enterDays: { type: "number", label: "Time is entered up to (days back)", default: 14 },
    matchMinutes: { type: "number", label: "Matches the roster within", default: 5 },
    recordedFrom: { type: "text", label: "Pay counts recorded hours from" },
  },
  staffing: {
    rosters: `${ext}:manage`,
    pays: `${ext}:pay`,
    settings: {
      payPeriod: "payPeriod",
      payPeriodStart: "payPeriodStart",
      payPeriodDay: "payPeriodDay",
      recordsTime: "recordsTime",
      enterDays: "enterDays",
      matchMinutes: "matchMinutes",
      recordedFrom: "recordedFrom",
    },
  },
};

const BEFORE = "2026-10-01T00:00:00.000Z";
/** 11:00 on Wednesday 28 October in Sydney: before every shift of the fortnight. */
const EARLY = "2026-10-28T00:00:00.000Z";
/** 14:00 on Monday 16 November in Sydney: the fortnight has ended. */
const AFTER = "2026-11-16T03:00:00.000Z";
const PREVIOUS = "2026-10-19";
const START = "2026-11-02";
const OPS = [
  "staffing.time.enter",
  "staffing.time.withdraw",
  "staffing.time.approve",
  "staffing.time.reject",
  "staffing.leave.saveType",
  "staffing.leave.request",
  "staffing.leave.requestFor",
  "staffing.leave.cancel",
  "staffing.leave.cancelApproved",
  "staffing.leave.setBalance",
  "staffing.markNotWorked",
  "staffing.payBasis",
  "staffing.payPeriod.totals",
  "staffing.payPeriod.lock",
  "staffing.payPeriod.reopen",
  "staffing.payPeriod.export",
  "staffing.myPay",
];

let admin: ActingUser;
let extUser: ActingUser;
const people: Record<string, ActingUser> = {};
type Flags = { humanOnly?: boolean; personApproves?: boolean };
const tool = (user: ActingUser, now = AFTER, flags: Flags = { humanOnly: true }) =>
  context(extUser, {
    actor: "extension",
    clock: () => new Date(now),
    extension: {
      id: ext,
      permissions: { operations: OPS, objects: {} } as never,
      tool: {
        name: "pay",
        humanOnly: flags.humanOnly ?? false,
        ...(flags.personApproves ? { personApproves: true } : {}),
        permission: `${ext}:pay`,
        calledBy: { account: user.id, actor: "human" },
      },
    },
  });
const call = <T = Record<string, unknown>>(
  name: string,
  input: unknown,
  user: ActingUser,
  now = AFTER,
  flags: Flags = { humanOnly: true },
) => invokeByName(name, input, tool(user, now, flags)) as Promise<T>;
async function refusal(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeTruthy();
  return error as { code: string; message: string; details?: Record<string, unknown> };
}
/** A raw statement must be refused by the pay lock (not by anything else). */
async function refusedByLock(sql: string, ...binds: unknown[]) {
  const error = await env.DB.prepare(sql)
    .bind(...binds)
    .run()
    .then(
      () => null,
      (e: unknown) => e,
    );
  expect(error, `not refused: ${sql}`).toBeTruthy();
  expect(String((error as Error).message), sql).toMatch(/lock/i);
}

/** A local Sydney wall-clock time in October or November 2026 (+11:00) as an ISO instant. */
const sydney = (local: string) => new Date(`${local}:00+11:00`).toISOString();
const unix = (local: string) => Date.parse(sydney(local)) / 1000;

async function create(object: string, values: Record<string, unknown>) {
  return (
    (await invokeByName(
      "record.create",
      { object, values },
      context(admin, { clock: () => new Date(BEFORE) }),
    )) as { id: string }
  ).id;
}

const shifts: Record<string, string> = {};
const entries: Record<string, string> = {};
let cleaning: string;
let strength: string;
let job: string;
let annual: string;

async function duty(key: string, who: string, from: string, to: string) {
  shifts[key] = await create(DUTY, {
    name: key,
    kind: cleaning,
    staff: people[who]?.id,
    startsAt: sydney(from),
    endsAt: sydney(to),
  });
}
type Entered = { id: string; entry: { state: string } };
async function enter(
  key: string,
  who: string,
  from: string,
  to: string,
  against: { object: string; id: string } | null,
  breakMinutes = 0,
) {
  const out = await call<Entered>(
    "staffing.time.enter",
    { startsAt: from, endsAt: to, breakMinutes, against },
    people[who] as ActingUser,
  );
  entries[key] = out.id;
  return out.entry.state;
}

beforeAll(async () => {
  admin = await createUser("admin");
  await env.DB.prepare("UPDATE core_user SET name = 'Owner Ana' WHERE id = ?").bind(admin.id).run();
  extUser = await createUser("member");
  await env.DB.prepare("UPDATE core_user SET kind = 'extension' WHERE id = ?")
    .bind(extUser.id)
    .run();
  await env.DB.prepare(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  )
    .bind(JSON.stringify(ZONE), BEFORE)
    .run();
  await reconcile(fixture, BEFORE);
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
  )
    .bind(ext, JSON.stringify(installed), admin.id, BEFORE, BEFORE)
    .run();
  await env.DB.prepare(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?)",
  )
    .bind(
      ext,
      JSON.stringify({ payPeriodStart: PREVIOUS, recordsTime: true, enterDays: 62 }),
      BEFORE,
      admin.id,
    )
    .run();

  for (const name of ["Cleaner Di", "Class Bo", "Salaried Cy", "Hourly Ed"]) {
    const user = await createUser("member");
    await env.DB.prepare("UPDATE core_user SET name = ? WHERE id = ?").bind(name, user.id).run();
    people[name.split(" ")[1] as string] = { ...user, name };
  }
  const bases: [string, string][] = [
    ["Di", "by_time"],
    ["Bo", "by_class"],
    ["Cy", "not_counted"],
    ["Ed", "by_time"],
  ];
  for (const [who, basis] of bases) {
    await call(
      "staffing.payBasis",
      { account: people[who]?.id, basis, from: "2026-01-01" },
      admin,
      BEFORE,
    );
  }

  cleaning = await create(KIND, { name: "Cleaning", before: 10, after: 5 });
  strength = await create(KIND, { name: "Strength", before: 10, after: 5 });
  const fitOut = await create(JOBTYPE, { name: "Fit-out" });
  job = await create(JOB, { name: "Fit-out at Smith St", jobType: fitOut });

  // The period before: one shift, counted from the roster, locked in the first test.
  await duty("P0", "Di", "2026-10-26T18:00", "2026-10-26T20:00");
  // The fortnight. Each duty is 2 hours (4 for S4) with 10 set-up and 5 pack-down minutes.
  await duty("S0", "Di", "2026-11-02T18:00", "2026-11-02T20:00"); // before the switch
  await duty("S1", "Di", "2026-11-04T18:00", "2026-11-04T20:00"); // matches
  await duty("S2", "Di", "2026-11-05T18:00", "2026-11-05T20:00"); // late, approved as is
  await duty("S3", "Di", "2026-11-06T18:00", "2026-11-06T20:00"); // approved changed, a break
  await duty("S4", "Di", "2026-11-07T08:00", "2026-11-07T12:00"); // two entries
  await duty("S5", "Di", "2026-11-09T18:00", "2026-11-09T20:00"); // nothing recorded
  await duty("S6", "Di", "2026-11-10T18:00", "2026-11-10T20:00"); // marked not worked
  await duty("S7", "Di", "2026-11-14T08:00", "2026-11-14T10:00"); // its entry rejected
  shifts.K1 = await create(KLASS, {
    name: "K1",
    kind: strength,
    staff: people.Bo?.id,
    startsAt: sydney("2026-11-04T06:00"),
    endsAt: sydney("2026-11-04T07:00"),
  });
  const on = (key: string, object = DUTY) => ({ object, id: shifts[key] as string });

  expect(await enter("S0", "Di", "2026-11-02T18:00", "2026-11-02T19:00", on("S0"))).toBe("waiting");
  expect(await enter("S1", "Di", "2026-11-04T18:02", "2026-11-04T20:03", on("S1"))).toBe(
    "approved",
  );
  expect(await enter("S2", "Di", "2026-11-05T18:25", "2026-11-05T20:00", on("S2"))).toBe("waiting");
  expect(await enter("S3", "Di", "2026-11-06T17:50", "2026-11-06T20:40", on("S3"), 30)).toBe(
    "waiting",
  );
  expect(await enter("S4a", "Di", "2026-11-07T08:00", "2026-11-07T10:00", on("S4"))).toBe(
    "waiting",
  );
  expect(await enter("S4b", "Di", "2026-11-07T10:30", "2026-11-07T12:00", on("S4"))).toBe(
    "waiting",
  );
  expect(await enter("S6", "Di", "2026-11-10T18:00", "2026-11-10T20:00", on("S6"))).toBe(
    "approved",
  );
  expect(
    await enter("J1", "Di", "2026-11-12T09:00", "2026-11-12T12:00", { object: JOB, id: job }, 15),
  ).toBe("waiting");
  expect(await enter("O1", "Di", "2026-11-13T13:00", "2026-11-13T14:00", null)).toBe("waiting");
  expect(await enter("S7", "Di", "2026-11-14T08:30", "2026-11-14T10:00", on("S7"))).toBe("waiting");
  expect(await enter("K1", "Bo", "2026-11-04T05:45", "2026-11-04T07:10", on("K1", KLASS))).toBe(
    "waiting",
  );
  expect(await enter("E1", "Ed", "2026-11-14T10:00", "2026-11-14T11:00", null)).toBe("waiting");

  await call(
    "staffing.time.approve",
    {
      ids: ["S0", "S2", "S3", "S4a", "S4b", "J1", "O1", "K1"].map((k) => entries[k]),
      changes: [
        {
          id: entries.S3,
          startsAt: "2026-11-06T18:00",
          endsAt: "2026-11-06T20:30",
          breakMinutes: 30,
        },
      ],
    },
    admin,
  );
  await call("staffing.time.reject", { id: entries.S7, why: "Wrong start" }, admin);
  await call(
    "staffing.markNotWorked",
    { object: DUTY, id: shifts.S6, reason: "Closed for the plumber" },
    admin,
    AFTER,
    { personApproves: true },
  );

  // Leave: an hours type keeping a balance; Di (hourly) and Cy (salaried) each have a day.
  annual = (
    await call<{ type: { id: string } }>(
      "staffing.leave.saveType",
      { name: "Annual leave", unit: "hours", keepsBalance: true, belowZero: "warn", paid: true },
      admin,
      EARLY,
      { humanOnly: true, personApproves: true },
    )
  ).type.id;
  for (const who of ["Di", "Cy", "Ed"]) {
    await call(
      "staffing.leave.setBalance",
      { account: people[who]?.id, type: annual, amount: 2280, note: "Opening balance" },
      admin,
      EARLY,
    );
  }
  await call(
    "staffing.leave.requestFor",
    {
      account: people.Di?.id,
      type: annual,
      startDate: "2026-11-08",
      amounts: [{ date: "2026-11-08", amount: 240 }],
      approve: true,
    },
    admin,
    EARLY,
  );
  await call(
    "staffing.leave.requestFor",
    {
      account: people.Cy?.id,
      type: annual,
      startDate: "2026-11-10",
      amounts: [{ date: "2026-11-10", amount: 456 }],
      approve: true,
    },
    admin,
    EARLY,
  );
}, 120_000);

type Line = {
  account: string;
  name: string;
  object: string;
  id: string;
  kindName: string;
  title: string;
  localDate: string;
  shiftMinutes: number;
  beforeMinutes: number;
  afterMinutes: number;
  countedMinutes: number;
  counted: boolean;
  source?: string;
  rosteredMinutes?: number;
  recordedMinutes?: number;
  breakMinutes?: number;
  entries?: number;
  notRecorded?: boolean;
  approvedBy?: unknown;
};
type Total = {
  name: string;
  kindName: string;
  shifts: number;
  minutes: number;
  hours: string;
  notWorked: number;
};
type Totals = { totals: Total[]; lines: Line[]; minutes: number };
const totals = () => call<Totals>("staffing.payPeriod.totals", { start: START }, admin);
const diLines = (out: Totals) =>
  new Map(out.lines.filter((l) => l.name === "Cleaner Di").map((l) => [l.title, l]));

describe("the switch, recordedFrom (step 3, item 1)", () => {
  it("leaves pay counted from the roster while it is empty", async () => {
    const out = await totals();
    const di = diLines(out);
    expect([...di.keys()].sort()).toEqual(["S0", "S1", "S2", "S3", "S4", "S5", "S6", "S7"]);
    for (const line of out.lines) expect(line.source, line.title).toBe("roster");
    expect(di.get("S1")).toMatchObject({ countedMinutes: 135, beforeMinutes: 10, afterMinutes: 5 });
    expect(di.get("S5")?.notRecorded).toBe(false);
  });

  it("is refused inside or before the last stored period, and taken after it", async () => {
    await call("staffing.payPeriod.lock", { start: PREVIOUS }, admin);
    const settings = (value: string) =>
      invokeByName(
        "extensionSettings.update",
        { extension: ext, values: { recordedFrom: value } },
        context(admin, { clock: () => new Date(AFTER) }),
      );
    expect((await refusal(settings("2026-11-01"))).details?.rule).toBe("pay_period_held");
    expect((await refusal(settings("2026-10-20"))).details?.rule).toBe("pay_period_held");
    await settings("2026-11-04");
  });
});

describe("a fortnight from recorded hours (criterion 8)", () => {
  it("counts approved entries, the roster where nothing was approved, exactly as by hand", async () => {
    const out = await totals();
    const di = diLines(out);
    expect([...di.keys()].sort()).toEqual(
      ["Fit-out at Smith St", "Other work", "S0", "S1", "S2", "S3", "S4", "S5", "S6", "S7"].sort(),
    );
    // Before the switch (4 November): the roster, set-up and pack-down added; its entry ignored.
    expect(di.get("S0")).toMatchObject({
      source: "roster",
      countedMinutes: 135,
      beforeMinutes: 10,
      afterMinutes: 5,
      notRecorded: false,
    });
    // Matched within 5 minutes, approved by the host: 18:02 to 20:03.
    expect(di.get("S1")).toMatchObject({
      source: "entry",
      countedMinutes: 121,
      recordedMinutes: 121,
      rosteredMinutes: 135,
      beforeMinutes: 0,
      afterMinutes: 0,
      entries: 1,
      notRecorded: false,
    });
    // 25 minutes late, approved as is.
    expect(di.get("S2")).toMatchObject({
      source: "entry",
      countedMinutes: 95,
      rosteredMinutes: 135,
    });
    expect(JSON.stringify(di.get("S2")?.approvedBy)).toContain("Owner Ana");
    // Approved changed to 18:00 to 20:30 with a 30-minute break: 150 less 30.
    expect(di.get("S3")).toMatchObject({ source: "entry", countedMinutes: 120, breakMinutes: 30 });
    // Two entries on one shift, summed on one line: 120 + 90.
    expect(di.get("S4")).toMatchObject({
      source: "entry",
      countedMinutes: 210,
      entries: 2,
      rosteredMinutes: 255,
    });
    // Nothing recorded: counted as rostered with its set-up minutes, flagged.
    expect(di.get("S5")).toMatchObject({
      source: "roster",
      countedMinutes: 135,
      notRecorded: true,
    });
    // Its entry rejected: as if nothing was recorded.
    expect(di.get("S7")).toMatchObject({
      source: "roster",
      countedMinutes: 135,
      notRecorded: true,
    });
    // Marked not worked: counts nothing, though an approved entry is against it.
    expect(di.get("S6")).toMatchObject({ counted: false, countedMinutes: 0 });
    // A job with no shift: a line of its own, the job's kind and title, less its break.
    expect(di.get("Fit-out at Smith St")).toMatchObject({
      source: "entry",
      object: JOB,
      id: job,
      kindName: "Fit-out",
      shiftMinutes: 0,
      countedMinutes: 165,
      breakMinutes: 15,
    });
    // Other work: the entry itself.
    expect(di.get("Other work")).toMatchObject({
      source: "entry",
      object: "core_time_entry",
      id: entries.O1,
      kindName: "Other work",
      shiftMinutes: 0,
      countedMinutes: 60,
    });
    // A per-class coach's entry changes nothing: 60 + 10 + 5.
    const k1 = out.lines.find((l) => l.title === "K1");
    expect(k1).toMatchObject({ countedMinutes: 75, notRecorded: false });

    const mine = out.totals.filter((t) => t.name === "Cleaner Di");
    const by = (kind: string) => mine.find((t) => t.kindName === kind);
    expect(by("Cleaning")).toMatchObject({ shifts: 7, minutes: 951, hours: "15.85", notWorked: 1 });
    expect(by("Fit-out")).toMatchObject({ shifts: 1, minutes: 165, hours: "2.75" });
    expect(by("Other work")).toMatchObject({ shifts: 1, minutes: 60, hours: "1.00" });
    expect(out.minutes).toBe(951 + 165 + 60 + 75);
  });
});

let periodId: string;
let lockedLines: Line[];

describe("the lock (criterion 8)", () => {
  it("is refused while an entry dated in the period waits, saying whose", async () => {
    const e = await refusal(call("staffing.payPeriod.lock", { start: START }, admin));
    expect(e.details?.rule).toBe("time_waiting");
    expect(e.message).toContain("Hourly Ed");
    await call("staffing.time.withdraw", { id: entries.E1 }, people.Ed as ActingUser);
  });

  it("is refused while a leave request with a date in the period waits", async () => {
    const asked = await call<{ request: { id: string } }>(
      "staffing.leave.request",
      { type: annual, startDate: "2026-11-13", amounts: [{ date: "2026-11-13", amount: 240 }] },
      people.Ed as ActingUser,
      "2026-11-12T00:00:00.000Z",
    );
    const e = await refusal(call("staffing.payPeriod.lock", { start: START }, admin));
    expect(e.details?.rule).toBe("leave_waiting");
    entries.EdLeave = asked.request.id;
    await call(
      "staffing.leave.cancel",
      { id: asked.request.id },
      people.Ed as ActingUser,
      "2026-11-12T01:00:00.000Z",
    );
  });

  it("locks the lines and stores every approved leave day, counted or not", async () => {
    const locked = await call<{ id: string; version: number }>(
      "staffing.payPeriod.lock",
      { start: START },
      admin,
    );
    periodId = locked.id;
    lockedLines = (await totals()).lines;
    expect(lockedLines.find((l) => l.title === "S5")).toMatchObject({ notRecorded: true });
    const stored = await env.DB.prepare(
      "SELECT count(*) AS n FROM core_pay_leave_line WHERE period_id = ?",
    )
      .bind(periodId)
      .first<{ n: number }>();
    expect(stored?.n).toBe(2);
  });

  it("then refuses every change of an entry dated in it, by every statement shape", async () => {
    const o1 = entries.O1 as string;
    const cols =
      "id, account_id, starts, ends, break_minutes, zone, local_date, how, state, made_by, created_at, updated_at";
    const copy = (id: string, from: string, to: string, date: string) =>
      env.DB.prepare(
        `INSERT INTO core_time_entry (${cols}) SELECT ?, account_id, ?, ?, 0, zone, ?, 'entered', 'waiting', made_by, created_at, updated_at FROM core_time_entry WHERE id = ?`,
      ).bind(id, unix(from), unix(to), date, o1);
    // The same statement outside the locked period is taken (the statement itself is sound).
    await copy("tex_s583_open", "2026-11-20T07:00", "2026-11-20T08:00", "2026-11-20").run();
    await env.DB.prepare("DELETE FROM core_time_entry WHERE id = 'tex_s583_open'").run();
    const inside = `INSERT INTO core_time_entry (${cols}) SELECT ?, account_id, ?, ?, 0, zone, ?, 'entered', 'waiting', made_by, created_at, updated_at FROM core_time_entry WHERE id = ?`;
    await refusedByLock(
      inside,
      "tex_s583_in",
      unix("2026-11-15T07:00"),
      unix("2026-11-15T08:00"),
      "2026-11-15",
      o1,
    );
    await refusedByLock(
      `INSERT OR REPLACE INTO core_time_entry (${cols}) SELECT ${cols} FROM core_time_entry WHERE id = ?`,
      o1,
    );
    await refusedByLock(
      `INSERT INTO core_time_entry (${cols}) SELECT ${cols} FROM core_time_entry WHERE id = ? ON CONFLICT (id) DO UPDATE SET note = 'changed'`,
      o1,
    );
    await refusedByLock("UPDATE core_time_entry SET note = 'changed' WHERE id = ?", o1);
    await refusedByLock("UPDATE OR REPLACE core_time_entry SET break_minutes = 5 WHERE id = ?", o1);
    await refusedByLock("DELETE FROM core_time_entry WHERE id = ?", o1);
    const still = await env.DB.prepare(
      "SELECT state, note, break_minutes FROM core_time_entry WHERE id = ?",
    )
      .bind(o1)
      .first();
    expect(still).toMatchObject({ state: "approved", note: null, break_minutes: 0 });
  });

  it("refuses every change of a leave request or day dated in it", async () => {
    const ed = entries.EdLeave as string;
    await refusedByLock("DELETE FROM core_leave_day WHERE request_id = ?", ed);
    await refusedByLock("DELETE FROM core_leave_request WHERE id = ?", ed);
    await refusedByLock(
      "INSERT INTO core_leave_request (id, account_id, type_id, start_date, end_date, zone, starts_at, ends_at, state, asked_by, asked_at, updated_at) SELECT 'lvr_s583_in', account_id, type_id, '2026-11-11', '2026-11-11', zone, ?, ?, 'requested', asked_by, asked_at, updated_at FROM core_leave_request WHERE id = ?",
      sydney("2026-11-11T00:00"),
      sydney("2026-11-12T00:00"),
      ed,
    );
    // An approved request in it is not cancelled, and its balance entry never changes.
    const cy = await env.DB.prepare(
      "SELECT id FROM core_leave_request WHERE account_id = ? AND state = 'approved'",
    )
      .bind(people.Cy?.id)
      .first<{ id: string }>();
    const e = await refusal(
      call("staffing.leave.cancelApproved", { id: cy?.id, why: "Came in after all" }, admin),
    );
    expect(e.details?.rule).toBe("pay_period_locked");
    for (const sql of [
      "UPDATE core_leave_balance_entry SET amount = 0 WHERE request_id = ?",
      "DELETE FROM core_leave_balance_entry WHERE request_id = ?",
    ]) {
      const failed = await env.DB.prepare(sql)
        .bind(cy?.id)
        .run()
        .then(
          () => false,
          () => true,
        );
      expect(failed, sql).toBe(true);
    }
    const left = await env.DB.prepare(
      "SELECT count(*) AS n FROM core_leave_day WHERE request_id = ?",
    )
      .bind(ed)
      .first<{ n: number }>();
    expect(left?.n).toBe(1);
  });
});

/** A CSV's rows as cells (every text cell is quoted by the export). */
function parseCsv(text: string): string[][] {
  return text
    .split("\r\n")
    .slice(0, -1)
    .map((line) => {
      const cells: string[] = [];
      let cell = "";
      let quoted = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quoted) {
          if (c === '"' && line[i + 1] === '"') {
            cell += '"';
            i++;
          } else if (c === '"') quoted = false;
          else cell += c;
        } else if (c === '"') quoted = true;
        else if (c === ",") {
          cells.push(cell);
          cell = "";
        } else cell += c;
      }
      cells.push(cell);
      return cells;
    });
}

describe("the export (criterion 8, item 7)", () => {
  it("appends the recorded columns to each line and adds a leave section", async () => {
    const { csv } = await call<{ csv: string }>(
      "staffing.payPeriod.export",
      { start: START },
      admin,
    );
    const rows = parseCsv(csv);
    const linesHeader = rows.findIndex((r) => r[0] === "name" && r[3] === "start");
    expect(rows[linesHeader]).toEqual([
      "name",
      "staff email",
      "date",
      "start",
      "end",
      "kind",
      "title",
      "place",
      "minutes counted",
      "not worked",
      "list taken",
      "taken by",
      "for review",
      "note",
      "source",
      "rostered minutes",
      "recorded minutes",
      "break minutes",
      "not recorded",
      "approved by",
    ]);
    const leaveHeader = rows.findIndex(
      (r) => r.join("|") === "name|staff email|date|type|paid|unit|amount",
    );
    expect(leaveHeader).toBeGreaterThan(linesHeader);
    expect(rows[leaveHeader - 1]).toEqual([""]);
    const lineRows = rows.slice(linesHeader + 1, leaveHeader - 1);
    const row = (title: string) => lineRows.find((r) => r[6] === title) as string[];
    expect(row("S5")[8]).toBe("135");
    expect(row("S5")[12]).toBe("yes");
    expect(row("S5")[14]).toBe("roster");
    expect(row("S5")[18]).toBe("yes");
    expect(row("S1")[8]).toBe("121");
    expect(row("S1")[14]).toBe("entry");
    expect(row("S1")[15]).toBe("135");
    expect(row("S1")[16]).toBe("121");
    expect(row("S1")[18]).not.toBe("yes");
    expect(row("S2")[8]).toBe("95");
    expect(row("S2")[19]).toContain("Owner Ana");
    expect(row("S3")[8]).toBe("120");
    expect(row("S3")[17]).toBe("30");
    expect(row("S6")[8]).toBe("0");
    expect(row("S6")[12]).toBe("yes");
    expect(row("Fit-out at Smith St")[5]).toBe("Fit-out");
    expect(row("Fit-out at Smith St")[8]).toBe("165");
    expect(row("Other work")[5]).toBe("Other work");
    expect(row("Other work")[8]).toBe("60");
    const summary = rows.find((r) => r[2] === "Cleaner Di" && r[5] === "Cleaning");
    expect(summary?.slice(6)).toEqual(["7", "15.85", "951"]);
    const leave = rows.slice(leaveHeader + 1).filter((r) => r.length > 1);
    expect(leave.map((r) => [r[0], r[2], r[3]])).toEqual(
      expect.arrayContaining([
        ["Cleaner Di", "2026-11-08", "Annual leave"],
        ["Salaried Cy", "2026-11-10", "Annual leave"],
      ]),
    );
    expect(leave).toHaveLength(2);
    for (const r of leave) expect(r).toHaveLength(7);
  });
});

describe("a person's own pay (criterion 9)", () => {
  it("equals the pay holder's lines for them, with their leave, no approver and nobody else", async () => {
    const mine = await call<{ lines: Line[] }>(
      "staffing.myPay",
      { start: START },
      people.Di as ActingUser,
    );
    const pick = (l: Line) => ({
      title: l.title,
      localDate: l.localDate,
      countedMinutes: l.countedMinutes,
      source: l.source,
      rosteredMinutes: l.rosteredMinutes,
      recordedMinutes: l.recordedMinutes,
      breakMinutes: l.breakMinutes,
      notRecorded: l.notRecorded,
    });
    const sort = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title);
    expect(mine.lines.map(pick).sort(sort)).toEqual(
      lockedLines
        .filter((l) => l.name === "Cleaner Di")
        .map(pick)
        .sort(sort),
    );
    for (const l of mine.lines) expect(l).not.toHaveProperty("approvedBy");
    const text = JSON.stringify(mine);
    expect(text).not.toContain("Owner Ana");
    expect(text).toContain("2026-11-08");
    expect(text).toContain("Annual leave");
    for (const other of ["Salaried Cy", "Class Bo", "Hourly Ed"]) {
      expect(text).not.toContain(other);
    }
  });
});

describe("reopening (criterion 8)", () => {
  it("locks again to the same lines and leave when nothing changed", async () => {
    await call("staffing.payPeriod.reopen", { start: START, reason: "Checking" }, admin);
    const again = await call<{ id: string; version: number }>(
      "staffing.payPeriod.lock",
      { start: START },
      admin,
    );
    expect(again.version).toBe(2);
    const shape = (l: Line) =>
      [l.name, l.title, l.countedMinutes, l.source, l.notRecorded, l.entries].join("|");
    expect((await totals()).lines.map(shape).sort()).toEqual(lockedLines.map(shape).sort());
    const stored = await env.DB.prepare(
      "SELECT count(*) AS n FROM core_pay_leave_line WHERE period_id = ?",
    )
      .bind(again.id)
      .first<{ n: number }>();
    expect(stored?.n).toBe(2);
  });
});
