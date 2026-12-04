// Factory item s58-7 (stage 58 step 7, the Jobs seam): the same Jobs-shaped test pack (a job on
// stages, a visit, a staffed crew place with `partOf: "visit.job"`), this time beside a pack that
// declares the roster's rules (Rostering). Rostering's `recordsTime` switches all recording on or
// off, as today; its rosterers approve every entry, and the job's `readers` permission only reads.
// Rostering's own tools work as before. Every clock is injected; the organisation is in UTC.
import { env } from "cloudflare:workers";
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

const A = extId("swra");
const R = extId("swrr");
const JOB = `${A}.job`;
const VISIT = `${A}.visit`;
const CREW = `${A}.crew`;

function packManifest(id: string) {
  const t = (description: string, permission: string, risk: string) => ({
    description,
    risk,
    permission,
    humanOnly: true,
    inputSchema: { type: "object" },
    outputSchema: { type: "object" },
  });
  return manifest(id, {
    objects: {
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
      trade: {
        label: "Trade",
        plural: "Trades",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          job: { type: "relation", label: "Job", to: `${id}.job`, personApproves: true },
        },
      },
      crew: {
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
        workedOn: { live: ["booked"], title: "name", readers: `${id}:manage`, partOf: "visit.job" },
      },
    },
    tools: {
      clockIn: t("Start your time on a job", `${id}:work`, "write"),
      clockOut: t("Finish your time on a job", `${id}:work`, "write"),
      approveTime: t("Approve time recorded on jobs", `${id}:manage`, "write"),
      jobTime: t("Read the time recorded against a job", `${id}:manage`, "read"),
    },
  } as never);
}

/** Rostering, as installed: who rosters, and its switch for recording time. */
const rostering = {
  grantable: [`${R}:manage`],
  restricted: [`${R}:manage`],
  settings: {
    recordsTime: { type: "boolean", label: "Staff record their time", default: false },
  },
  staffing: { rosters: `${R}:manage`, settings: { recordsTime: "recordsTime" } },
};

let setupError: unknown;
let admin: ActingUser;
let cat: ActingUser; // holds the job's readers permission, does not roster
let rita: ActingUser; // rosters
let ava: ActingUser;
let ben: ActingUser;
const extAccount: Record<string, ActingUser> = {};
let openStep: string;
let trade: string;

type Flags = { actor?: string; now?: string };
const tool = (pack: string, user: ActingUser, name: string, flags: Flags = {}) =>
  context(extAccount[pack] as ActingUser, {
    actor: "extension",
    clock: () => new Date(flags.now ?? NOW),
    extension: {
      id: pack,
      permissions: { operations: OPS, objects: {} } as never,
      tool: {
        name,
        humanOnly: true,
        permission: pack === R ? "records:write" : name === "clockIn" ? `${A}:work` : `${A}:manage`,
        calledBy: { account: user.id, actor: flags.actor ?? "human" },
      },
    },
  });
