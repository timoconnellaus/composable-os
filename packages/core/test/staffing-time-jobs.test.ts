// Stage 58 step 7: the Jobs seam, with no pack declaring the roster's rules. A test pack declares
// a job on stages (`workedOn`, live while its stage is open, read by its own manage permission), a
// visit naming the job, and a staffed crew place whose time counts to the visit's job
// (`partOf: "visit.job"`). Its own `humanOnly` tools call the clocking operations for the person,
// approval by holders of the job's readers permission, and `forRecord` (a job's time and its crew
// places', totalled from approved entries only). The contract checks of the declaration. Every
// operation is called as the pack's tool run would call it; every clock is injected.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal } from "./helpers.ts";
import {
  BEFORE,
  extensionAccount,
  grant,
  install,
  jobObjects,
  jobTools,
  NOW,
  toolRun,
  utc,
} from "./staffing-time-jobs-fixture.ts";

type Entry = { id: string; state: string; minutes: number | null; against: unknown };
type Answer = { id: string; entry: Entry };
type Item = {
  id: string;
  account: string;
  name: string;
  localDate: string;
  minutes: number | null;
  state: string;
  against: { object: string; id: string };
};
type RecordTime = { items: Item[]; approvedMinutes: number };

const ext = extId("stjob");
const JOB = `${ext}.job`;
const VISIT = `${ext}.visit`;
const CREW = `${ext}.crew`;
const NOTE = `${ext}.note`;
const other = extId("stoth");

let admin: ActingUser;
let extUser: ActingUser;
let manager: ActingUser;
let open: string;
let won: string;
let lost: string;
let trade: string;
let otherOpen: string;

const time = <T = Answer>(
  name: string,
  input: unknown,
  user: ActingUser,
  now = NOW,
  pack = ext,
  flags?: { humanOnly?: boolean; actor?: string },
) =>
  invokeByName(
    `staffing.time.${name}`,
    input,
    toolRun(pack, extUser, user, now, flags),
  ) as Promise<T>;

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
    context(admin, { clock: () => new Date(BEFORE) }),
  );
}
const job = (title: string, step = open) => create(JOB, { title, step });
const visit = (jobId: string) => create(VISIT, { name: "Visit", job: jobId });
const crew = (visitId: string, staff: ActingUser, startsAt: string, endsAt: string) =>
  create(CREW, { name: "Crew place", visit: visitId, trade, staff: staff.id, startsAt, endsAt });

/** Enters time the person worked (a finished entry) against `against`. */
const enter = (
  who: ActingUser,
  against: unknown,
  startsAt: string,
  endsAt: string,
  breakMinutes = 0,
) => time("enter", { startsAt, endsAt, against, breakMinutes }, who);

beforeAll(async () => {
  admin = await createUser("admin");
  extUser = await extensionAccount();
  manager = await createUser("member");
  await utc(admin);
  await reconcile(
    manifest(ext, { objects: jobObjects(ext), tools: jobTools(ext) } as never),
    BEFORE,
  );
  await reconcile(
    manifest(other, { objects: jobObjects(other), tools: jobTools(other) } as never),
    BEFORE,
  );
  for (const id of [ext, other]) {
    await install(id, { grantable: [`${id}:manage`], restricted: [`${id}:manage`] }, admin);
  }
  await grant(manager, [`${ext}:manage`]);
  const STEP = `${ext}.step`;
  open = await create(STEP, { name: "Booked", type: "open", position: 1 });
  won = await create(STEP, { name: "Done", type: "won", position: 2 });
  lost = await create(STEP, { name: "Lost", type: "lost", position: 3 });
  trade = await create(`${ext}.trade`, { name: "Carpentry" });
  otherOpen = await create(`${other}.step`, { name: "Booked", type: "open", position: 1 });
}, 60_000);

