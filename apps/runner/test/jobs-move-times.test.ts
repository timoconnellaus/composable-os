// The times a visit can move to, on the real host (stage 104, ADR 1780): only times when the whole
// crew is free, working and clear of the travel gap are offered; a tradie is told that a day has
// no time and never who is away; the office can move anyway past the gap or leave, and nobody is
// ever put in two places at once. Every name is invented.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";

const packFiles = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources)
      .map(([path, text]) => [path.split("/").pop() as string, text] as const)
      .filter(([name]) => name !== "vitest.config.ts"),
  );
const files: Record<string, Record<string, string>> = {
  jobs: packFiles(
    import.meta.glob<string>("../../../packs/jobs/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
};
const OURS = new Set(Object.keys(files));
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "jobs", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};
const staff = (user: ActingUser): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});
const run = <T = Record<string, unknown>>(name: string, input: unknown, user: ActingUser) =>
  invokeByName(name, input, staff(user)) as Promise<T>;
const refused = async (call: Promise<unknown>) => {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; details?: { code?: string } };
    return e.code === "extension_error" ? e.details?.code : e.code;
  }
  throw new Error("expected a refusal");
};

let admin: ActingUser;
let sam: ActingUser;
let dale: ActingUser;
let visitId: string;
let type: string;

/** A day some days on, as a UTC date: every visit here is booked in UTC. */
const dayOn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const DAY1 = dayOn(3);
const DAY2 = dayOn(4);
const DAY3 = dayOn(5);
const at = (date: string, time: string) => `${date}T${time}:00.000Z`;

async function crewMember(name: string): Promise<ActingUser> {
  const id = `usr_${unique("t")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${unique("crew")}@example.com`,
    now,
    now,
  );
  const user = { id, email: "", name, role: "member" } as ActingUser;
  await run("user.setPackRole", { id, role: "jobs.crew" }, admin);
  return user;
}

async function jobAt(title: string, street: string) {
  const customer = await run<{ id: string }>(
    "person.create",
    { givenName: "Pell", familyName: unique("Example") },
    admin,
  );
  return run<{ jobId: string; siteId: string | null }>(
    "x.jobs.enquire",
    { title, customerId: customer.id, site: { line1: street, suburb: "Tarrow Bend" } },
    admin,
  );
}

interface Times {
  crew: { staffId: string; name: string }[];
  others: {
    starts: string;
    ends: string;
    staff: string[];
    address: string | null;
    sameSite: boolean;
  }[];
  times: { starts: string; ends: string }[];
  notWorking?: { staffId: string; reason: string }[];
  next: string | null;
  travelGapMinutes: number;
}
const times = (date: string, user: ActingUser) =>
  run<Times>("x.jobs.moveTimes", { visitId, date }, user);
const starts = (answer: Times) => answer.times.map((t) => t.starts.slice(11, 16));

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, admin);
  await refreshSchemaRegistry(db.query);
  sam = await crewMember("Sam Example");
  dale = await crewMember("Dale Example");
  type = (
    await run<{ items: { id: string }[] }>(
      "record.list",
      { object: "jobs.visittype", limit: 1 },
      admin,
    )
  ).items[0]?.id as string;

  // The visit to move: 1:00 to 2:30 pm with Sam and Dale. Sam has 9:00 to 10:00 am at another site.
  const stairwell = await jobAt("Lights out in the stairwell", `${unique("")} Placeholder Parade`);
  const garage = await jobAt("Two power points in the garage", `${unique("")} Example Street`);
  visitId = (
    await run<{ visitId: string }>(
      "x.jobs.bookVisit",
      {
        jobId: stairwell.jobId,
        visitTypeId: type,
        starts: at(DAY1, "13:00"),
        ends: at(DAY1, "14:30"),
        zone: "UTC",
        crew: [{ staffId: sam.id, lead: true }, { staffId: dale.id }],
      },
      admin,
    )
  ).visitId;
  await run(
    "x.jobs.bookVisit",
    {
      jobId: garage.jobId,
      visitTypeId: type,
      starts: at(DAY1, "09:00"),
      ends: at(DAY1, "10:00"),
      zone: "UTC",
      crew: [{ staffId: sam.id }],
    },
    admin,
  );
  // Dale is away for the whole of the next day.
  await rawSql.run(
    "INSERT INTO core_staff_away (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'leave', ?, ?, 'UTC', ?, ?)",
    `saw_${unique("a")}`,
    dale.id,
    at(DAY2, "00:00"),
    at(DAY3, "00:00"),
    admin.id,
    new Date().toISOString(),
  );
}, 180_000);