type Answer = { id: string; entry: { state: string; against: unknown } };
const call = <T = Answer>(
  pack: string,
  toolName: string,
  op: string,
  input: unknown,
  user: ActingUser,
  flags: Flags = {},
) => invokeByName(`staffing.time.${op}`, input, tool(pack, user, toolName, flags)) as Promise<T>;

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
async function row(id: string) {
  return env.DB.prepare("SELECT * FROM core_time_entry WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
}
async function setRecording(on: boolean) {
  await env.DB.prepare("UPDATE core_extension_settings SET value = ? WHERE extension_id = ?")
    .bind(JSON.stringify({ recordsTime: on }), R)
    .run();
}
const named = async (role: "admin" | "member", name: string, grants: string[] = []) => {
  const user = await createUser(role);
  await env.DB.prepare("UPDATE core_user SET name = ?, granted_permissions = ? WHERE id = ?")
    .bind(name, grants.length ? JSON.stringify(grants) : null, user.id)
    .run();
  return user;
};
const ref = (object: string, id: string) => ({ object, id });
const job = (name: string) => create(JOB, { name, step: openStep });

beforeAll(async () => {
  try {
    admin = await named("admin", "Admin Ada");
    for (const pack of [A, R]) {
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
    const m = packManifest(A);
    await reconcile(m, BEFORE);
    const insert = (id: string, installed: unknown) =>
      env.DB.prepare(
        "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
      )
        .bind(id, JSON.stringify(installed), admin.id, BEFORE, BEFORE)
        .run();
    await insert(A, { ...m, grantable: [`${A}:manage`, `${A}:work`] });
    await insert(R, rostering);
    await env.DB.prepare(
      "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?)",
    )
      .bind(R, JSON.stringify({ recordsTime: false }), BEFORE, admin.id)
      .run();
    openStep = await create(`${A}.step`, { name: "Booked", type: "open", position: 1 });
    await create(`${A}.step`, { name: "Done", type: "won", position: 2 });
    trade = await create(`${A}.trade`, { name: "Plumbing" });
    cat = await named("member", "Cat Holder", [`${A}:manage`]);
    rita = await named("member", "Rita Roster", [`${R}:manage`]);
    ava = await named("member", "Ava Crew");
    ben = await named("member", "Ben Crew");
  } catch (e) {
    setupError = e;
  }
}, 120_000);

const ready = () =>
  expect(setupError, "the test pack installs: workedOn on stages, a path").toBe(undefined);

describe("with Rostering installed", () => {
  it("its recordsTime switches recording on and off, for the job's pack's tools too", async () => {
    ready();
    const j = await job("Switch job");
    expect(
      (await refused(call(A, "clockIn", "clockIn", { against: ref(JOB, j) }, ava))).details,
    ).toMatchObject({ rule: "time_not_recorded" });
    await setRecording(true);
    const on = await call(A, "clockIn", "clockIn", { against: ref(JOB, j) }, ava);
    expect(on.entry.state).toBe("open");
    await call(A, "clockIn", "clockOut", {}, ava, { now: "2026-06-10T11:00:00.000Z" });
  });

  it("the job's pack's tools record against its job, its crew place and other work", async () => {
    ready();
    await setRecording(true);
    const j = await job("Pipes");
    const v = await create(VISIT, { name: "Visit", job: j });
    const place = await create(CREW, {
      name: "Crew place",
      visit: v,
      trade,
      staff: ben.id,
      startsAt: "2026-06-08T08:00:00.000Z",
      endsAt: "2026-06-08T12:00:00.000Z",
    });
    const onJob = await call(
      A,
      "clockIn",
      "enter",
      { startsAt: "2026-06-07T08:00", endsAt: "2026-06-07T10:00", against: ref(JOB, j) },
      ben,
    );
    expect(onJob.entry.state).toBe("waiting");
    const onPlace = await call(
      A,
      "clockIn",
      "enter",
      { startsAt: "2026-06-08T08:30", endsAt: "2026-06-08T12:00", against: ref(CREW, place) },
      ben,
    );
    expect(onPlace.entry.state).toBe("waiting");
    const other = await call(
      A,
      "clockIn",
      "enter",
      { startsAt: "2026-06-06T08:00", endsAt: "2026-06-06T09:00", against: null },
      ben,
    );
    expect(other.entry.against).toBeNull();
  });

  it("a readers holder who does not roster cannot approve; a rosterer can; the holder still reads the job's time", async () => {
    ready();
    await setRecording(true);
    const j = await job("Heater");
    const e = await call(
      A,
      "clockIn",
      "enter",
      { startsAt: "2026-06-05T08:00", endsAt: "2026-06-05T11:00", against: ref(JOB, j) },
      ava,
    );
    for (const pack of [A, R]) {
      expect((await refused(call(pack, "approveTime", "approve", { ids: [e.id] }, cat))).code).toBe(
        "forbidden",
      );
    }
    expect((await row(e.id))?.state).toBe("waiting");
    await call(R, "approveTime", "approve", { ids: [e.id] }, rita);
    expect(await row(e.id)).toMatchObject({ state: "approved", approved_by: rita.id });
    const read = await invokeByName(
      "staffing.time.forRecord",
      { object: JOB, id: j },
      tool(A, cat, "jobTime"),
    );
    const top = read as Record<string, unknown>;
    const total = Object.keys(top).find(
      (k) => /total|approved/i.test(k) && typeof top[k] === "number",
    );
    expect(total && top[total]).toBe(180);
  });

  it("Rostering's tools work as before: against the job, and other work", async () => {
    ready();
    await setRecording(true);
    const j = await job("Drain");
    const onJob = await call(R, "time", "clockIn", { against: ref(JOB, j) }, rita, {
      now: "2026-06-10T13:00:00.000Z",
    });
    expect(onJob.entry.against).toMatchObject({ object: JOB, id: j });
    await call(R, "time", "clockOut", {}, rita, { now: "2026-06-10T14:00:00.000Z" });
    const other = await call(R, "time", "clockIn", { against: null }, rita, {
      now: "2026-06-10T15:00:00.000Z",
    });
    expect(other.entry.against).toBeNull();
  });
});
