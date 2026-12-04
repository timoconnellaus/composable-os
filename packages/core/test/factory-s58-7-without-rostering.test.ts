// Factory item s58-7 (stage 58 step 7, the Jobs seam): a test pack shaped like Jobs (stage 39), with
// no Rostering installed. Its job is on stages (`workedOn.live: ["open"]`), a visit names the job,
// and a staffed crew place names the visit (`workedOn.partOf: "visit.job"`). Its own `humanOnly`
// tools call the clocking operations for their caller; holders of the job's `readers` permission
// approve what is recorded against it; `staffing.time.forRecord` totals a job's approved minutes,
// following the path from each crew place when it reads. Every clock is injected; the organisation
// is in UTC.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const NOW = "2026-06-10T10:00:00.000Z";
const BEFORE = "2026-05-01T00:00:00.000Z";
const OPS = [
  "staffing.time.clockIn",
  "staffing.time.clockOut",
  "staffing.time.enter",
  "staffing.time.edit",
  "staffing.time.withdraw",
  "staffing.time.mine",
  "staffing.time.waiting",
  "staffing.time.differences",
  "staffing.time.approve",
  "staffing.time.reject",
  "staffing.time.reopen",
  "staffing.time.enterFor",
  "staffing.time.forRecord",
];

/** A pack shaped like Jobs: steps, a job on stages, and (with `crew`) trades, visits, crew places. */
function packObjects(id: string, crew: boolean, partOf = "visit.job") {
  const objects: Record<string, unknown> = {
    step: {
      label: "Step",
      plural: "Steps",
      titleField: "name",
      navigation: "settings",
      fields: {
        name: { type: "text", label: "Name", required: true },
        type: {
          type: "select",
          label: "Type",
          options: [
            { value: "open", label: "Open" },
            { value: "won", label: "Won" },
            { value: "lost", label: "Lost" },
          ],
        },
        position: { type: "number", label: "Position" },
      },
    },
    job: {
      label: "Job",
      plural: "Jobs",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        step: { type: "relation", label: "Step", to: `${id}.step` },
      },
      stages: { field: "step", stage: { type: "type", order: "position" } },
      workedOn: { live: ["open"], title: "name", readers: `${id}:manage` },
    },
  };
  if (crew) {
    objects.trade = {
      label: "Trade",
      plural: "Trades",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    };
    objects.visit = {
      label: "Visit",
      plural: "Visits",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        job: { type: "relation", label: "Job", to: `${id}.job`, personApproves: true },
      },
    };
    objects.crew = {
      label: "Crew place",
      plural: "Crew places",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        visit: { type: "relation", label: "Visit", to: `${id}.visit`, personApproves: true },
        trade: { type: "relation", label: "Trade", to: `${id}.trade` },
        staff: { type: "user", label: "Staff" },
        startsAt: { type: "datetime", label: "Starts at" },
        endsAt: { type: "datetime", label: "Ends at" },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "booked", label: "Booked" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "booked",
        moves: [{ from: "booked", to: "cancelled", by: ["staff"] }],
      },
      staffed: {
        who: { field: "staff" },
        starts: "startsAt",
        ends: "endsAt",
        kind: "trade",
        live: ["booked"],
      },
      workedOn: { live: ["booked"], title: "name", readers: `${id}:manage`, partOf },
    };
  }
  return objects;
}

function packTools(id: string) {
  const t = (description: string, permission: string, risk: string) => ({
    description,
    risk,
    permission,
    humanOnly: true,
    inputSchema: { type: "object" },
    outputSchema: { type: "object" },
  });
  return {
    clockIn: t("Start your time on a job", `${id}:work`, "write"),
    clockOut: t("Finish your time on a job", `${id}:work`, "write"),
    approveTime: t("Approve time recorded on jobs", `${id}:manage`, "write"),
    jobTime: t("Read the time recorded against a job", `${id}:manage`, "read"),
  };
}

const rawPack = (id: string, crew: boolean, partOf?: string) => ({
  id,
  version: "1.0.0",
  contractVersion: 1,
  objects: packObjects(id, crew, partOf),
  tools: packTools(id),
});

// Pack A: the Jobs-like pack. Pack B: a second pack declaring workedOn (whose `readers` no one but
// the one admin holds). Other: a shipped pack that declares neither workedOn nor the roster's rules.
const A = extId("swja");
const B = extId("swjb");
const OTHER = extId("swjo");
const JOB = `${A}.job`;
const VISIT = `${A}.visit`;
const CREW = `${A}.crew`;
const BJOB = `${B}.job`;

let setupError: unknown;
let admin: ActingUser;
let cat: ActingUser; // holds A's readers permission
let dan: ActingUser; // holds A's readers permission too
let ava: ActingUser; // crew
let ben: ActingUser; // crew
const extAccount: Record<string, ActingUser> = {};
const steps: Record<string, string> = {};
const bSteps: Record<string, string> = {};
let trade: string;