describe("the declaration", () => {
  const raw = (id: string) => ({
    id,
    version: "1.0.0",
    contractVersion: 1,
    objects: jobObjects(id) as Record<string, Record<string, unknown>>,
    tools: jobTools(id),
  });
  const issues = (m: ReturnType<typeof raw>) =>
    validateManifest(m).issues.filter((i) => i.path.includes("workedOn"));

  it("a job on stages and a crew place counting to the visit's job pass", () => {
    expect(validateManifest(raw("okjob")).issues).toEqual([]);
  });

  it("refuses live other than open on stages, and an object with neither states nor stages", () => {
    const m = raw("badjob");
    (m.objects.job as { workedOn: { live: string[] } }).workedOn.live = ["won"];
    m.objects.note = {
      ...m.objects.note,
      workedOn: { live: ["open"], title: "name", readers: "badjob:manage" },
    };
    expect(issues(m).map((i) => i.path)).toEqual(
      expect.arrayContaining(["objects.job.workedOn.live", "objects.note.workedOn.live"]),
    );
  });

  it("refuses a path that is too long, many, another pack's, ending wrong, or not a person's", () => {
    const at = "objects.crew.workedOn.partOf";
    const crewOf = (m: ReturnType<typeof raw>) =>
      m.objects.crew as {
        fields: Record<string, Record<string, unknown>>;
        workedOn: Record<string, unknown>;
      };
    const visitOf = (m: ReturnType<typeof raw>) =>
      m.objects.visit as { fields: Record<string, Record<string, unknown>> };
    const cases: [string, (m: ReturnType<typeof raw>) => void][] = [
      [
        "four relations",
        (m) => {
          crewOf(m).fields.self = {
            type: "relation",
            label: "Self",
            to: `${m.id}.crew`,
            personApproves: true,
          };
          crewOf(m).workedOn.partOf = "self.self.visit.job";
        },
      ],
      [
        "many",
        (m) => {
          visitOf(m).fields.job = { ...visitOf(m).fields.job, many: true };
        },
      ],
      [
        "another extension's",
        (m) => {
          visitOf(m).fields.job = { ...visitOf(m).fields.job, to: "deals.deal" };
        },
      ],
      [
        "ends at no workedOn",
        (m) => {
          crewOf(m).workedOn.partOf = "visit";
        },
      ],
      [
        "ends at its own partOf",
        (m) => {
          (m.objects.job as { workedOn: Record<string, unknown> }).workedOn.partOf = "step";
        },
      ],
      [
        "not personApproves",
        (m) => {
          visitOf(m).fields.job = { ...visitOf(m).fields.job, personApproves: false };
        },
      ],
    ];
    for (const [name, patch] of cases) {
      const m = raw("pathjob");
      patch(m);
      expect(
        issues(m).map((i) => i.path),
        name,
      ).toContain(at);
    }
  });
});

