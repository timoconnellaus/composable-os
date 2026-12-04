// Stage 58 step 7: the Jobs seam where Rostering is installed. The test pack (a job on stages, a
// visit, a staffed crew place counting to the visit's job) records through its own tools as
// Rostering's `recordsTime` says; Rostering's tools record as before; the rosterers approve every
// entry and a holder of the job's readers permission who does not roster cannot.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal } from "./helpers.ts";
import {
  extensionAccount,
  grant,
  install,
  jobObjects,
  jobTools,
  NOW,
  toolRun,
  utc,
} from "./staffing-time-jobs-fixture.ts";

const ext = extId("strjob");
const roster = extId("strros");
const JOB = `${ext}.job`;

let admin: ActingUser;
let extUser: ActingUser;
let reader: ActingUser;
let rosterer: ActingUser;
let open: string;

type Answer = { id: string; entry: { id: string; state: string; against: unknown } };
const time = <T = Answer>(name: string, input: unknown, user: ActingUser, pack = ext) =>
  invokeByName(`staffing.time.${name}`, input, toolRun(pack, extUser, user, NOW)) as Promise<T>;

async function create(object: string, values: Record<string, unknown>) {
  return (
    (await invokeByName("record.create", { object, values }, context(admin))) as { id: string }
  ).id;
}
async function setRecording(on: boolean) {
  await env.DB.prepare("UPDATE core_extension_settings SET value = ? WHERE extension_id = ?")
    .bind(JSON.stringify({ recordsTime: on }), roster)
    .run();
}
const enter = (who: ActingUser, against: unknown, day: string, pack = ext) =>
  time("enter", { startsAt: `${day}T09:00`, endsAt: `${day}T10:00`, against }, who, pack);

beforeAll(async () => {
  admin = await createUser("admin");
  extUser = await extensionAccount();
  reader = await createUser("member");
  rosterer = await createUser("member");
  await utc(admin);
  await reconcile(manifest(ext, { objects: jobObjects(ext), tools: jobTools(ext) } as never));
  await install(ext, { grantable: [`${ext}:manage`], restricted: [`${ext}:manage`] }, admin);
  await install(
    roster,
    {
      grantable: [`${roster}:manage`],
      restricted: [`${roster}:manage`],
      settings: {
        recordsTime: { type: "boolean", label: "Staff record their time", default: false },
      },
      staffing: { rosters: `${roster}:manage`, settings: { recordsTime: "recordsTime" } },
    },
    admin,
  );
  await env.DB.prepare(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?)",
  )
    .bind(roster, JSON.stringify({ recordsTime: true }), NOW, admin.id)
    .run();
  await grant(reader, [`${ext}:manage`]);
  await grant(rosterer, [`${roster}:manage`]);
  open = await create(`${ext}.step`, { name: "Booked", type: "open", position: 1 });
}, 60_000);

describe("with Rostering installed", () => {
  it("its recordsTime switches the pack's recording; other work is recorded", async () => {
    const who = await createUser("member");
    const j = await create(JOB, { title: "Kitchen", step: open });
    await setRecording(false);
    try {
      expect(await refusal(enter(who, { object: JOB, id: j }, "2026-06-09"))).toMatchObject({
        details: { rule: "time_not_recorded" },
      });
    } finally {
      await setRecording(true);
    }
    expect((await enter(who, { object: JOB, id: j }, "2026-06-09")).entry.state).toBe("waiting");
    expect((await enter(who, null, "2026-06-08")).entry.against).toBeNull();
  });

  it("Rostering's tools record against the pack's job and other work, as before", async () => {
    const who = await createUser("member");
    const j = await create(JOB, { title: "Deck", step: open });
    expect((await enter(who, { object: JOB, id: j }, "2026-06-09", roster)).entry.state).toBe(
      "waiting",
    );
    expect((await enter(who, null, "2026-06-08", roster)).entry.against).toBeNull();
  });

  it("a readers holder who does not roster cannot approve; a rosterer can", async () => {
    const who = await createUser("member");
    const j = await create(JOB, { title: "Fence", step: open });
    const e = await enter(who, { object: JOB, id: j }, "2026-06-09");
    expect(await refusal(time("approve", { ids: [e.id] }, reader))).toMatchObject({
      code: "forbidden",
      details: { rule: "rostering" },
    });
    expect(await refusal(time("approve", { ids: [e.id] }, reader, roster))).toMatchObject({
      code: "forbidden",
    });
    const done = await time<{ approved: { state: string }[] }>(
      "approve",
      { ids: [e.id] },
      rosterer,
      roster,
    );
    expect(done.approved[0]?.state).toBe("approved");
  });

  it("readers still read the job's time", async () => {
    const who = await createUser("member");
    const j = await create(JOB, { title: "Roof", step: open });
    const e = await enter(who, { object: JOB, id: j }, "2026-06-09");
    await time("approve", { ids: [e.id] }, rosterer, roster);
    const read = await time<{ approvedMinutes: number }>(
      "forRecord",
      { object: JOB, id: j },
      reader,
    );
    expect(read.approvedMinutes).toBe(60);
  });
});
