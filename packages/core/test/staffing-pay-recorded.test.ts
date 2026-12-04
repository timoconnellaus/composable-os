// Stage 58 step 3 (ADR 0852): pay counts approved recorded hours. Acceptance criteria 7 (lines
// locked before migration 1272 read back as before), 8 (a hand-worked fortnight from recorded
// hours; the lock refused while anything waits; every change refused after it, by every statement
// shape; reopened and locked again, the same lines) and 9 (a person's own totals), and the switch
// date's guard.
//
// The fixture is worked out by hand: a fortnight from Monday 13 April 2026 in Sydney (standard time
// throughout, +10:00), paying from recorded hours from Wednesday 15 April. Cleaner Di is paid by the
// hour; her duty kind has 15 set-up and 10 pack-down minutes (205 rostered minutes on a 3-hour
// shift). Hourly Ari's class was marked not worked though an entry against it was approved. Class Bo
// is paid per class: his entries change nothing. Salaried Cy is not counted, and his leave is listed.
// Entries and leave are written as the operations leave them (their own tests are
// staffing-time*.test.ts and staffing-leave.test.ts); every clock is injected.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const ext = extId("strec");
const COACH = `${ext}.coach`;
const KIND = `${ext}.kind`;
const KLASS = `${ext}.klass`;
const DUTY = `${ext}.duty`;
const JOB = `${ext}.job`;
const JOBTYPE = `${ext}.jobtype`;
const ZONE = "Australia/Sydney";

const fixture = manifest(ext, {
  objects: {
    coach: {
      label: "Coach",
      plural: "Coaches",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        user: { type: "user", label: "Staff account" },
      },
      unique: [{ fields: ["user"] }],
    },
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
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        kind: { type: "relation", label: "Kind", to: `${ext}.kind` },
        startsAt: { type: "datetime", label: "Starts at" },
        endsAt: { type: "datetime", label: "Ends at" },
        coach: { type: "relation", label: "Coach", to: `${ext}.coach` },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "scheduled", label: "Scheduled" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [{ from: "scheduled", to: "cancelled", by: ["staff"] }],
      },
      staffed: {
        who: { field: "coach", account: "user" },
        starts: "startsAt",
        ends: "endsAt",
        kind: "kind",
        live: ["scheduled"],
        payBefore: { field: "kind.before" },
        payAfter: { field: "kind.after" },
      },
      indexes: [["startsAt"]],
    },
    duty: {
      label: "Duty shift",
      plural: "Duty shifts",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        kind: { type: "relation", label: "Duty", to: `${ext}.kind` },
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
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [{ from: "scheduled", to: "cancelled", by: ["staff"] }],
      },
      staffed: {
        who: { field: "staff" },
        starts: "startsAt",
        ends: "endsAt",
        kind: "kind",
        live: ["scheduled"],
        payBefore: { field: "kind.before" },
        payAfter: { field: "kind.after" },
      },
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
          options: [
            { value: "scheduled", label: "Scheduled" },
            { value: "done", label: "Done" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [{ from: "scheduled", to: "done", by: ["staff"] }],
      },
      workedOn: { live: ["scheduled"], title: "name", kind: "jobType", readers: `${ext}:jobs` },
    },
  },
} as never);

/** The installed manifest's parts the host reads: who rosters and pays, and the pay settings. */
const installed = {
  label: "Recorded pay test",
  grantable: [`${ext}:manage`, `${ext}:pay`],
  restricted: [`${ext}:manage`, `${ext}:pay`],
  settings: {
    payPeriod: { type: "select", label: "Pay period", default: "fortnightly" },
    payPeriodStart: { type: "text", label: "Starts" },
    payPeriodDay: { type: "number", label: "Day", default: 1 },
    recordedFrom: { type: "text", label: "Pay counts recorded hours from" },
  },
  staffing: {
    rosters: `${ext}:manage`,
    pays: `${ext}:pay`,
    settings: {
      payPeriod: "payPeriod",
      payPeriodStart: "payPeriodStart",
      payPeriodDay: "payPeriodDay",
      recordedFrom: "recordedFrom",
    },
  },
};