describe("recording against a job on stages, through the pack's own tools", () => {
  it("open stage takes time; won or lost refuses it, started, entered or corrected; back to open takes it again", async () => {
    const who = await createUser("member");
    const j = await job("Kitchen refit");
    const started = await time("clockIn", { against: { object: JOB, id: j } }, who);
    expect(started.entry.against).toMatchObject({
      object: JOB,
      id: j,
      title: "Kitchen refit",
      shift: false,
    });
    await time("clockOut", {}, who, "2026-06-10T11:00:00.000Z");

    await update(JOB, j, { step: won });
    const later = "2026-06-10T12:00:00.000Z";
    expect(
      (await refusal(time("clockIn", { against: { object: JOB, id: j } }, who, later))).details,
    ).toMatchObject({
      rule: "not_live",
    });
    expect(
      (await refusal(enter(who, { object: JOB, id: j }, "2026-06-09T09:00", "2026-06-09T10:00")))
        .details,
    ).toMatchObject({ rule: "not_live" });
    const elsewhere = await job("Bathroom");
    const entered = await enter(
      who,
      { object: JOB, id: elsewhere },
      "2026-06-08T09:00",
      "2026-06-08T10:00",
    );
    expect(
      (await refusal(time("edit", { id: entered.id, against: { object: JOB, id: j } }, who)))
        .details,
    ).toMatchObject({ rule: "not_live" });
    await update(JOB, j, { step: lost });
    expect(
      (await refusal(enter(who, { object: JOB, id: j }, "2026-06-09T09:00", "2026-06-09T10:00")))
        .details,
    ).toMatchObject({ rule: "not_live" });

    await update(JOB, j, { step: open });
    const again = await enter(who, { object: JOB, id: j }, "2026-06-09T09:00", "2026-06-09T10:00");
    expect(again.entry).toMatchObject({ state: "waiting", minutes: 60 });
  });

  it("the pack's tools start, finish, enter, correct, withdraw and read the person's own", async () => {
    const who = await createUser("member");
    const j = await job("Deck");
    await time("clockIn", { against: { object: JOB, id: j } }, who, "2026-06-10T06:00:00.000Z");
    const done = await time("clockOut", { breakMinutes: 10 }, who, "2026-06-10T08:00:00.000Z");
    expect(done.entry).toMatchObject({ state: "waiting", minutes: 110 });
    const e = await enter(who, { object: JOB, id: j }, "2026-06-09T13:00", "2026-06-09T15:00");
    const fixed = await time("edit", { id: e.id, endsAt: "2026-06-09T14:30" }, who);
    expect(fixed.entry.minutes).toBe(90);
    const mine = await time<{ items: { id: string }[] }>("mine", {}, who);
    expect(mine.items.map((i) => i.id)).toEqual(expect.arrayContaining([done.id, e.id]));
    await time("withdraw", { id: e.id }, who);
    expect(
      (await time<{ items: { id: string }[] }>("mine", {}, who)).items.map((i) => i.id),
    ).toEqual([done.id]);
  });

  it("refuses an assistant, MCP, a tool not humanOnly, someone else's entry and another pack's record", async () => {
    const who = await createUser("member");
    const j = await job("Fence");
    for (const actor of ["assistant", "mcp"]) {
      const e = await refusal(
        time("clockIn", { against: { object: JOB, id: j } }, who, NOW, ext, {
          humanOnly: true,
          actor,
        }),
      );
      expect(e).toMatchObject({ code: "forbidden", details: { rule: "human_only" } });
    }
    expect(await refusal(time("mine", {}, who, NOW, ext, { humanOnly: false }))).toMatchObject({
      code: "forbidden",
      details: { rule: "human_only" },
    });
    const mine = await enter(who, { object: JOB, id: j }, "2026-06-09T09:00", "2026-06-09T10:00");
    const someone = await createUser("member");
    expect((await refusal(time("edit", { id: mine.id, breakMinutes: 5 }, someone))).code).toBe(
      "not_found",
    );
    expect((await refusal(time("withdraw", { id: mine.id }, someone))).code).toBe("not_found");
    // Another pack's job, through this pack's tool.
    const theirs = (
      (await invokeByName(
        "record.create",
        { object: `${other}.job`, values: { title: "Theirs", step: otherOpen } },
        context(admin),
      )) as { id: string }
    ).id;
    expect(
      await refusal(
        enter(who, { object: `${other}.job`, id: theirs }, "2026-06-08T09:00", "2026-06-08T10:00"),
      ),
    ).toMatchObject({ code: "forbidden", details: { rule: "other_pack" } });
  });

  it("with no Rostering, other work and a record without workedOn are not recorded; no setting is needed", async () => {
    const who = await createUser("member");
    expect(await refusal(time("clockIn", {}, who))).toMatchObject({
      code: "conflict",
      details: { rule: "time_not_recorded" },
    });
    expect(await refusal(enter(who, null, "2026-06-09T09:00", "2026-06-09T10:00"))).toMatchObject({
      details: { rule: "time_not_recorded" },
    });
    const n = await create(NOTE, { name: "A note" });
    expect(
      (await refusal(enter(who, { object: NOTE, id: n }, "2026-06-09T09:00", "2026-06-09T10:00")))
        .details,
    ).toMatchObject({ rule: "time_not_recorded" });
  });

  it("a crew place on a visit takes time, and is proposed when it is under way", async () => {
    const who = await createUser("member");
    const j = await job("Roof");
    const place = await crew(
      await visit(j),
      who,
      "2026-06-10T09:30:00.000Z",
      "2026-06-10T12:00:00.000Z",
    );
    const started = await time<Answer & { proposed: boolean }>("clockIn", {}, who);
    expect(started.proposed).toBe(true);
    expect(started.entry.against).toMatchObject({ object: CREW, id: place, shift: true });
  });
});