type Flags = { humanOnly?: boolean; actor?: string; now?: string; db?: unknown };
const tool = (pack: string, user: ActingUser, name: string, flags: Flags = {}) =>
  context(extAccount[pack] as ActingUser, {
    actor: "extension",
    clock: () => new Date(flags.now ?? NOW),
    ...(flags.db ? { db: flags.db as never } : {}),
    extension: {
      id: pack,
      permissions: { operations: OPS, objects: {} } as never,
      tool: {
        name,
        humanOnly: flags.humanOnly ?? true,
        permission:
          name === "approveTime" || name === "jobTime" ? `${pack}:manage` : `${pack}:work`,
        calledBy: { account: user.id, actor: flags.actor ?? "human" },
      },
    },
  });

type Entry = {
  id: string;
  state: string;
  minutes: number | null;
  localDate: string;
  against: { object: string; id: string } | null;
};
type Answer = { id: string; entry: Entry };
/** A time operation called from pack A's own clocking tool, for `user`. */
const time = <T = Answer>(op: string, input: unknown, user: ActingUser, flags: Flags = {}) =>
  invokeByName(`staffing.time.${op}`, input, tool(A, user, "clockIn", flags)) as Promise<T>;
/** A time operation called from pack A's approving tool, for `user`. */
const decide = <T = unknown>(op: string, input: unknown, user: ActingUser, pack = A) =>
  invokeByName(`staffing.time.${op}`, input, tool(pack, user, "approveTime")) as Promise<T>;
/** `staffing.time.forRecord` from pack A's job-time tool. */
const forRecord = (object: string, id: string, user: ActingUser, flags: Flags = {}) =>
  invokeByName(
    "staffing.time.forRecord",
    { object, id },
    tool(object.startsWith(`${B}.`) ? B : A, user, "jobTime", flags),
  ) as Promise<unknown>;

async function refused(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error, "the call should be refused").toBeTruthy();
  return error as { code: string; message: string; details?: Record<string, unknown> };
}

async function create(object: string, values: Record<string, unknown>) {
  return (
    (await invokeByName(
      "record.create",
      { object, values },
      context(admin, { clock: () => new Date(BEFORE) }),
    )) as { id: string }
  ).id;
}
async function update(object: string, id: string, values: Record<string, unknown>) {
  await invokeByName(
    "record.update",
    { object, id, values },
    context(admin, { clock: () => new Date(NOW) }),
  );
}
const job = (name: string, step = steps.open) => create(JOB, { name, step });
const visit = (jobId: string, name = "Visit") => create(VISIT, { name, job: jobId });
const crewPlace = (who: ActingUser, visitId: string, startsAt: string, endsAt: string) =>
  create(CREW, { name: "Crew place", visit: visitId, trade, staff: who.id, startsAt, endsAt });
const ref = (object: string, id: string) => ({ object, id });

async function rows(account: string) {
  return (
    await env.DB.prepare("SELECT * FROM core_time_entry WHERE account_id = ? ORDER BY starts")
      .bind(account)
      .all<Record<string, unknown>>()
  ).results;
}
async function row(id: string) {
  return env.DB.prepare("SELECT * FROM core_time_entry WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
}
const named = async (role: "admin" | "member", name: string, grants: string[] = []) => {
  const user = await createUser(role);
  await env.DB.prepare("UPDATE core_user SET name = ?, granted_permissions = ? WHERE id = ?")
    .bind(name, grants.length ? JSON.stringify(grants) : null, user.id)
    .run();
  return user;
};

// --- Reading forRecord's answer, whatever its field names --------------------------------------
// The spec names what forRecord answers (each entry's person, local date, minutes and state; the
// total of approved minutes) but not its keys, so these read it by what it holds.
type Item = Record<string, unknown>;
function itemsOf(out: unknown): Item[] {
  const top = out as Record<string, unknown>;
  const arrays = Object.entries(top).filter(([, v]) => Array.isArray(v)) as [string, unknown[]][];
  expect(arrays.length, "forRecord answers a list of entries").toBeGreaterThan(0);
  const named = arrays.find(([k]) => /entr|item/i.test(k)) ?? arrays[0];
  return (named?.[1] ?? []) as Item[];
}
function totalOf(out: unknown): number {
  const top = out as Record<string, unknown>;
  const key = Object.keys(top).find((k) => /total|approved/i.test(k) && typeof top[k] === "number");
  expect(key, "forRecord answers the total of approved minutes").toBeDefined();
  return top[key as string] as number;
}
function flat(value: unknown, out: unknown[] = []): unknown[] {
  if (value && typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) flat(v, out);
  } else out.push(value);
  return out;
}
function findItem(
  items: Item[],
  want: { name: string; date: string; minutes: number; state: string },
) {
  return items.find((item) => {
    const values = flat(item);
    return (
      values.includes(want.name) &&
      values.some((v) => typeof v === "string" && v.startsWith(want.date)) &&
      values.includes(want.state) &&
      values.includes(want.minutes)
    );
  });
}

