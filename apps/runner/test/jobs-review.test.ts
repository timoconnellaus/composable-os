// A review of the Jobs pack (packs/jobs) in the real host, with real Postgres: what the pack's own
// tests, on the SDK's in-memory host, cannot show, because that host takes any page size.
//
// visitsToArrange asked the host for more records in one call than the host answers (200,
// LIST_MAX_LIMIT), so every call was refused and the office never saw what was still to book.
// And a booking whose crew the host refuses for a reason that is no clash left its visit booked
// with nobody on it. The host itself takes a visit that ends before it starts and a crew place on
// a cancelled visit, so the tools refuse both.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, unique } from "./helpers.ts";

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

/** The extension host of a deployment whose product lists Jobs. */
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "jobs"),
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

let admin: ActingUser;
let member: ActingUser;
let customer: string;
let visitType: string;

const staff = (user: ActingUser): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

const DAY = 86_400_000;
/** An instant `days` from now at `hour` UTC. */
const at = (days: number, hour: number) => {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

const newJob = (title: string) =>
  run<{ jobId: string }>(
    "x.jobs.enquire",
    {
      title,
      customerId: customer,
      site: { line1: `${unique("")} Example St`, suburb: "Newtown", postcode: "2042" },
    },
    staff(member),
  );

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  member = await createMember();
  customer = (
    await run<{ id: string }>(
      "person.create",
      { givenName: "Casey", familyName: unique("Customer") },
      staff(admin),
    )
  ).id;
  visitType = String(
    (
      await rawSql.first<{
        id: string;
      }>("SELECT id FROM rec_x_jobs_visittype WHERE name = 'Electrical'")
    )?.id,
  );
}, 180_000);

describe("what the office still has to book (visitsToArrange)", () => {
  it("answers in the real host: a job with no visit to arrange, a visit with nobody on it to move", async () => {
    const waiting = await newJob("Nothing booked");
    const unstaffed = await newJob("Nobody on it");
    const visit = await run<{ visitId: string }>(
      "x.jobs.bookVisit",
      {
        jobId: unstaffed.jobId,
        visitTypeId: visitType,
        starts: at(3, 1),
        ends: at(3, 3),
      },
      staff(member),
    );
    const out = await run<{
      toMove: { visitId: string; jobId: string | null }[];
      toArrange: { jobId: string }[];
      truncated: boolean;
    }>("x.jobs.visitsToArrange", {}, staff(member));
    expect(out.toArrange.map((j) => j.jobId)).toContain(waiting.jobId);
    expect(out.toArrange.map((j) => j.jobId)).not.toContain(unstaffed.jobId);
    expect(out.toMove).toContainEqual(
      expect.objectContaining({ visitId: visit.visitId, jobId: unstaffed.jobId }),
    );
    expect(out.truncated).toBe(false);
  });
});

describe("a booking the host refuses", () => {
  it("books nothing when a crew member is nobody the host knows", async () => {
    const job = await newJob("Crew refused");
    await expect(
      run(
        "x.jobs.bookVisit",
        {
          jobId: job.jobId,
          visitTypeId: visitType,
          starts: at(5, 1),
          ends: at(5, 3),
          crew: [{ staffId: "usr_nobody_here" }],
        },
        staff(member),
      ),
    ).rejects.toBeTruthy();
    const left = await rawSql.all<{ state: string }>(
      "SELECT state FROM rec_x_jobs_visit WHERE job = ? AND state <> 'cancelled'",
      job.jobId,
    );
    expect(left).toEqual([]);
  });
});

describe("what the host takes and the tools refuse", () => {
  it("a visit is not booked or moved to end before it starts", async () => {
    const job = await newJob("Reversed times");
    const reversed = { starts: at(7, 3), ends: at(7, 1) };
    await expect(
      run(
        "x.jobs.bookVisit",
        { jobId: job.jobId, visitTypeId: visitType, ...reversed },
        staff(member),
      ),
    ).rejects.toBeTruthy();
    const visit = await run<{ visitId: string }>(
      "x.jobs.bookVisit",
      { jobId: job.jobId, visitTypeId: visitType, starts: at(7, 1), ends: at(7, 3) },
      staff(member),
    );
    await expect(
      run("x.jobs.moveVisit", { visitId: visit.visitId, ...reversed }, staff(member)),
    ).rejects.toBeTruthy();
    const kept = await rawSql.all<{ starts: string; ends: string }>(
      "SELECT starts, ends FROM rec_x_jobs_visit WHERE job = ?",
      job.jobId,
    );
    expect(kept).toHaveLength(1);
    expect(Date.parse(String(kept[0]?.ends))).toBeGreaterThan(Date.parse(String(kept[0]?.starts)));
  });

  it("nobody is put on a cancelled visit: no live place, and their time stays free", async () => {
    const job = await newJob("Cancelled visit");
    const times = { starts: at(8, 1), ends: at(8, 3) };
    const off = await run<{ visitId: string }>(
      "x.jobs.bookVisit",
      { jobId: job.jobId, visitTypeId: visitType, ...times },
      staff(member),
    );
    await run("x.jobs.cancelVisit", { visitId: off.visitId }, staff(member));
    await expect(
      run("x.jobs.assignCrew", { visitId: off.visitId, staffId: member.id }, staff(member)),
    ).rejects.toBeTruthy();
    const places = await rawSql.all(
      "SELECT id FROM rec_x_jobs_assignment WHERE visit = ?",
      off.visitId,
    );
    expect(places).toEqual([]);
    // The same person at the same time on a live visit: free.
    const live = await run<{ crew: { staff: string }[] }>(
      "x.jobs.bookVisit",
      {
        jobId: job.jobId,
        visitTypeId: visitType,
        ...times,
        crew: [{ staffId: member.id }],
      },
      staff(member),
    );
    expect(live.crew.map((c) => c.staff)).toEqual([member.id]);
  });

  it("a second, different correction of one draft is refused; the first stands", async () => {
    const job = await newJob("Stale correction");
    const line = await run<{ lineId: string }>(
      "x.jobs.addLine",
      { jobId: job.jobId, kind: "estimate", description: "Work", quantity: 1, unitPrice: 100 },
      staff(admin),
    );
    const first = await run<{ id: string; unitPrice: number }>(
      "x.jobs.editLine",
      { lineId: line.lineId, unitPrice: 110 },
      staff(admin),
    );
    await expect(
      run("x.jobs.editLine", { lineId: line.lineId, unitPrice: 120 }, staff(admin)),
    ).rejects.toBeTruthy();
    const again = await run<{ id: string; unitPrice: number }>(
      "x.jobs.editLine",
      { lineId: line.lineId, unitPrice: 110 },
      staff(admin),
    );
    expect(again).toMatchObject({ id: first.id, unitPrice: 110 });
  });
});