describe("approval by holders of the job's readers permission", () => {
  it("approves, approves changed, rejects and reopens entries against a job and a crew place", async () => {
    const who = await createUser("member");
    const j = await job("Garage");
    const place = await crew(
      await visit(j),
      who,
      "2026-06-08T13:00:00.000Z",
      "2026-06-08T15:00:00.000Z",
    );
    const a = await enter(who, { object: JOB, id: j }, "2026-06-09T09:00", "2026-06-09T10:00");
    const b = await enter(who, { object: CREW, id: place }, "2026-06-08T13:10", "2026-06-08T15:00");
    expect(b.entry.state).toBe("waiting");
    const c = await enter(who, { object: JOB, id: j }, "2026-06-07T09:00", "2026-06-07T10:00");

    const waiting = await time<{ items: { entry: { id: string } }[] }>("waiting", {}, manager);
    expect(waiting.items.map((i) => i.entry.id)).toEqual(
      expect.arrayContaining([a.id, b.id, c.id]),
    );

    const approved = await time<{ approved: Entry[] }>(
      "approve",
      { ids: [a.id, b.id], changes: [{ id: b.id, startsAt: "2026-06-08T13:00" }] },
      manager,
    );
    expect(approved.approved.map((e) => e.state)).toEqual(["approved", "approved"]);
    expect(approved.approved[1]?.minutes).toBe(120);
    const rejected = await time<{ entry: Entry }>(
      "reject",
      { id: c.id, why: "Wrong day" },
      manager,
    );
    expect(rejected.entry.state).toBe("rejected");
    const reopened = await time<{ entry: Entry }>("reopen", { id: a.id, why: "Check" }, manager);
    expect(reopened.entry.state).toBe("waiting");
  });

  it("refuses someone without the permission, and anyone's own; an admin alone may approve their own", async () => {
    const who = await createUser("member");
    const j = await job("Shed");
    const e = await enter(who, { object: JOB, id: j }, "2026-06-09T09:00", "2026-06-09T10:00");
    const outsider = await createUser("member");
    expect(await refusal(time("approve", { ids: [e.id] }, outsider))).toMatchObject({
      code: "forbidden",
    });
    expect(await refusal(time("reject", { id: e.id, why: "No" }, outsider))).toMatchObject({
      code: "forbidden",
    });
    const theirOwn = await time<{ items: { entry: { id: string } }[] }>("waiting", {}, outsider);
    expect(theirOwn.items).toEqual([]);

    const own = await enter(
      manager,
      { object: JOB, id: j },
      "2026-06-08T09:00",
      "2026-06-08T10:00",
    );
    expect(await refusal(time("approve", { ids: [own.id] }, manager))).toMatchObject({
      code: "forbidden",
      details: { rule: "own_time" },
    });
    // The admin, with nobody else holding it, approves their own (when another holds it, not).
    const adminOwn = await enter(
      admin,
      { object: JOB, id: j },
      "2026-06-07T09:00",
      "2026-06-07T10:00",
    );
    expect(await refusal(time("approve", { ids: [adminOwn.id] }, admin))).toMatchObject({
      details: { rule: "own_time" },
    });
    await grant(manager, []);
    try {
      const done = await time<{ approved: Entry[] }>("approve", { ids: [adminOwn.id] }, admin);
      expect(done.approved[0]?.state).toBe("approved");
    } finally {
      await grant(manager, [`${ext}:manage`]);
    }
  });

  it("waiting lists only the entries against the objects whose readers the caller holds", async () => {
    const who = await createUser("member");
    const theirs = (
      (await invokeByName(
        "record.create",
        { object: `${other}.job`, values: { title: "Theirs", step: otherOpen } },
        context(admin),
      )) as { id: string }
    ).id;
    const there = (await invokeByName(
      "staffing.time.enter",
      {
        startsAt: "2026-06-09T09:00",
        endsAt: "2026-06-09T10:00",
        against: { object: `${other}.job`, id: theirs },
      },
      toolRun(other, extUser, who, NOW),
    )) as Answer;
    const j = await job("Patio");
    const here = await enter(who, { object: JOB, id: j }, "2026-06-08T09:00", "2026-06-08T10:00");
    const ids = (
      await time<{ items: { entry: { id: string } }[] }>("waiting", {}, manager)
    ).items.map((i) => i.entry.id);
    expect(ids).toContain(here.id);
    expect(ids).not.toContain(there.id);
    expect(await refusal(time("approve", { ids: [there.id] }, manager))).toMatchObject({
      code: "forbidden",
    });
  });
});