beforeAll(async () => {
  try {
    admin = await named("admin", "Admin Ada");
    for (const pack of [A, B, OTHER]) {
      const account = await createUser("member");
      await env.DB.prepare("UPDATE core_user SET kind = 'extension' WHERE id = ?")
        .bind(account.id)
        .run();
      extAccount[pack] = account;
    }
    await env.DB.prepare(
      "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
      .bind(JSON.stringify("UTC"), BEFORE)
      .run();
    const other = {
      id: OTHER,
      version: "1.0.0",
      contractVersion: 1,
      objects: {
        note: {
          label: "Note",
          plural: "Notes",
          titleField: "name",
          fields: { name: { type: "text", label: "Name" } },
        },
      },
      tools: {
        clockIn: {
          description: "Start your time on something",
          risk: "write",
          permission: `${OTHER}:work`,
          humanOnly: true,
          inputSchema: { type: "object" },
          outputSchema: { type: "object" },
        },
      },
    };
    const packs: [string, Record<string, unknown>][] = [
      [A, rawPack(A, true)],
      [B, rawPack(B, false)],
      [OTHER, other],
    ];
    for (const [id, raw] of packs) {
      const { id: _id, ...rest } = raw;
      const m = manifest(id, rest as never);
      await reconcile(m, BEFORE);
      // No pack here declares the roster's rules (`staffing`): Rostering is not installed.
      const installed = { ...m, grantable: [`${id}:manage`, `${id}:work`] };
      await env.DB.prepare(
        "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
      )
        .bind(id, JSON.stringify(installed), admin.id, BEFORE, BEFORE)
        .run();
    }
    for (const [map, pack] of [
      [steps, A],
      [bSteps, B],
    ] as const) {
      map.open = await create(`${pack}.step`, { name: "Booked", type: "open", position: 1 });
      map.won = await create(`${pack}.step`, { name: "Done", type: "won", position: 2 });
      map.lost = await create(`${pack}.step`, { name: "Lost", type: "lost", position: 3 });
    }
    trade = await create(`${A}.trade`, { name: "Carpentry" });
    cat = await named("member", "Cat Holder", [`${A}:manage`]);
    dan = await named("member", "Dan Holder", [`${A}:manage`]);
    ava = await named("member", "Ava Crew");
    ben = await named("member", "Ben Crew");
  } catch (e) {
    setupError = e;
  }
}, 120_000);

const ready = () =>
  expect(setupError, "the test pack installs: workedOn on stages, a path").toBe(undefined);

describe("the contract check", () => {
  it("passes the test pack: workedOn on a stages object with live open, and partOf visit.job", () => {
    expect(validateManifest(rawPack("okseam", true)).issues).toEqual([]);
  });

  it("refuses live other than open on a stages object, and workedOn with neither states nor stages", () => {
    for (const live of [["won"], ["open", "won"], ["scheduled"]]) {
      const m = rawPack("badlive", false) as { objects: Record<string, Record<string, unknown>> };
      (m.objects.job as { workedOn: { live: string[] } }).workedOn.live = live;
      expect(validateManifest(m).issues.map((i) => i.path)).toContain("objects.job.workedOn.live");
    }
    const m = rawPack("plain", false) as { objects: Record<string, Record<string, unknown>> };
    m.objects.note = {
      label: "Note",
      plural: "Notes",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
      workedOn: { live: ["open"], title: "name", readers: "plain:manage" },
    };
    expect(validateManifest(m).issues.map((i) => i.path)).toContain("objects.note.workedOn.live");
  });

  it("refuses a path of four relations, a many relation, another extension's object, a wrong end, and a relation no person approves", () => {
    type Obj = { fields: Record<string, Record<string, unknown>> } & Record<string, unknown>;
    type Raw = { objects: { visit: Obj; crew: Obj } & Record<string, Obj> };
    const crewIssue = (m: Raw) =>
      validateManifest(m)
        .issues.map((i) => i.path)
        .includes("objects.crew.workedOn.partOf");
    const variant = (id: string, partOf: string, change: (m: Raw) => void = () => {}) => {
      const m = rawPack(id, true, partOf) as unknown as Raw;
      change(m);
      return m;
    };
    const relation = (to: string, extra: Record<string, unknown> = {}) => ({
      type: "relation",
      label: "Link",
      to,
      personApproves: true,
      ...extra,
    });
    const bare = (label: string, fields: Record<string, unknown>) => ({
      label,
      plural: `${label}s`,
      titleField: "name",
      fields: { name: { type: "text", label: "Name" }, ...fields },
    });

    // Four relations: crew -> visit -> trip -> leg -> job.
    expect(
      crewIssue(
        variant("four", "visit.trip.leg.job", (m) => {
          m.objects.visit.fields.trip = relation("four.trip");
          m.objects.trip = bare("Trip", { leg: relation("four.leg") }) as never;
          m.objects.leg = bare("Leg", { job: relation("four.job") }) as never;
        }),
      ),
    ).toBe(true);
    // Three relations is the most: crew -> visit -> leg -> job passes.
    expect(
      validateManifest(
        variant("three", "visit.leg.job", (m) => {
          m.objects.visit.fields.leg = relation("three.leg");
          m.objects.leg = bare("Leg", { job: relation("three.job") }) as never;
        }),
      ).issues,
    ).toEqual([]);
    // A many relation on the path.
    expect(
      crewIssue(
        variant("many", "visit.job", (m) => {
          m.objects.visit.fields.job = relation("many.job", { many: true });
        }),
      ),
    ).toBe(true);
    // Another extension's object on the path.
    expect(
      crewIssue(
        variant("foreign", "visit.job", (m) => {
          m.objects.crew.fields.visit = relation("elsewhere.visit");
        }),
      ),
    ).toBe(true);
    // The path ends at an object that does not declare workedOn.
    expect(
      crewIssue(
        variant("noend", "visit.site", (m) => {
          m.objects.visit.fields.site = relation("noend.site");
          m.objects.site = bare("Site", {}) as never;
        }),
      ),
    ).toBe(true);
    // The path ends at an object with a partOf of its own.
    expect(
      crewIssue(
        variant("chain", "visit.helper", (m) => {
          m.objects.visit.fields.helper = relation("chain.helper");
          const helper = JSON.parse(JSON.stringify(m.objects.crew)) as Raw["objects"][string];
          helper.label = "Helper";
          helper.plural = "Helpers";
          helper.fields.job = relation("chain.job");
          (helper.workedOn as { partOf: string }).partOf = "job";
          m.objects.helper = helper;
        }),
      ),
    ).toBe(true);
    // A relation on the path that no person approves.
    expect(
      crewIssue(
        variant("loose", "visit.job", (m) => {
          delete m.objects.visit.fields.job?.personApproves;
        }),
      ),
    ).toBe(true);
    // A direct partOf relation passes as before.
    expect(
      validateManifest(
        variant("direct", "job", (m) => {
          m.objects.crew.fields.job = { type: "relation", label: "Job", to: "direct.job" };
        }),
      ).issues,
    ).toEqual([]);
  });
});

describe("a job on stages", () => {
  it("takes time while its stage is open; refuses it won or lost, started, entered or corrected; open again, takes it again", async () => {
    ready();
    const who = await named("member", "Stage Sam");
    const j = await job("Deck repair");
    const started = await time("clockIn", { against: ref(JOB, j) }, who);
    expect(started.entry.state).toBe("open");
    expect(started.entry.against).toMatchObject({ object: JOB, id: j });
    await time("clockOut", {}, who, { now: "2026-06-10T11:00:00.000Z" });
    for (const step of [steps.won, steps.lost]) {
      await update(JOB, j, { step });
      expect(
        (
          await refused(
            time("clockIn", { against: ref(JOB, j) }, who, { now: "2026-06-10T12:00:00.000Z" }),
          )
        ).details,
      ).toMatchObject({ rule: "not_live" });
      expect(
        (
          await refused(
            time(
              "enter",
              { startsAt: "2026-06-09T08:00", endsAt: "2026-06-09T09:00", against: ref(JOB, j) },
              who,
            ),
          )
        ).details,
      ).toMatchObject({ rule: "not_live" });
    }
    // Corrected against it: an entry on another open job, moved onto the lost one.
    const other = await job("Fence");
    const moved = await time(
      "enter",
      { startsAt: "2026-06-08T08:00", endsAt: "2026-06-08T09:00", against: ref(JOB, other) },
      who,
    );
    expect(
      (await refused(time("edit", { id: moved.id, against: ref(JOB, j) }, who))).details,
    ).toMatchObject({ rule: "not_live" });
    expect((await row(moved.id))?.against_record).toBe(other);
    // Back in an open stage, it takes time again.
    await update(JOB, j, { step: steps.open });
    const again = await time(
      "enter",
      { startsAt: "2026-06-09T08:00", endsAt: "2026-06-09T09:00", against: ref(JOB, j) },
      who,
    );
    expect(again.entry.against).toMatchObject({ object: JOB, id: j });
  });
});

describe("the pack's own tools", () => {
  it("start, finish, enter, correct, withdraw and read a person's own entries, against its job and its crew place", async () => {
    ready();
    const who = await named("member", "Own Olive");
    const j = await job("Kitchen");
    const v = await visit(j);
    const place = await crewPlace(who, v, "2026-06-07T08:00:00.000Z", "2026-06-07T12:00:00.000Z");
    const start = await time("clockIn", { against: ref(JOB, j) }, who);
    expect(start.entry).toMatchObject({ state: "open", startsAt: NOW });
    const done = await time("clockOut", {}, who, { now: "2026-06-10T12:00:00.000Z" });
    expect(done.entry).toMatchObject({ id: start.id, minutes: 120 });
    const entered = await time(
      "enter",
      { startsAt: "2026-06-07T07:30", endsAt: "2026-06-07T12:30", against: ref(CREW, place) },
      who,
    );
    expect(entered.entry.against).toMatchObject({ object: CREW, id: place });
    const fixed = await time(
      "edit",
      { id: entered.id, startsAt: "2026-06-07T07:40", breakMinutes: 10 },
      who,
    );
    expect(fixed.entry.minutes).toBe(280);
    const extra = await time(
      "enter",
      { startsAt: "2026-06-06T08:00", endsAt: "2026-06-06T09:00", against: ref(JOB, j) },
      who,
    );
    await time("withdraw", { id: extra.id }, who);
    expect(await row(extra.id)).toBeNull();
    const mine = await time<{ items?: unknown[] }>(
      "mine",
      { from: "2026-06-01", to: "2026-06-10" },
      who,
    );
    const text = JSON.stringify(mine);
    expect(text).toContain(start.id);
    expect(text).toContain(entered.id);
    expect(text).not.toContain(extra.id);
    expect(await rows(who.id)).toHaveLength(2);
  });

  it("refused to an assistant or MCP, to a tool not humanOnly, and for someone else's entry", async () => {
    ready();
    const who = await named("member", "Guard Gus");
    const other = await named("member", "Guard Gia");
    const j = await job("Roof");
    for (const actor of ["assistant", "mcp"]) {
      expect(
        await refused(time("clockIn", { against: ref(JOB, j) }, who, { actor })),
      ).toMatchObject({ code: "forbidden", details: { rule: "human_only" } });
    }
    expect(
      await refused(time("clockIn", { against: ref(JOB, j) }, who, { humanOnly: false })),
    ).toMatchObject({ code: "forbidden", details: { rule: "human_only" } });
    expect(await rows(who.id)).toHaveLength(0);
    const theirs = await time(
      "enter",
      { startsAt: "2026-06-09T08:00", endsAt: "2026-06-09T09:00", against: ref(JOB, j) },
      other,
    );
    for (const [op, input] of [
      ["edit", { id: theirs.id, breakMinutes: 5 }],
      ["withdraw", { id: theirs.id }],
    ] as const) {
      expect((await refused(time(op, input, who))).code).toBe("not_found");
    }
    expect((await row(theirs.id))?.break_minutes).toBe(0);
  });

  it("never against another pack's record; a pack declaring neither workedOn nor the roster's rules records nothing", async () => {
    ready();
    const who = await named("member", "Cross Cy");
    const theirJob = await create(BJOB, { name: "B's job", step: bSteps.open });
    await refused(time("clockIn", { against: ref(BJOB, theirJob) }, who));
    await refused(
      time(
        "enter",
        { startsAt: "2026-06-09T08:00", endsAt: "2026-06-09T09:00", against: ref(BJOB, theirJob) },
        who,
      ),
    );
    const j = await job("A's job");
    await refused(
      invokeByName("staffing.time.clockIn", { against: ref(JOB, j) }, tool(OTHER, who, "clockIn")),
    );
    expect(await rows(who.id)).toHaveLength(0);
    // Recording is on for this person: the same call from A's own tool, on A's own job, is made.
    const own = await time("clockIn", { against: ref(JOB, j) }, who);
    expect(own.entry.state).toBe("open");
    expect(await rows(who.id)).toHaveLength(1);
  });
});

describe("approval without Rostering", () => {
  it("recording against a job needs no setting; other work is refused", async () => {
    ready();
    const who = await named("member", "Setting Sid");
    const j = await job("Bathroom");
    const on = await time("clockIn", { against: ref(JOB, j) }, who);
    expect(on.entry.state).toBe("open");
    await time("clockOut", {}, who, { now: "2026-06-10T10:30:00.000Z" });
    await refused(time("clockIn", { against: null }, who, { now: "2026-06-10T11:00:00.000Z" }));
    await refused(
      time(
        "enter",
        { startsAt: "2026-06-09T08:00", endsAt: "2026-06-09T09:00", against: null },
        who,
      ),
    );
    expect(await rows(who.id)).toHaveLength(1);
  });

  it("a readers holder approves, approves changed, rejects and reopens entries against a job and a crew place counting to it", async () => {
    ready();
    const j = await job("Laundry");
    const v = await visit(j);
    const place = await crewPlace(ava, v, "2026-06-05T08:00:00.000Z", "2026-06-05T12:00:00.000Z");
    const onJob = await time(
      "enter",
      { startsAt: "2026-06-04T13:00", endsAt: "2026-06-04T15:00", against: ref(JOB, j) },
      ava,
    );
    const onPlace = await time(
      "enter",
      { startsAt: "2026-06-05T07:30", endsAt: "2026-06-05T12:30", against: ref(CREW, place) },
      ava,
    );
    expect(onJob.entry.state).toBe("waiting");
    expect(onPlace.entry.state).toBe("waiting");
    // Someone without the permission decides nothing.
    for (const [op, input] of [
      ["approve", { ids: [onJob.id] }],
      ["reject", { id: onJob.id, why: "No" }],
    ] as const) {
      expect((await refused(decide(op, input, ben))).code).toBe("forbidden");
    }
    expect((await row(onJob.id))?.state).toBe("waiting");
    // A holder approves one as it is and the other changed: the recorded times kept beside.
    await decide(
      "approve",
      {
        ids: [onJob.id, onPlace.id],
        changes: [{ id: onPlace.id, startsAt: "2026-06-05T08:00", endsAt: "2026-06-05T12:00" }],
      },
      cat,
    );
    expect(await row(onJob.id)).toMatchObject({ state: "approved", approved_by: cat.id });
    const changed = await row(onPlace.id);
    expect(changed).toMatchObject({
      state: "approved",
      approved_by: cat.id,
      starts: Date.parse("2026-06-05T08:00:00Z") / 1000,
      recorded_starts: Date.parse("2026-06-05T07:30:00Z") / 1000,
    });
    // Reopened, it waits; rejected, it is the person's to correct.
    await decide("reopen", { id: onPlace.id, why: "Check the start" }, dan);
    expect((await row(onPlace.id))?.state).toBe("waiting");
    await decide("reject", { id: onPlace.id, why: "Wrong visit" }, dan);
    expect((await row(onPlace.id))?.state).toBe("rejected");
    const fixed = await time("edit", { id: onPlace.id, startsAt: "2026-06-05T07:50" }, ava);
    expect(fixed.entry.state).toBe("waiting");
  });

  it("never their own entry; an admin may when nobody else holds the permission", async () => {
    ready();
    const j = await job("Own job");
    const own = await time(
      "enter",
      { startsAt: "2026-06-03T08:00", endsAt: "2026-06-03T10:00", against: ref(JOB, j) },
      cat,
    );
    expect((await refused(decide("approve", { ids: [own.id] }, cat))).details).toMatchObject({
      rule: "own_time",
    });
    await decide("approve", { ids: [own.id] }, dan);
    expect(await row(own.id)).toMatchObject({ state: "approved", approved_by: dan.id });
    // Pack B's readers permission is held by nobody but the one admin.
    const bJob = await create(BJOB, { name: "Admin's job", step: bSteps.open });
    const adminsOwn = (await invokeByName(
      "staffing.time.enter",
      { startsAt: "2026-06-03T13:00", endsAt: "2026-06-03T14:00", against: ref(BJOB, bJob) },
      tool(B, admin, "clockIn"),
    )) as Answer;
    await decide("approve", { ids: [adminsOwn.id] }, admin, B);
    expect(await row(adminsOwn.id)).toMatchObject({ state: "approved", approved_by: admin.id });
  });

  it("waiting lists only the entries against the objects whose readers the holder holds", async () => {
    ready();
    const j = await job("Waiting job");
    const v = await visit(j);
    const place = await crewPlace(ben, v, "2026-06-02T08:00:00.000Z", "2026-06-02T12:00:00.000Z");
    const onJob = await time(
      "enter",
      { startsAt: "2026-06-01T08:00", endsAt: "2026-06-01T09:00", against: ref(JOB, j) },
      ben,
    );
    const onPlace = await time(
      "enter",
      { startsAt: "2026-06-02T08:30", endsAt: "2026-06-02T12:00", against: ref(CREW, place) },
      ben,
    );
    const bJob = await create(BJOB, { name: "Elsewhere", step: bSteps.open });
    const elsewhere = (await invokeByName(
      "staffing.time.enter",
      { startsAt: "2026-06-01T13:00", endsAt: "2026-06-01T14:00", against: ref(BJOB, bJob) },
      tool(B, ben, "clockIn"),
    )) as Answer;
    const seen = JSON.stringify(
      await decide("waiting", { from: "2026-05-28", to: "2026-06-10" }, cat),
    );
    expect(seen).toContain(onJob.id);
    expect(seen).toContain(onPlace.id);
    expect(seen).not.toContain(elsewhere.id);
    // Someone holding no readers permission sees only their own.
    const own = JSON.stringify(
      await time("waiting", { from: "2026-05-28", to: "2026-06-10" }, ava),
    );
    expect(own).not.toContain(onJob.id);
  });
});

describe("forRecord", () => {
  // The hand-worked fixture (UTC). Job J1 (visit V1, crew places for Ava and Ben on 8 June,
  // 08:00 to 12:00) and job J2.
  //   1. Ava on J1, 9 June 13:00-15:30, approved as is:                     150 minutes
  //   2. Ava on her crew place, 8 June 07:30-12:20 break 20, approved changed
  //      to 08:00-12:00 break 20:                                            220 minutes
  //   3. Ben on his crew place, 8 June 08:30-12:00, rejected:                210 (not totalled)
  //   4. Ben on J1, 9 June 09:00-10:00, waiting:                             60 (not totalled)
  //   5. Ava on J2, 9 June 16:00-17:00, approved:                            60 (J2's, not J1's)
  // J1's total: 150 + 220 = 370. Moved to J2, V1's entries go with it: J1 150, J2 220 + 60 = 280.
  const fx: Record<string, string> = {};
  const SECRET_NOTE = "Gate code 4411";
  const SECRET_WHY = "Not on site that morning";

  it("totals the approved minutes against the job and its crew places, listing waiting and rejected ones", async () => {
    ready();
    fx.j1 = await job("J1 kitchen");
    fx.j2 = await job("J2 bathroom");
    fx.v1 = await visit(fx.j1, "V1");
    fx.avaPlace = await crewPlace(
      ava,
      fx.v1,
      "2026-06-08T08:00:00.000Z",
      "2026-06-08T12:00:00.000Z",
    );
    fx.benPlace = await crewPlace(
      ben,
      fx.v1,
      "2026-06-08T08:00:00.000Z",
      "2026-06-08T12:00:00.000Z",
    );
    const e1 = await time(
      "enter",
      {
        startsAt: "2026-06-09T13:00",
        endsAt: "2026-06-09T15:30",
        against: ref(JOB, fx.j1),
        note: SECRET_NOTE,
      },
      ava,
    );
    const e2 = await time(
      "enter",
      {
        startsAt: "2026-06-08T07:30",
        endsAt: "2026-06-08T12:20",
        breakMinutes: 20,
        against: ref(CREW, fx.avaPlace),
      },
      ava,
    );
    const e3 = await time(
      "enter",
      { startsAt: "2026-06-08T08:30", endsAt: "2026-06-08T12:00", against: ref(CREW, fx.benPlace) },
      ben,
    );
    const e4 = await time(
      "enter",
      { startsAt: "2026-06-09T09:00", endsAt: "2026-06-09T10:00", against: ref(JOB, fx.j1) },
      ben,
    );
    const e5 = await time(
      "enter",
      { startsAt: "2026-06-09T16:00", endsAt: "2026-06-09T17:00", against: ref(JOB, fx.j2) },
      ava,
    );
    await decide(
      "approve",
      {
        ids: [e1.id, e2.id, e5.id],
        changes: [{ id: e2.id, startsAt: "2026-06-08T08:00", endsAt: "2026-06-08T12:00" }],
      },
      cat,
    );
    await decide("reject", { id: e3.id, why: SECRET_WHY }, cat);
    Object.assign(fx, { e1: e1.id, e2: e2.id, e3: e3.id, e4: e4.id, e5: e5.id });

    const out = await forRecord(JOB, fx.j1, dan);
    expect(totalOf(out)).toBe(370);
    const items = itemsOf(out);
    expect(items).toHaveLength(4);
    expect(
      findItem(items, { name: "Ava Crew", date: "2026-06-09", minutes: 150, state: "approved" }),
    ).toBeDefined();
    expect(
      findItem(items, { name: "Ava Crew", date: "2026-06-08", minutes: 220, state: "approved" }),
    ).toBeDefined();
    expect(
      findItem(items, { name: "Ben Crew", date: "2026-06-08", minutes: 210, state: "rejected" }),
    ).toBeDefined();
    expect(
      findItem(items, { name: "Ben Crew", date: "2026-06-09", minutes: 60, state: "waiting" }),
    ).toBeDefined();
    // Nothing names a note, why, or who approved.
    const text = JSON.stringify(out);
    for (const secret of [SECRET_NOTE, SECRET_WHY, "Cat Holder", cat.id]) {
      expect(text).not.toContain(secret);
    }
  });

  it("follows the path when it reads: a visit moved to another job moves its time; one in the Trash counts to nothing", async () => {
    ready();
    expect(fx.v1, "the fixture above was made").toBeDefined();
    await update(VISIT, fx.v1 as string, { job: fx.j2 });
    expect(totalOf(await forRecord(JOB, fx.j1 as string, dan))).toBe(150);
    expect(itemsOf(await forRecord(JOB, fx.j1 as string, dan))).toHaveLength(2);
    const j2 = await forRecord(JOB, fx.j2 as string, dan);
    expect(totalOf(j2)).toBe(280);
    expect(itemsOf(j2)).toHaveLength(3);
    await update(VISIT, fx.v1 as string, { job: fx.j1 });
    expect(totalOf(await forRecord(JOB, fx.j1 as string, dan))).toBe(370);
    // In the Trash, the visit leads nowhere.
    await invokeByName(
      "record.delete",
      { object: VISIT, id: fx.v1 },
      context(admin, { clock: () => new Date(NOW) }),
    );
    const trashed = await forRecord(JOB, fx.j1 as string, dan);
    expect(totalOf(trashed)).toBe(150);
    expect(itemsOf(trashed)).toHaveLength(2);
  });

  it("refused without the permission, to an assistant and MCP; another object is not_worked_on", async () => {
    ready();
    const j = await job("Guarded");
    expect((await refused(forRecord(JOB, j, ava))).code).toBe("forbidden");
    for (const actor of ["assistant", "mcp"]) {
      expect((await refused(forRecord(JOB, j, cat, { actor }))).code).toBe("forbidden");
    }
    const v = await visit(j);
    expect((await refused(forRecord(VISIT, v, cat))).details).toMatchObject({
      rule: "not_worked_on",
    });
    // An empty job answers nothing and a total of 0.
    const empty = await forRecord(JOB, j, cat);
    expect(totalOf(empty)).toBe(0);
    expect(itemsOf(empty)).toEqual([]);
  });
});

describe("forRecord's cost", () => {
  // One statement reads the entries, its bound values the same whatever the number of crew places.
  const seen: { sql: string; binds: number }[] = [];
  const metered = new Proxy(env.DB, {
    get(target, prop) {
      if (prop === "prepare") {
        return (query: string) => {
          const entry = { sql: query, binds: 0 };
          seen.push(entry);
          const wrap = (stmt: D1PreparedStatement): D1PreparedStatement =>
            new Proxy(stmt, {
              get(s, p) {
                if (p === "bind")
                  return (...args: unknown[]) => {
                    entry.binds = args.length;
                    return wrap(s.bind(...args));
                  };
                const value = Reflect.get(s, p);
                return typeof value === "function" ? value.bind(s) : value;
              },
            });
          return wrap(target.prepare(query));
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const meteredDb = createCrmDb(metered);

  async function jobWith(places: number) {
    const who = await named("member", `Cost ${places}`);
    const j = await job(`Cost job ${places}`);
    const v = await visit(j);
    const list: D1PreparedStatement[] = [];
    for (let i = 0; i < places; i++) {
      const day = new Date(Date.parse("2026-03-01T00:00:00Z") + i * 86_400_000);
      const starts = day.toISOString().replace("T00:00:00.000Z", "T08:00:00.000Z");
      const ends = day.toISOString().replace("T00:00:00.000Z", "T09:00:00.000Z");
      const place = await crewPlace(who, v, starts, ends);
      list.push(
        env.DB.prepare(
          "INSERT INTO core_time_entry (id, account_id, starts, ends, zone, local_date, how, state, against_object, against_record, made_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'UTC', ?, 'entered', 'approved', ?, ?, ?, ?, ?)",
        ).bind(
          `tme_cost${places}_${i}`,
          who.id,
          Date.parse(starts) / 1000,
          Date.parse(ends) / 1000,
          starts.slice(0, 10),
          CREW,
          place,
          who.id,
          NOW,
          NOW,
        ),
      );
    }
    await env.DB.batch(list);
    return j;
  }

  async function cost(j: string) {
    seen.length = 0;
    const out = await forRecord(JOB, j, cat, { db: meteredDb });
    const reads = seen.filter((s) => /core_time_entry/.test(s.sql));
    return { total: totalOf(out), statements: seen.length, reads };
  }

  it("one read of the entries whatever the number of crew places", async () => {
    ready();
    const small = await jobWith(1);
    await cost(small); // warms whatever the first call loads once
    const one = await cost(small);
    const many = await cost(await jobWith(25));
    expect(one.total).toBe(60);
    expect(many.total).toBe(25 * 60);
    expect(one.reads).toHaveLength(1);
    expect(many.reads).toHaveLength(1);
    expect(many.reads[0]?.binds).toBe(one.reads[0]?.binds);
    expect(many.statements).toBe(one.statements);
  }, 120_000);
});
