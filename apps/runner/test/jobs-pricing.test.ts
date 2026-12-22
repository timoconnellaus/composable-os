// Stage 104 step 2 (ADR 1383): the three ways a job is priced, and urgent, in the real host with
// the Jobs pack's tools run in the sandbox and real Postgres.
//
// What it shows: an enquiry for a type of work takes that type's way to price and the billing
// basis that goes with it; the pack's tools write the fields a record write may not; the call-out
// comes from the business's saved settings and bills as labour on the job; a fixed price comes
// from the price list; only an account that sees prices writes or reads the money; the way is
// held once the customer has accepted; an urgent job reaches the office's summary.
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

const JOB = "jobs.job";
const LINE = "jobs.line";
const TYPE = "jobs.visittype";
const PRICE = "jobs.price";

let admin: ActingUser;
let member: ActingUser;
let pricer: ActingUser;
let fault: string;
let fan: string;
let board: string;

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

/** What a call was refused with: its code, and the rule a tool named. */
async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    const inner = (e.details?.details ?? e.details) as Record<string, unknown> | undefined;
    const code = e.code === "extension_error" ? String(e.details?.code) : e.code;
    return { code, message: e.message ?? "", rule: inner?.rule };
  }
  throw new Error("expected a refusal");
}

type Rec = { id: string; values: Record<string, unknown> };
const get = (object: string, id: string) => run<Rec>("record.get", { object, id }, staff(admin));
const make = async (object: string, values: Record<string, unknown>) =>
  (await run<Rec>("record.create", { object, values }, staff(admin))).id;