const BEFORE = "2026-03-01T00:00:00.000Z";
const AFTER = "2026-05-01T00:00:00.000Z";
const START = "2026-04-13";
const SWITCH = "2026-04-15";
const STAFFING = [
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
const profile: Record<string, string> = {};
const shifts: Record<string, string> = {};
let job: string;

const as = (user: ActingUser, now = AFTER) => context(user, { clock: () => new Date(now) });
const tool = (user: ActingUser, now = AFTER, personApproves = false) =>
  context(extUser, {
    actor: "extension",
    clock: () => new Date(now),
    extension: {
      id: ext,
      permissions: { operations: STAFFING, objects: {} } as never,
      tool: {
        name: "pay",
        humanOnly: !personApproves,
        ...(personApproves ? { personApproves: true } : {}),
        permission: `${ext}:pay`,
        calledBy: { account: user.id, actor: "human" },
      },
    },
  });
const pay = <T = Record<string, unknown>>(name: string, input: unknown, user = admin) =>
  invokeByName(name, input, tool(user)) as Promise<T>;
async function refusal(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeTruthy();
  return error as { code: string; message: string; details?: Record<string, unknown> };
}

/** A Sydney wall-clock time (standard time, +10:00, all fortnight) as unix seconds and ISO. */
const at = (local: string) => Math.floor(Date.parse(`${local}:00+10:00`) / 1000);
const iso = (local: string) => new Date(at(local) * 1000).toISOString();

async function create(object: string, values: Record<string, unknown>) {
  return (
    (await invokeByName("record.create", { object, values }, as(admin, BEFORE))) as { id: string }
  ).id;
}

type EntryOptions = {
  state?: "approved" | "waiting" | "rejected" | "open";
  breakMinutes?: number;
  against?: { object: string; id: string } | null;
  approvedBy?: string | null;
  recorded?: [string, string];
};
let entryCount = 0;
/** A time entry as the operations leave it (local dates of its start, in Sydney). */
async function entry(account: string, from: string, to: string | null, o: EntryOptions = {}) {
  entryCount += 1;
  const id = `tme_rec${entryCount}`;
  const state = o.state ?? "approved";
  await env.DB.prepare(
    `INSERT INTO core_time_entry (id, account_id, starts, ends, break_minutes, zone, local_date,
      against_object, against_record, how, state, recorded_starts, recorded_ends, approved_by,
      approved_at, made_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'entered', ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      account,
      at(from),
      to === null ? null : at(to),
      o.breakMinutes ?? 0,
      ZONE,
      from.slice(0, 10),
      o.against?.object ?? null,
      o.against?.id ?? null,
      state,
      o.recorded ? at(o.recorded[0]) : null,
      o.recorded ? at(o.recorded[1]) : null,
      state === "approved" ? (o.approvedBy ?? admin.id) : null,
      state === "approved" ? BEFORE : null,
      account,
      BEFORE,
      BEFORE,
    )
    .run();
  return id;
}

let requestCount = 0;
/** A leave request, its days, and (approved) the ledger's entry, as leave's approval writes them. */
async function leave(
  account: string,
  type: string,
  days: [string, number][],
  state: "approved" | "requested" = "approved",
) {
  requestCount += 1;
  const id = `lvr_rec${requestCount}`;
  const first = days[0]?.[0] as string;
  const last = days.at(-1)?.[0] as string;
  await env.DB.prepare(
    `INSERT INTO core_leave_request (id, account_id, type_id, start_date, end_date, zone, starts_at,
      ends_at, state, asked_by, asked_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?)`,
  )
    .bind(
      id,
      account,
      type,
      first,
      last,
      ZONE,
      iso(`${first}T00:00`),
      new Date((at(`${last}T00:00`) + 86_400) * 1000).toISOString(),
      account,
      BEFORE,
      BEFORE,
    )
    .run();
  for (const [date, amount] of days) {
    await env.DB.prepare(
      "INSERT INTO core_leave_day (request_id, date, asked, approved) VALUES (?, ?, ?, ?)",
    )
      .bind(id, date, amount, state === "approved" ? amount : null)
      .run();
  }
  if (state === "approved") {
    await env.DB.prepare(
      "INSERT INTO core_leave_balance_entry (id, account_id, type_id, amount, why, request_id, made_by, made_at) VALUES (?, ?, ?, ?, 'approved', ?, ?, ?)",
    )
      .bind(`lvb_${id}`, account, type, -days.reduce((s, [, a]) => s + a, 0), id, admin.id, BEFORE)
      .run();
    await env.DB.prepare(
      "UPDATE core_leave_request SET state = 'approved', decided_by = ?, decided_at = ? WHERE id = ?",
    )
      .bind(admin.id, BEFORE, id)
      .run();
  }
  return id;
}

async function leaveType(id: string, name: string, unit: "hours" | "days", paid: boolean) {
  await env.DB.prepare(
    `INSERT INTO core_leave_type (id, name, unit, keeps_balance, below_zero, paid, active, position,
      created_by, created_at, updated_by, updated_at)
     VALUES (?, ?, ?, 1, 'warn', ?, 1, 0, ?, ?, ?, ?)`,
  )
    .bind(id, name, unit, paid ? 1 : 0, admin.id, BEFORE, admin.id, BEFORE)
    .run();
}

const setSettings = (values: Record<string, unknown>) =>
  env.DB.prepare(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT (extension_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
  )
    .bind(ext, JSON.stringify(values), new Date().toISOString(), admin.id)
    .run();

beforeAll(async () => {
  admin = await createUser("admin");
  await env.DB.prepare("UPDATE core_user SET name = 'Owner Oz' WHERE id = ?").bind(admin.id).run();
  admin = { ...admin, name: "Owner Oz" };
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
  // Until the switch is set the period counts the roster (set in the first test).
  await setSettings({ payPeriodStart: START });

  for (const name of ["Hourly Ari", "Class Bo", "Salaried Cy", "Cleaner Di"]) {
    const user = await createUser("member");
    await env.DB.prepare("UPDATE core_user SET name = ? WHERE id = ?").bind(name, user.id).run();
    const key = name.split(" ")[1] as string;
    people[key] = { ...user, name };
    if (key !== "Di") profile[key] = await create(COACH, { name, user: user.id });
  }
  const strength = await create(KIND, { name: "Strength", before: 10, after: 5 });
  const yoga = await create(KIND, { name: "Yoga" });
  const cleaning = await create(KIND, { name: "Cleaning", before: 15, after: 10 });
  const renovation = await create(JOBTYPE, { name: "Renovation" });
  job = await create(JOB, { name: "Smith kitchen", jobType: renovation });

  const basis = (key: string, b: string) =>
    invokeByName(
      "staffing.payBasis",
      { account: people[key]?.id, basis: b, from: "2026-01-01" },
      tool(admin, BEFORE),
    );
  await basis("Ari", "by_time");
  await basis("Bo", "by_class");
  await basis("Cy", "not_counted");
  await basis("Di", "by_time");

  const duty = async (key: string, date: string) => {
    shifts[key] = await create(DUTY, {
      name: `Clean ${key}`,
      kind: cleaning,
      staff: people.Di?.id,
      startsAt: iso(`${date}T18:00`),
      endsAt: iso(`${date}T21:00`),
    });
  };
  await duty("D0", "2026-04-14"); // before the switch: the roster, whatever was recorded
  await duty("D1", "2026-04-15"); // matched: approved by the host
  await duty("D2", "2026-04-16"); // 20 minutes late, approved as is
  await duty("D3", "2026-04-17"); // approved changed, with a break
  await duty("D4", "2026-04-20"); // nothing recorded
  await duty("D5", "2026-04-21"); // its entry rejected
  shifts.K1 = await create(KLASS, {
    name: "K1",
    kind: strength,
    coach: profile.Ari,
    startsAt: iso("2026-04-16T06:00"),
    endsAt: iso("2026-04-16T07:00"),
  });
  shifts.K2 = await create(KLASS, {
    name: "K2",
    kind: yoga,
    coach: profile.Bo,
    startsAt: iso("2026-04-16T09:00"),
    endsAt: iso("2026-04-16T10:00"),
  });
  await invokeByName(
    "staffing.markNotWorked",
    { object: KLASS, id: shifts.K1, reason: "Nobody came" },
    tool(admin, "2026-04-17T00:00:00.000Z", true),
  );

  const di = people.Di?.id as string;
  const duties = (key: string) => ({ object: DUTY, id: shifts[key] as string });
  await entry(di, "2026-04-14T18:00", "2026-04-14T21:30", { against: duties("D0") });
  await entry(di, "2026-04-15T18:00", "2026-04-15T21:00", {
    against: duties("D1"),
    approvedBy: "host",
  });
  await entry(di, "2026-04-16T18:20", "2026-04-16T21:00", { against: duties("D2") });
  await entry(di, "2026-04-17T18:00", "2026-04-17T21:30", {
    against: duties("D3"),
    breakMinutes: 15,
    recorded: ["2026-04-17T17:30", "2026-04-17T21:40"],
  });
  await entry(di, "2026-04-21T18:00", "2026-04-21T21:00", {
    against: duties("D5"),
    state: "rejected",
  });
  await entry(di, "2026-04-22T09:00", "2026-04-22T12:00", {
    against: { object: JOB, id: job },
    breakMinutes: 30,
  });
  await entry(di, "2026-04-23T09:00", "2026-04-23T10:00");
  await entry(people.Ari?.id as string, "2026-04-16T06:00", "2026-04-16T07:00", {
    against: { object: KLASS, id: shifts.K1 as string },
  });
  await entry(people.Bo?.id as string, "2026-04-16T08:50", "2026-04-16T10:10", {
    against: { object: KLASS, id: shifts.K2 as string },
  });
  await entry(people.Bo?.id as string, "2026-04-22T13:00", "2026-04-22T15:00", {
    against: { object: JOB, id: job },
  });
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
  source: "roster" | "entry";
  rosteredMinutes: number;
  recordedMinutes: number;
  breakMinutes: number;
  entries: number;
  notRecorded: boolean;
  approvedBy: string | null;
  forReview: boolean;
};
type Totals = {
  period: { locked: boolean; preview: boolean; version: { version: number } | null };
  totals: { name: string; basis: string; kindName: string; shifts: number; minutes: number }[];
  lines: Line[];
  leave: {
    name: string;
    localDate: string;
    type: string;
    paid: boolean;
    unit: string;
    amount: number;
    approvedBy: string | null;
  }[];
  waiting: { entries: { name: string; count: number }[]; leave: number } | null;
  minutes: number;
};
const totals = () => pay<Totals>("staffing.payPeriod.totals", { start: START });
/** The figures that matter, by title. */
const brief = (l: Line) => ({
  name: l.name,
  title: l.title,
  kindName: l.kindName,
  source: l.source,
  countedMinutes: l.countedMinutes,
  beforeMinutes: l.beforeMinutes,
  afterMinutes: l.afterMinutes,
  rosteredMinutes: l.rosteredMinutes,
  recordedMinutes: l.recordedMinutes,
  breakMinutes: l.breakMinutes,
  entries: l.entries,
  notRecorded: l.notRecorded,
  forReview: l.forReview,
});

/** The fortnight worked out by hand, line by line (the lines' order: name, then start). */
const EXPECTED = [
  // Class Bo, by class: his entries against K2 and the job change nothing.
  {
    name: "Class Bo",
    title: "K2",
    kindName: "Yoga",
    source: "roster",
    countedMinutes: 60,
    beforeMinutes: 0,
    afterMinutes: 0,
    rosteredMinutes: 60,
    recordedMinutes: 0,
    breakMinutes: 0,
    entries: 0,
    notRecorded: false,
    forReview: false,
  },
  // D0, before the switch: 180 + 15 + 10 from the roster; its entry (210 minutes) not read.
  {
    name: "Cleaner Di",
    title: "Clean D0",
    kindName: "Cleaning",
    source: "roster",
    countedMinutes: 205,
    beforeMinutes: 15,
    afterMinutes: 10,
    rosteredMinutes: 205,
    recordedMinutes: 0,
    breakMinutes: 0,
    entries: 0,
    notRecorded: false,
    forReview: false,
  },
  // D1 matched: 180 recorded, no set-up or pack-down added.
  {
    name: "Cleaner Di",
    title: "Clean D1",
    kindName: "Cleaning",
    source: "entry",
    countedMinutes: 180,
    beforeMinutes: 0,
    afterMinutes: 0,
    rosteredMinutes: 205,
    recordedMinutes: 180,
    breakMinutes: 0,
    entries: 1,
    notRecorded: false,
    forReview: false,
  },
  // D2 late: 18:20 to 21:00.
  {
    name: "Cleaner Di",
    title: "Clean D2",
    kindName: "Cleaning",
    source: "entry",
    countedMinutes: 160,
    beforeMinutes: 0,
    afterMinutes: 0,
    rosteredMinutes: 205,
    recordedMinutes: 160,
    breakMinutes: 0,
    entries: 1,
    notRecorded: false,
    forReview: false,
  },
  // D3 approved changed to 18:00 to 21:30 (210), less a 15-minute break.
  {
    name: "Cleaner Di",
    title: "Clean D3",
    kindName: "Cleaning",
    source: "entry",
    countedMinutes: 195,
    beforeMinutes: 0,
    afterMinutes: 0,
    rosteredMinutes: 205,
    recordedMinutes: 210,
    breakMinutes: 15,
    entries: 1,
    notRecorded: false,
    forReview: false,
  },
  // D4 not recorded: counted as rostered, with its set-up and pack-down, and flagged.
  {
    name: "Cleaner Di",
    title: "Clean D4",
    kindName: "Cleaning",
    source: "roster",
    countedMinutes: 205,
    beforeMinutes: 15,
    afterMinutes: 10,
    rosteredMinutes: 205,
    recordedMinutes: 0,
    breakMinutes: 0,
    entries: 0,
    notRecorded: true,
    forReview: true,
  },
  // D5: its only entry rejected, so not recorded either.
  {
    name: "Cleaner Di",
    title: "Clean D5",
    kindName: "Cleaning",
    source: "roster",
    countedMinutes: 205,
    beforeMinutes: 15,
    afterMinutes: 10,
    rosteredMinutes: 205,
    recordedMinutes: 0,
    breakMinutes: 0,
    entries: 0,
    notRecorded: true,
    forReview: true,
  },
  // The job, no shift: 180 less a 30-minute break, its kind the job's type.
  {
    name: "Cleaner Di",
    title: "Smith kitchen",
    kindName: "Renovation",
    source: "entry",
    countedMinutes: 150,
    beforeMinutes: 0,
    afterMinutes: 0,
    rosteredMinutes: 0,
    recordedMinutes: 180,
    breakMinutes: 30,
    entries: 1,
    notRecorded: false,
    forReview: false,
  },
  // Other work: 60.
  {
    name: "Cleaner Di",
    title: "Other work",
    kindName: "Other work",
    source: "entry",
    countedMinutes: 60,
    beforeMinutes: 0,
    afterMinutes: 0,
    rosteredMinutes: 0,
    recordedMinutes: 60,
    breakMinutes: 0,
    entries: 1,
    notRecorded: false,
    forReview: false,
  },
  // Ari's K1, marked not worked: nothing counted though an entry was approved, for review.
  {
    name: "Hourly Ari",
    title: "K1",
    kindName: "Strength",
    source: "roster",
    countedMinutes: 0,
    beforeMinutes: 10,
    afterMinutes: 5,
    rosteredMinutes: 75,
    recordedMinutes: 60,
    breakMinutes: 0,
    entries: 1,
    notRecorded: false,
    forReview: true,
  },
];

describe("pay from recorded hours (criterion 8)", () => {
  it("counts the roster until the switch date is set", async () => {
    const out = await totals();
    expect(out.lines.every((l) => l.source === "roster" && !l.notRecorded)).toBe(true);
    expect(out.lines.find((l) => l.title === "Clean D3")).toMatchObject({ countedMinutes: 205 });
    // No entry line, no leave: nothing changed.
    expect(out.lines.map((l) => l.title)).not.toContain("Other work");
    expect(out.leave).toEqual([]);
    await setSettings({ payPeriodStart: START, recordedFrom: SWITCH });
  });

  it("matches the fortnight worked out by hand", async () => {
    const out = await totals();
    expect(out.period).toMatchObject({ locked: false, preview: true });
    expect(out.lines.map(brief)).toEqual(EXPECTED);
    const di = out.lines.filter((l) => l.name === "Cleaner Di");
    expect(di.find((l) => l.title === "Clean D1")?.approvedBy).toBe("Matched the roster");
    expect(di.find((l) => l.title === "Clean D2")?.approvedBy).toBe("Owner Oz");
    expect(di.find((l) => l.title === "Other work")).toMatchObject({ object: "core_time_entry" });
    expect(di.find((l) => l.title === "Smith kitchen")).toMatchObject({ object: JOB, id: job });
    // The totals: per person, basis and kind; an entry with no shift is one shift.
    const of = (name: string, kindName: string) =>
      out.totals.find((t) => t.name === name && t.kindName === kindName);
    expect(of("Cleaner Di", "Cleaning")).toMatchObject({ shifts: 6, minutes: 1150 });
    expect(of("Cleaner Di", "Renovation")).toMatchObject({ shifts: 1, minutes: 150 });
    expect(of("Cleaner Di", "Other work")).toMatchObject({ shifts: 1, minutes: 60 });
    expect(of("Class Bo", "Yoga")).toMatchObject({ basis: "by_class", shifts: 1, minutes: 60 });
    expect(of("Hourly Ari", "Strength")).toMatchObject({ shifts: 0, minutes: 0 });
    expect(out.minutes).toBe(1150 + 150 + 60 + 60);
    expect(out.waiting).toEqual({ entries: [], leave: 0 });
  });

  it("lists every approved leave day, of anyone, outside the totals", async () => {
    await leaveType("lvt_annual", "Annual leave", "hours", true);
    await leaveType("lvt_personal", "Personal leave", "days", false);
    await leave(people.Di?.id as string, "lvt_annual", [["2026-04-24", 456]]);
    await leave(people.Cy?.id as string, "lvt_personal", [
      ["2026-04-23", 100],
      ["2026-04-24", 50],
    ]);
    // A day outside the period is not listed.
    await leave(people.Cy?.id as string, "lvt_personal", [["2026-04-28", 100]]);
    const out = await totals();
    expect(
      out.leave.map(({ name, localDate, type, paid, unit, amount, approvedBy }) => ({
        name,
        localDate,
        type,
        paid,
        unit,
        amount,
        approvedBy,
      })),
    ).toEqual([
      {
        name: "Cleaner Di",
        localDate: "2026-04-24",
        type: "Annual leave",
        paid: true,
        unit: "hours",
        amount: 456,
        approvedBy: "Owner Oz",
      },
      {
        name: "Salaried Cy",
        localDate: "2026-04-23",
        type: "Personal leave",
        paid: false,
        unit: "days",
        amount: 100,
        approvedBy: "Owner Oz",
      },
      {
        name: "Salaried Cy",
        localDate: "2026-04-24",
        type: "Personal leave",
        paid: false,
        unit: "days",
        amount: 50,
        approvedBy: "Owner Oz",
      },
    ]);
    expect(out.minutes).toBe(1150 + 150 + 60 + 60);
  });
});

describe("a person's own totals (criterion 9)", () => {
  it("equal the pay holder's lines for them, with no approver's name, and their own leave", async () => {
    const di = people.Di as ActingUser;
    const own = (await invokeByName("staffing.myPay", { start: START }, tool(di))) as {
      lines: (Record<string, unknown> & { title: string })[];
      leave: Record<string, unknown>[];
      minutes: number;
    };
    const holder = (await totals()).lines.filter((l) => l.account === di.id);
    expect(own.lines.map((l) => l.title)).toEqual(holder.map((l) => l.title));
    for (const [i, l] of own.lines.entries()) {
      const h = holder[i] as Line;
      expect(l).toMatchObject({
        countedMinutes: h.countedMinutes,
        source: h.source,
        rosteredMinutes: h.rosteredMinutes,
        recordedMinutes: h.recordedMinutes,
        breakMinutes: h.breakMinutes,
        notRecorded: h.notRecorded,
      });
      expect(l).not.toHaveProperty("approvedBy");
    }
    expect(own.minutes).toBe(1150 + 150 + 60);
    expect(own.leave).toEqual([
      { localDate: "2026-04-24", type: "Annual leave", paid: true, unit: "hours", amount: 456 },
    ]);
    expect(JSON.stringify(own)).not.toContain("Owner Oz");
    expect(JSON.stringify(own)).not.toContain("Salaried Cy");
  });
});

describe("the lock (criterion 8)", () => {
  it("is refused while an entry or a leave request in the period waits", async () => {
    const di = people.Di?.id as string;
    const waitingId = await entry(di, "2026-04-25T09:00", "2026-04-25T10:00", { state: "waiting" });
    const e = await refusal(pay("staffing.payPeriod.lock", { start: START }));
    expect(e.details).toMatchObject({ rule: "time_waiting", count: 1 });
    expect(e.message).toContain("Cleaner Di (1)");
    expect((await totals()).waiting?.entries).toEqual([
      expect.objectContaining({ name: "Cleaner Di", count: 1 }),
    ]);
    await env.DB.prepare("DELETE FROM core_time_entry WHERE id = ?").bind(waitingId).run();

    const asked = await leave(di, "lvt_annual", [["2026-04-26", 120]], "requested");
    expect((await refusal(pay("staffing.payPeriod.lock", { start: START }))).details).toMatchObject(
      { rule: "leave_waiting", count: 1 },
    );
    await env.DB.prepare(
      "UPDATE core_leave_request SET state = 'declined', decided_by = ?, decided_at = ? WHERE id = ?",
    )
      .bind(admin.id, BEFORE, asked)
      .run();
  });

  // Another writer commits right after the lock has read what still waits (its leave count), before
  // its batch: the lock is refused whole, and what was written stays as written.
  function racing(write: () => Promise<unknown>) {
    const fire = { done: false };
    const db = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === "prepare") {
          return (query: string) => {
            if (
              !fire.done &&
              query.includes('from "core_leave_request"') &&
              query.includes('"state" = ?')
            ) {
              fire.done = true;
              return {
                bind: (...args: unknown[]) => ({
                  all: async () => {
                    const result = await target
                      .prepare(query)
                      .bind(...args)
                      .all();
                    await write();
                    return result;
                  },
                }),
              };
            }
            return target.prepare(query);
          };
        }
        const value = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    return { fire, ctx: { ...tool(admin), db: createCrmDb(db as D1Database) } };
  }
  const periods = async () =>
    (
      await env.DB.prepare("SELECT count(*) AS n FROM core_pay_period WHERE start_date = ?")
        .bind(START)
        .first<{ n: number }>()
    )?.n;

  it("is refused when an entry is opened after it read what waits", async () => {
    const di = people.Di?.id as string;
    let opened = "";
    const { fire, ctx } = racing(async () => {
      opened = await entry(di, "2026-04-25T09:00", null, { state: "open" });
    });
    const e = await refusal(invokeByName("staffing.payPeriod.lock", { start: START }, ctx));
    expect(fire.done).toBe(true);
    expect(e.details?.rule).toBe("roster_changed");
    expect(await periods()).toBe(0);
    expect(
      await env.DB.prepare("SELECT state FROM core_time_entry WHERE id = ?").bind(opened).first(),
    ).toEqual({ state: "open" });
    await env.DB.prepare("DELETE FROM core_time_entry WHERE id = ?").bind(opened).run();
  });

  it("is refused when an approved entry is reopened after it read what waits, in the same millisecond", async () => {
    // Its latest change is left as it was, so only the guard that nothing waits can see it.
    const approved = await env.DB.prepare(
      "SELECT id FROM core_time_entry WHERE state = 'approved' AND local_date >= ? AND local_date <= '2026-04-26' ORDER BY id LIMIT 1",
    )
      .bind(START)
      .first<{ id: string }>();
    const id = approved?.id as string;
    const { fire, ctx } = racing(() =>
      env.DB.prepare("UPDATE core_time_entry SET state = 'waiting' WHERE id = ?").bind(id).run(),
    );
    const e = await refusal(invokeByName("staffing.payPeriod.lock", { start: START }, ctx));
    expect(fire.done).toBe(true);
    expect(e.details?.rule).toBe("roster_changed");
    expect(await periods()).toBe(0);
    await env.DB.prepare("UPDATE core_time_entry SET state = 'approved' WHERE id = ?")
      .bind(id)
      .run();
  });

  it("is refused when leave is requested after it read what waits", async () => {
    const di = people.Di?.id as string;
    let asked = "";
    const { fire, ctx } = racing(async () => {
      asked = await leave(di, "lvt_annual", [["2026-04-26", 120]], "requested");
    });
    const e = await refusal(invokeByName("staffing.payPeriod.lock", { start: START }, ctx));
    expect(fire.done).toBe(true);
    expect(e.details?.rule).toBe("roster_changed");
    expect(await periods()).toBe(0);
    await env.DB.prepare(
      "UPDATE core_leave_request SET state = 'declined', decided_by = ?, decided_at = ? WHERE id = ?",
    )
      .bind(admin.id, BEFORE, asked)
      .run();
  });

  it("writes the lines and the leave as the preview had them", async () => {
    const preview = await totals();
    const lock = await pay<{ version: number }>("staffing.payPeriod.lock", { start: START });
    expect(lock.version).toBe(1);
    const locked = await totals();
    expect(locked.period).toMatchObject({ locked: true, preview: false });
    expect(locked.waiting).toBeNull();
    expect(locked.lines).toEqual(preview.lines);
    expect(locked.leave).toEqual(preview.leave);
    expect(locked.totals).toEqual(preview.totals);
  });

  it("refuses every change to an entry, a leave request or day and a balance entry in it", async () => {
    const di = people.Di?.id as string;
    const locked = /core_pay_period_locked/;
    const run = (q: string, ...binds: unknown[]) =>
      env.DB.prepare(q)
        .bind(...binds)
        .run();
    // Entries: a new one, and every statement shape on one already there.
    await expect(entry(di, "2026-04-25T09:00", "2026-04-25T10:00")).rejects.toThrow(locked);
    const old = "tme_rec4";
    await expect(
      run("UPDATE core_time_entry SET break_minutes = 0 WHERE id = ?", old),
    ).rejects.toThrow(locked);
    await expect(
      run("UPDATE OR REPLACE core_time_entry SET note = 'x' WHERE id = ?", old),
    ).rejects.toThrow(locked);
    await expect(run("DELETE FROM core_time_entry WHERE id = ?", old)).rejects.toThrow(locked);
    await expect(
      run(
        `INSERT OR REPLACE INTO core_time_entry (id, account_id, starts, ends, zone, local_date, how,
          state, made_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'UTC', '2026-05-30', 'entered', 'waiting', ?, ?, ?)`,
        old,
        di,
        at("2026-05-30T09:00"),
        at("2026-05-30T10:00"),
        di,
        BEFORE,
        BEFORE,
      ),
    ).rejects.toThrow(locked);
    // Moving one from outside into the period.
    const later = await entry(di, "2026-05-04T09:00", "2026-05-04T10:00", { state: "waiting" });
    await expect(
      run(
        "UPDATE core_time_entry SET starts = ?, ends = ? WHERE id = ?",
        at("2026-04-25T09:00"),
        at("2026-04-25T10:00"),
        later,
      ),
    ).rejects.toThrow(locked);
    // Leave: a request, its days and the ledger's entries for it.
    await expect(leave(di, "lvt_annual", [["2026-04-25", 60]], "requested")).rejects.toThrow(
      locked,
    );
    await expect(
      run("UPDATE core_leave_request SET note = NULL WHERE id = 'lvr_rec1'"),
    ).rejects.toThrow(locked);
    await expect(
      run("UPDATE core_leave_request SET state = 'cancelled' WHERE id = 'lvr_rec1'"),
    ).rejects.toThrow(locked);
    await expect(run("DELETE FROM core_leave_request WHERE id = 'lvr_rec4'")).rejects.toThrow(
      locked,
    );
    await expect(
      run("UPDATE core_leave_day SET approved = 0 WHERE request_id = 'lvr_rec1'"),
    ).rejects.toThrow(locked);
    await expect(run("DELETE FROM core_leave_day WHERE request_id = 'lvr_rec1'")).rejects.toThrow(
      locked,
    );
    await expect(
      run(
        "INSERT OR REPLACE INTO core_leave_day (request_id, date, asked, approved) VALUES ('lvr_rec1', '2026-04-24', 1, 1)",
      ),
    ).rejects.toThrow(locked);
    await expect(
      run(
        "INSERT INTO core_leave_balance_entry (id, account_id, type_id, amount, why, request_id, made_by, made_at) VALUES ('lvb_back', ?, 'lvt_annual', 456, 'cancelled', 'lvr_rec1', ?, ?)",
        di,
        admin.id,
        BEFORE,
      ),
    ).rejects.toThrow(locked);
    await expect(
      run("UPDATE core_leave_balance_entry SET amount = 0 WHERE id = 'lvb_lvr_rec1'"),
    ).rejects.toThrow(locked);
    await expect(
      run("DELETE FROM core_leave_balance_entry WHERE id = 'lvb_lvr_rec1'"),
    ).rejects.toThrow(locked);
    // Outside the period nothing is held.
    await run("UPDATE core_time_entry SET break_minutes = 5 WHERE id = ?", later);
  });

  it("gives the same lines when reopened and locked again, unless something changed", async () => {
    const v1 = await totals();
    await pay("staffing.payPeriod.reopen", { start: START, reason: "Checking Di's hours" });
    await pay("staffing.payPeriod.lock", { start: START });
    const v2 = await totals();
    expect(v2.period.version).toMatchObject({ version: 2 });
    expect(v2.lines).toEqual(v1.lines);
    expect(v2.leave).toEqual(v1.leave);
    // Reopened, a correction counts on the next lock.
    await pay("staffing.payPeriod.reopen", { start: START, reason: "Di's break was 30" });
    await env.DB.prepare(
      "UPDATE core_time_entry SET break_minutes = 30 WHERE id = 'tme_rec4'",
    ).run();
    await pay("staffing.payPeriod.lock", { start: START });
    const v3 = await totals();
    expect(v3.lines.find((l) => l.title === "Clean D3")).toMatchObject({
      countedMinutes: 180,
      breakMinutes: 30,
    });
    // Each version keeps its own lines.
    const first = await pay<Totals>("staffing.payPeriod.totals", { start: START, version: 1 });
    expect(first.lines.find((l) => l.title === "Clean D3")).toMatchObject({ countedMinutes: 195 });
  });
});

describe("the export (criterion 8)", () => {
  it("appends the recorded columns to each line and lists the leave", async () => {
    const out = await pay<{ csv: string }>("staffing.payPeriod.export", { start: START });
    const rows = out.csv.split("\r\n");
    const header = rows.find((r) => r.startsWith('"name","staff email","date","start"'));
    expect(header).toBe(
      [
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
      ]
        .map((c) => `"${c}"`)
        .join(","),
    );
    const di = people.Di?.email as string;
    const line = (title: string) => rows.find((r) => r.includes(`"${title}"`)) as string;
    expect(line("Clean D4")).toBe(
      `"Cleaner Di","${di}","2026-04-20","2026-04-20 18:00","2026-04-20 21:00","Cleaning","Clean D4","",205,"","","","yes","","roster",205,0,0,"yes",""`,
    );
    expect(line("Clean D1")).toBe(
      `"Cleaner Di","${di}","2026-04-15","2026-04-15 18:00","2026-04-15 21:00","Cleaning","Clean D1","",180,"","","","","","entry",205,180,0,"","Matched the roster"`,
    );
    const leaveAt = rows.indexOf('"name","staff email","date","type","paid","unit","amount"');
    expect(leaveAt).toBeGreaterThan(0);
    expect(rows[leaveAt - 1]).toBe("");
    const cy = people.Cy?.email as string;
    expect(rows.slice(leaveAt + 1, -1)).toEqual([
      `"Cleaner Di","${di}","2026-04-24","Annual leave","yes","hours",7.60`,
      `"Salaried Cy","${cy}","2026-04-23","Personal leave","no","days",1.00`,
      `"Salaried Cy","${cy}","2026-04-24","Personal leave","no","days",0.50`,
    ]);
    expect(rows.at(-1)).toBe("");
  });
});

describe("the switch date", () => {
  const update = (value: unknown) =>
    invokeByName(
      "extensionSettings.update",
      { extension: ext, values: { recordedFrom: value } },
      as(admin),
    );

  it("is set only after the last locked period ends", async () => {
    const e = await refusal(update("2026-04-20"));
    expect(e.details).toMatchObject({ rule: "pay_period_held" });
    expect((await refusal(update("26 April"))).code).toBe("invalid_input");
    await update("2026-04-27");
    await update(null);
  });

  it("reads lines locked before migration 1272 as roster lines", async () => {
    await env.DB.prepare(
      "INSERT INTO core_pay_period (id, start_date, end_date, zone, starts, ends, version, state, locked_by, locked_at) VALUES ('ppe_old', '2026-03-30', '2026-04-12', ?, ?, ?, 1, 'locking', ?, ?)",
    )
      .bind(ZONE, at("2026-03-30T00:00") - 3600, at("2026-04-13T00:00"), admin.id, BEFORE)
      .run();
    // Written as the lock wrote it before the migration: none of the new columns.
    await env.DB.prepare(
      `INSERT INTO core_pay_line (period_id, n, account_id, name, email, basis, object_type,
        record_id, kind_name, title, starts, ends, local_date, local_start, local_end,
        shift_minutes, before_minutes, after_minutes, counted_minutes, counted, flagged)
       VALUES ('ppe_old', 1, ?, 'Cleaner Di', 'di@example.com', 'by_time', ?, 'old_shift',
        'Cleaning', 'Clean', 0, 10800, '2026-04-01', '2026-04-01 18:00', '2026-04-01 21:00',
        180, 15, 10, 205, 1, 0)`,
    )
      .bind(people.Di?.id, DUTY)
      .run();
    await env.DB.prepare("UPDATE core_pay_period SET state = 'locked' WHERE id = 'ppe_old'").run();
    const old = await pay<Totals>("staffing.payPeriod.totals", { start: "2026-03-30" });
    expect(old.lines).toEqual([
      expect.objectContaining({
        countedMinutes: 205,
        source: "roster",
        rosteredMinutes: 205,
        recordedMinutes: 0,
        breakMinutes: 0,
        entries: 0,
        notRecorded: false,
        approvedBy: null,
        forReview: false,
      }),
    ]);
    expect(old.leave).toEqual([]);
  });
});