describe("a job's time (forRecord)", () => {
  it("matches a hand-worked fixture: approved minutes of the job and its crew places, the rest listed", async () => {
    const ann = await createUser("member");
    const bob = await createUser("member");
    const j = await job("Extension");
    const v = await visit(j);
    const place = await crew(v, bob, "2026-06-05T08:00:00.000Z", "2026-06-05T12:00:00.000Z");
    // Ann on the job: 120 approved, 60 waiting, 30 rejected. Bob on the crew place: 225 less a
    // 15-minute break, approved: 210. Total approved: 330.
    const a1 = await enter(ann, { object: JOB, id: j }, "2026-06-06T09:00", "2026-06-06T11:00");
    const a2 = await enter(ann, { object: JOB, id: j }, "2026-06-07T09:00", "2026-06-07T10:00");
    const a3 = await enter(ann, { object: JOB, id: j }, "2026-06-08T09:00", "2026-06-08T09:30");
    const b1 = await enter(
      bob,
      { object: CREW, id: place },
      "2026-06-05T08:15",
      "2026-06-05T12:00",
      15,
    );
    await time("approve", { ids: [a1.id, b1.id] }, manager);
    await time("reject", { id: a3.id, why: "Not this job" }, manager);

    const read = await time<RecordTime>("forRecord", { object: JOB, id: j }, manager);
    expect(read.approvedMinutes).toBe(330);
    const byId = new Map(read.items.map((i) => [i.id, i]));
    expect(byId.get(a1.id)).toMatchObject({
      account: ann.id,
      name: "member user",
      localDate: "2026-06-06",
      minutes: 120,
      state: "approved",
    });
    expect(byId.get(a2.id)).toMatchObject({ minutes: 60, state: "waiting" });
    expect(byId.get(a3.id)).toMatchObject({ minutes: 30, state: "rejected" });
    expect(byId.get(b1.id)).toMatchObject({
      account: bob.id,
      minutes: 210,
      state: "approved",
      against: { object: CREW, id: place },
    });
    expect(read.items).toHaveLength(4);
    expect(JSON.stringify(read)).not.toMatch(/note|approved_by|approver|why/i);

    // The visit moved to another job takes its time with it; in the Trash it counts to nothing.
    const j2 = await job("Second");
    await update(VISIT, v, { job: j2 });
    expect(
      (await time<RecordTime>("forRecord", { object: JOB, id: j }, manager)).approvedMinutes,
    ).toBe(120);
    expect(
      (await time<RecordTime>("forRecord", { object: JOB, id: j2 }, manager)).approvedMinutes,
    ).toBe(210);
    await invokeByName("record.delete", { object: VISIT, id: v }, context(admin));
    const gone = await time<RecordTime>("forRecord", { object: JOB, id: j2 }, manager);
    expect(gone.items).toEqual([]);
  });

  it("is refused without the permission, to an assistant and MCP; another object is not_worked_on", async () => {
    const j = await job("Porch");
    const outsider = await createUser("member");
    expect(await refusal(time("forRecord", { object: JOB, id: j }, outsider))).toMatchObject({
      code: "forbidden",
    });
    for (const actor of ["assistant", "mcp"]) {
      expect(
        await refusal(
          time("forRecord", { object: JOB, id: j }, manager, NOW, ext, { humanOnly: true, actor }),
        ),
      ).toMatchObject({ code: "forbidden" });
    }
    const n = await create(NOTE, { name: "x" });
    expect(await refusal(time("forRecord", { object: NOTE, id: n }, manager))).toMatchObject({
      details: { rule: "not_worked_on" },
    });
    expect((await refusal(time("forRecord", { object: JOB, id: "nope" }, manager))).code).toBe(
      "not_found",
    );
  });
});

describe("what a job's time costs", () => {
  let statements = 0;
  const metered = new Proxy(env.DB, {
    get(target, prop) {
      if (prop === "prepare") {
        return (query: string) => {
          statements += 1;
          return target.prepare(query);
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const countedDb = createCrmDb(metered);

  async function readCost(jobId: string) {
    statements = 0;
    const answer = (await invokeByName(
      "staffing.time.forRecord",
      { object: JOB, id: jobId },
      { ...toolRun(ext, extUser, manager, NOW), db: countedDb },
    )) as RecordTime;
    return { statements, answer };
  }

  it("one read of the entries whatever the number of crew places", async () => {
    const few = await job("Few places");
    const many = await job("Many places");
    const fewVisit = await visit(few);
    await crew(
      fewVisit,
      await createUser("member"),
      "2026-06-01T08:00:00.000Z",
      "2026-06-01T09:00:00.000Z",
    );
    for (let v = 0; v < 6; v++) {
      const visitId = await visit(many);
      for (let c = 0; c < 5; c++) {
        await crew(
          visitId,
          await createUser("member"),
          `2026-06-0${(v % 5) + 1}T0${c}:00:00.000Z`,
          `2026-06-0${(v % 5) + 1}T0${c}:30:00.000Z`,
        );
      }
    }
    const a = await readCost(few);
    const b = await readCost(many);
    expect(b.statements).toBe(a.statements);
  });
});