const enquire = (title: string, extra: Record<string, unknown> = {}) =>
  run<{ jobId: string }>("x.jobs.enquire", { title, ...extra }, staff(member));

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  member = await createMember();
  const id = `usr_${unique("j")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    "Pat Prices",
    `${unique("j")}@example.com`,
    now,
    now,
  );
  pricer = { id, email: "", name: "Pat Prices", role: "member" } as ActingUser;
  await run("user.setPermissions", { id: pricer.id, permissions: ["jobs:prices"] }, staff(admin));
  fault = await make(TYPE, { name: unique("Fault finding "), pricing: "callout" });
  fan = await make(TYPE, { name: unique("Ceiling fan "), pricing: "fixed" });
  board = await make(TYPE, { name: unique("Switchboard "), pricing: "quote" });
  await make(PRICE, { name: "Ceiling fan install", visitType: fan, amount: 285 });
  await run(
    "extensionSettings.update",
    {
      extension: "jobs",
      values: {
        callOutFee: 120,
        callOutIncludesMinutes: 60,
        afterHours: true,
        afterHoursCallOutFee: 220,
      },
    },
    staff(admin),
  );
}, 240_000);

describe("the ways to price a job, in the host (stage 104 step 2)", () => {
  it("an enquiry takes its type of work's way and the billing that goes with it", async () => {
    const job = await enquire("No hot water", { workTypeId: fault, urgent: true });
    expect((await get(JOB, job.jobId)).values).toMatchObject({
      pricing: "callout",
      billing: "time_and_materials",
      workType: fault,
      urgent: true,
    });
    const summary = await run("x.jobs.jobSummary", { jobId: job.jobId }, staff(member));
    expect(summary).toMatchObject({ pricing: "callout", urgent: true, outOfHours: false });
    // A plain enquiry is as it was: fixed, with no way to price and not urgent.
    const plain = await enquire("Website");
    const values = (await get(JOB, plain.jobId)).values;
    expect(values.billing).toBe("fixed");
    expect(values.pricing ?? null).toBeNull();
    expect(values.urgent ?? false).toBe(false);
  });

  it("the way to price is the tools' to write, never a record write's", async () => {
    const job = await enquire("Fan", { workTypeId: fan });
    const refused = await refusal(
      run(
        "record.update",
        { object: JOB, id: job.jobId, values: { pricing: "callout" } },
        staff(admin),
      ),
    );
    expect(refused.code, refused.message).not.toBe(undefined);
    expect((await get(JOB, job.jobId)).values.pricing).toBe("fixed");
    // Urgent is the office's to set on the job itself.
    await run(
      "record.update",
      { object: JOB, id: job.jobId, values: { urgent: true } },
      staff(member),
    );
    expect((await get(JOB, job.jobId)).values.urgent).toBe(true);
  });

  it("the call-out comes from the saved settings, once, and bills as the job's labour", async () => {
    const job = await enquire("Tripping circuit", { workTypeId: fault });
    // An account that does not see prices neither writes nor reads the money.
    expect((await refusal(run("x.jobs.priceJob", { jobId: job.jobId }, staff(member)))).code).toBe(
      "forbidden",
    );
    expect((await refusal(run("x.jobs.jobPrice", { jobId: job.jobId }, staff(member)))).code).toBe(
      "forbidden",
    );
    const priced = await run<{ lineId: string }>(
      "x.jobs.priceJob",
      { jobId: job.jobId },
      staff(pricer),
    );
    expect(priced).toMatchObject({
      pricing: "callout",
      existing: false,
      amount: 12000,
      includesMinutes: 60,
      outOfHours: false,
    });
    expect((await get(LINE, priced.lineId)).values).toMatchObject({
      kind: "labour",
      description: "Call-out. Includes the first hour for each tradie",
      state: "draft",
      itemCode: "call-out",
    });
    const again = await run("x.jobs.priceJob", { jobId: job.jobId }, staff(pricer));
    expect(again).toMatchObject({ lineId: priced.lineId, existing: true });
    await run("x.jobs.approveLine", { lineId: priced.lineId }, staff(pricer));
    const price = await run("x.jobs.jobPrice", { jobId: job.jobId }, staff(pricer));
    expect(price).toMatchObject({
      billing: "time_and_materials",
      callOut: { fee: 12000, includesMinutes: 60, lineId: priced.lineId },
      agreed: 12000,
      draft: 0,
      total: 12000,
    });
    const owed = await run<{ total: number }>(
      "x.jobs.unbilled",
      { jobId: job.jobId },
      staff(pricer),
    );
    expect(owed.total).toBe(12000);
  });

  it("a job out of hours takes the out-of-hours call-out", async () => {
    const job = await enquire("Burst pipe", { workTypeId: fault, outOfHours: true });
    const priced = await run("x.jobs.priceJob", { jobId: job.jobId }, staff(pricer));
    expect(priced).toMatchObject({ amount: 22000, outOfHours: true });
  });

  it("a fixed price comes from the price list; a quoted job gets no line", async () => {
    const job = await enquire("Fan in the lounge", { workTypeId: fan });
    const priced = await run<{ lineId: string }>(
      "x.jobs.priceJob",
      { jobId: job.jobId },
      staff(pricer),
    );
    expect(priced).toMatchObject({ pricing: "fixed", amount: 28500 });
    expect((await get(LINE, priced.lineId)).values).toMatchObject({
      kind: "estimate",
      state: "draft",
      itemCode: "fixed-price",
    });
    const quoted = await enquire("New switchboard", { workTypeId: board });
    expect(await run("x.jobs.priceJob", { jobId: quoted.jobId }, staff(pricer))).toMatchObject({
      pricing: "quote",
      lineId: null,
      amount: null,
    });
    // The office changes the way on one job; with no price in the list, one is asked for.
    await run("x.jobs.setPricing", { jobId: quoted.jobId, pricing: "fixed" }, staff(member));
    const needed = await refusal(run("x.jobs.priceJob", { jobId: quoted.jobId }, staff(pricer)));
    expect(needed.rule, needed.message).toBe("fixed_price_needed");
    expect(
      await run("x.jobs.priceJob", { jobId: quoted.jobId, amount: 1840 }, staff(pricer)),
    ).toMatchObject({ amount: 184000, existing: false });
  });

  it("the way is held once the customer has accepted the job", async () => {
    const job = await enquire("Fan in the hall", { workTypeId: fan });
    const priced = await run<{ lineId: string }>(
      "x.jobs.priceJob",
      { jobId: job.jobId },
      staff(pricer),
    );
    await run(
      "x.jobs.recordAcceptance",
      { jobId: job.jobId, how: "On the phone", estimateLines: [priced.lineId] },
      staff(member),
    );
    const held = await refusal(
      run("x.jobs.setPricing", { jobId: job.jobId, pricing: "callout" }, staff(member)),
    );
    expect(held.rule, held.message).toBe("accepted");
    expect((await get(JOB, job.jobId)).values).toMatchObject({
      pricing: "fixed",
      billing: "fixed",
    });
    const owed = await run<{ total: number }>(
      "x.jobs.unbilled",
      { jobId: job.jobId },
      staff(pricer),
    );
    expect(owed.total).toBe(28500);
  });
});