describe("the times a visit can move to", () => {
  it("offers only times when everyone is free and clear of the travel gap", async () => {
    const answer = await times(DAY1, admin);
    expect(answer.travelGapMinutes).toBe(30);
    expect(answer.crew.map((c) => c.staffId).sort()).toEqual([sam.id, dale.id].sort());
    expect(answer.others).toHaveLength(1);
    expect(answer.others[0]).toMatchObject({
      starts: at(DAY1, "09:00"),
      ends: at(DAY1, "10:00"),
      staff: [sam.id],
      sameSite: false,
    });
    expect(answer.others[0]?.address).toContain("Tarrow Bend");
    // Nobody has usual hours: 7 am to 7 pm. 7:00 ends 30 minutes before Sam's 9:00; the next
    // that works starts 30 minutes after it ends. The time it is booked for is not offered.
    const offered = starts(answer);
    expect(offered.slice(0, 3)).toEqual(["07:00", "10:30", "11:00"]);
    expect(offered).not.toContain("13:00");
    expect(offered.at(-1)).toBe("17:30");
    expect(answer.notWorking).toEqual([]);
    expect(answer.next).toBeNull();
  });

  it("judges a time of the office's own: who would be in two places, and who is away", async () => {
    interface Judged {
      client: { as: string; name: string | null } | null;
      title: string | null;
      checked?: {
        clash: { staff: string[]; suburb: string | null; visitId: string | null }[];
        near: { staff: string[] }[];
        working: boolean;
        notWorking?: { staffId: string; reason: string }[];
      };
    }
    const judge = (date: string, time: string) =>
      run<Judged>("x.jobs.moveTimes", { visitId, date, check: at(date, time) }, admin);
    // 9:30 to 11:00 runs into Sam's 9:00 to 10:00 visit.
    const clash = await judge(DAY1, "09:30");
    expect(clash.checked?.clash).toHaveLength(1);
    expect(clash.checked?.clash[0]).toMatchObject({ staff: [sam.id], suburb: "Tarrow Bend" });
    expect(clash.checked?.clash[0]?.visitId).toBeTruthy();
    // Who is rung about the move is the job's customer.
    expect(clash.client).toMatchObject({ as: "customer" });
    expect(clash.title).toBeTruthy();
    // 7:30 to 9:00 ends as that visit starts: no clash, inside the travel gap.
    const near = await judge(DAY1, "07:30");
    expect(near.checked).toMatchObject({ clash: [], working: true });
    expect(near.checked?.near.map((n) => n.staff)).toEqual([[sam.id]]);
    // Dale is away the next day, told to someone who rosters.
    const away = await judge(DAY2, "10:00");
    expect(away.checked).toMatchObject({ clash: [], near: [], working: false });
    expect(away.checked?.notWorking).toEqual([{ staffId: dale.id, reason: "away" }]);
  });

  it("a tradie on the visit is offered the same times, and is never told who is away", async () => {
    expect(starts(await times(DAY1, sam))).toEqual(starts(await times(DAY1, admin)));
    const none = await times(DAY2, sam);
    expect(none.times).toEqual([]);
    expect(none.notWorking).toBeUndefined();
    expect(none.next).toBe(DAY3);
  });

  it("tells the office why a day has no time, and the next day that has one", async () => {
    const none = await times(DAY2, admin);
    expect(none.times).toEqual([]);
    expect(none.notWorking).toEqual([{ staffId: dale.id, reason: "away" }]);
    expect(none.next).toBe(DAY3);
  });

  it("someone who is not on the visit and does not roster is refused", async () => {
    const outsider = await crewMember("Oskar Example");
    expect(await refused(times(DAY1, outsider))).toBeTruthy();
  });

  it("a tradie is not answered about a day months ahead", async () => {
    expect(await refused(times(dayOn(120), sam))).toBeTruthy();
    expect((await times(dayOn(120), admin)).times.length).toBeGreaterThan(0);
  });

  it("a visit with nobody on it still moves, checked or not", async () => {
    const job = await jobAt("Check the smoke alarms", `${unique("")} Sample Road`);
    const empty = (
      await run<{ visitId: string }>(
        "x.jobs.bookVisit",
        {
          jobId: job.jobId,
          visitTypeId: type,
          starts: at(DAY3, "09:00"),
          ends: at(DAY3, "10:00"),
          zone: "UTC",
        },
        admin,
      )
    ).visitId;
    const offered = await run<Times>("x.jobs.moveTimes", { visitId: empty, date: DAY3 }, admin);
    expect(offered.crew).toEqual([]);
    expect(offered.times.length).toBeGreaterThan(0);
    const moved = await run<{ starts: string }>(
      "x.jobs.moveVisit",
      { visitId: empty, starts: at(DAY3, "11:00"), onlyIfClear: true },
      admin,
    );
    expect(moved.starts).toBe(at(DAY3, "11:00"));
  });

  it("moveVisit with onlyIfClear refuses the travel gap and leave, naming each; without it the office moves anyway", async () => {
    const move = (startsAt: string, onlyIfClear?: boolean) =>
      run<{ warnings: { code: string; account: string | null }[] }>(
        "x.jobs.moveVisit",
        { visitId, starts: startsAt, ...(onlyIfClear ? { onlyIfClear } : {}) },
        admin,
      );
    const why = async (call: Promise<unknown>) => {
      try {
        await call;
      } catch (error) {
        const e = error as {
          details?: { details?: { rule?: string; cautions?: { code: string }[] } };
        };
        return e.details?.details;
      }
      throw new Error("expected a refusal");
    };
    // 7:30 to 9:00 ends as Sam's other visit starts, at another site.
    const gap = await why(move(at(DAY1, "07:30"), true));
    expect(gap?.rule).toBe("move_not_clear");
    expect(gap?.cautions?.map((c) => c.code)).toEqual(["travel_gap"]);
    // Dale is away the next day.
    const away = await why(move(at(DAY2, "10:00"), true));
    expect(away?.cautions?.map((c) => c.code)).toEqual(["away"]);
    // Nobody is ever in two places at once, asked nicely or not.
    expect(await refused(move(at(DAY1, "09:30")))).toBe("conflict");
    // The office moves it anyway, and is told what it went against.
    const moved = await move(at(DAY1, "07:30"));
    expect(moved.warnings.map((w) => w.code)).toContain("travel_gap");
    // A time that works moves with nothing said.
    const clear = await move(at(DAY1, "11:00"), true);
    expect(clear.warnings).toEqual([]);
  });
  it("a moved visit keeps who moved it and from when; a tradie cannot move one", async () => {
    // The visit was last left at 11:00 by the office.
    await run(
      "x.jobs.moveVisit",
      { visitId, starts: at(DAY1, "13:00"), reason: "The tenant is out" },
      admin,
    );
    const visit = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: "jobs.visit", id: visitId },
      admin,
    );
    expect(visit.values).toMatchObject({
      movedVia: "office",
      movedBy: admin.id,
      movedReason: "The tenant is out",
    });
    expect(new Date(String(visit.values.movedFromStarts)).toISOString()).toBe(at(DAY1, "11:00"));
    expect(new Date(String(visit.values.movedAt)).getTime()).toBeGreaterThan(Date.now() - 60_000);
    // Moving is the office's: the crew's role holds no permission for it.
    expect(
      await refused(run("x.jobs.moveVisit", { visitId, starts: at(DAY1, "15:00") }, sam)),
    ).toBe("forbidden");
  });
  it("a tradie moves their own visit only to an offered time, and the visit says who moved it", async () => {
    const mine = (startsAt: string, user = sam) =>
      run<{ starts: string; ends: string }>(
        "x.jobs.moveMyVisit",
        { visitId, starts: startsAt },
        user,
      );
    const why = async (call: Promise<unknown>) => {
      try {
        await call;
      } catch (error) {
        const e = error as { details?: { details?: { rule?: string } } };
        return e.details?.details?.rule;
      }
      throw new Error("expected a refusal");
    };
    // The visit was last left at 13:00 by the office.
    // No way past the travel gap, someone away, or two places at once; never a time gone by.
    expect(await why(mine(at(DAY1, "07:30")))).toBe("move_not_offered");
    expect(await why(mine(at(DAY2, "10:00")))).toBe("move_not_offered");
    expect(await why(mine(at(DAY1, "09:30")))).toBe("move_not_offered");
    expect(await why(mine(new Date(Date.now() - 3_600_000).toISOString()))).toBe(
      "move_not_offered",
    );
    expect(await why(mine(at(dayOn(40), "10:00")))).toBe("move_not_offered");
    // Someone who is not on the visit does not find it.
    const outsider = await crewMember("Oskar Example");
    expect(await refused(mine(at(DAY1, "11:00"), outsider))).toBe("not_found");
    // The business's own travel gap holds for a tradie: with 90 minutes, an hour after Sam's
    // other visit is too close, and moveTimes no longer offers it.
    const gap = (minutes: number | null) =>
      run(
        "extensionSettings.update",
        { extension: "jobs", values: { travelGapMinutes: minutes } },
        admin,
      );
    await gap(90);
    expect(starts(await times(DAY1, sam))).not.toContain("11:00");
    expect(await why(mine(at(DAY1, "11:00")))).toBe("move_not_offered");
    await gap(null);
    // A time moveTimes offers: the visit moves, its length kept, and says who moved it.
    const offered = starts(await times(DAY1, sam));
    expect(offered).toContain("11:00");
    const moved = await mine(at(DAY1, "11:00"));
    expect(moved).toMatchObject({ starts: at(DAY1, "11:00"), ends: at(DAY1, "12:30") });
    const visit = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: "jobs.visit", id: visitId },
      admin,
    );
    expect(visit.values).toMatchObject({
      movedVia: "phone",
      movedBy: sam.id,
      movedByName: "Sam Example",
    });
    expect(new Date(String(visit.values.movedFromStarts)).toISOString()).toBe(at(DAY1, "13:00"));
    // The other tradie on it moved with it: their day shows the new time.
    const day = await run<{ visits: { id: string; starts: string }[] }>(
      "x.jobs.myVisits",
      { days: 7 },
      dale,
    );
    expect(new Date(String(day.visits.find((v) => v.id === visitId)?.starts)).toISOString()).toBe(
      at(DAY1, "11:00"),
    );
    // The crew's own writes are still refused: only the tool moves a time.
    expect(
      await refused(
        run(
          "record.update",
          { object: "jobs.visit", id: visitId, values: { starts: at(DAY1, "14:00") } },
          sam,
        ),
      ),
    ).toBe("forbidden");
    // Once the visit has started it no longer moves from the phone.
    await run("x.jobs.markOnTheWay", { visitId }, sam);
    expect(await why(mine(at(DAY1, "14:00")))).toBe("visit_not_booked");
  });
});
