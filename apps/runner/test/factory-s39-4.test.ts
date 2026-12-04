// Stage 39 step 4 (docs/stages/39-jobs.md, "Step 4: acceptance of a record"): the Jobs pack's
// hand-over tools and the office's record on the customer's word, in the real host with real D1.
// The page itself (opening the URL, approving, declining, signing off) is the e2e scenario's.
// All names and text here are fixture text.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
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
const VARIATION = "jobs.variation";
const DESK = {
  secret: "fixture-handover-secret-fixture-handover-secret",
  origin: "https://desk.jobs.example.test",
};
const MINUTE = 60_000;

let admin: ActingUser;
let member: ActingUser;
let pricer: ActingUser;
let crew: ActingUser;
let otherCrew: ActingUser;
let visitType: string;

const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext =>
  ({
    actor: "human",
    user,
    origin: { surface: "ui" },
    db,
    extensionHost: shippedHost,
    desk: DESK,
    ...extra,
  }) as InvocationContext;
const assistant = (user: ActingUser) =>
  staff(user, { actor: "assistant", origin: { surface: "assistant", sessionId: unique("s") } });
/** A deployment with no desk hostname. */
const noDesk = (user: ActingUser) => staff(user, { desk: undefined });

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

/** What a call was refused with: its code (a host code a tool let escape, unwrapped). */
async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    const inner = e.details?.code as string | undefined;
    const code = e.code === "extension_error" ? String(inner) : e.code;
    return { code, inner, message: e.message ?? "", all: JSON.stringify(e.details ?? {}) };
  }
  throw new Error("expected a refusal");
}

/** A refusal's code wherever the tool put it: its own, or the host's it carried. */
const codeOf = (r: { code?: string; inner?: string; all: string }, code: string) =>
  r.code === code || r.inner === code || r.all.includes(`"${code}"`);

async function staffAccount(name: string) {
  const id = `usr_${unique("h")}`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, 1, ?, ?, 'member')",
  )
    .bind(id, name, `${unique("h")}@example.com`, now, now)
    .run();
  return { id, email: "", name, role: "member" } as ActingUser;
}

type Rec = { id: string; values: Record<string, unknown> };
const get = (object: string, id: string) => run<Rec>("record.get", { object, id }, staff(admin));

/** A customer with an email address, or none. */
async function customer(email: string | null = `${unique("casey")}@example.com`) {
  const made = await run<{ id: string }>(
    "person.create",
    {
      givenName: "Casey",
      familyName: unique("Customer"),
      ...(email ? { emails: [{ email }] } : {}),
    },
    staff(admin),
  );
  return { id: made.id, email };
}

async function newJob(customerId: string, billing: "fixed" | "time_and_materials" = "fixed") {
  return run<{ jobId: string }>(
    "x.jobs.enquire",
    {
      title: unique("Rewire the kitchen "),
      customerId,
      billing,
      site: { line1: `${unique("")} Example St`, suburb: "Newtown", postcode: "2042" },
    },
    staff(member),
  );
}

/** A proposed variation; its lines priced by the pricer unless `priced` is false. */
async function newVariation(jobId: string, priced = true) {
  const v = await run<{ variationId: string; lineIds: string[] }>(
    "x.jobs.proposeVariation",
    {
      jobId,
      title: unique("Extra power point "),
      why: "Customer asked on site",
      askedBy: "customer",
      lines: [
        { description: "Double power point", quantity: 2 },
        { description: "Cable run", quantity: 5, unit: "m" },
      ],
    },
    staff(member),
  );
  if (!priced) return { ...v, title: String((await get(VARIATION, v.variationId)).values.title) };
  const lineIds: string[] = [];
  for (const [i, lineId] of v.lineIds.entries()) {
    const p = await run<{ id: string }>(
      "x.jobs.editLine",
      { lineId, unitPrice: i === 0 ? 85 : 12 },
      staff(pricer),
    );
    lineIds.push(p.id);
  }
  return {
    variationId: v.variationId,
    lineIds,
    title: String((await get(VARIATION, v.variationId)).values.title),
  };
}

/** A published document attached at a Jobs point (`variation` or `signoff`). */
async function attachWording(point: "variation" | "signoff") {
  const call = (name: string, input: unknown) => run(name, input, staff(admin));
  const { id } = (await call("agreement.create", {
    title: unique(`Fixture ${point} wording `),
    kind: "terms",
  })) as { id: string };
  const saved = (await call("agreement.draft.save", {
    id,
    body: {
      blocks: [{ type: "paragraph", content: [{ type: "text", text: "Fixture wording." }] }],
    },
    tickLabel: "I agree to this fixture",
    how: "typed",
  })) as { hash: string; rev: number };
  await call("agreement.publish", {
    documentId: id,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  await call("agreement.attach", { documentId: id, points: [point] });
}

/** The URL a start answered, and when it ends, whatever the answer's field names. */
function handoverOf(answer: Record<string, unknown>) {
  const strings = Object.values(answer).filter((v): v is string => typeof v === "string");
  const url = strings.find((s) => s.startsWith("http"));
  const ends = strings.find((s) => /^\d{4}-\d\d-\d\dT/.test(s));
  return { url, ends: ends ? Date.parse(ends) : Number.NaN };
}

/** Every row of the agreement and acceptance tables naming `id`, and the rows naming those. */
async function acceptanceRows(id: string) {
  const { results: tables } = await env.DB.prepare(
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name LIKE 'core_%' AND (name LIKE '%accept%' OR name LIKE '%agreement%' OR name LIKE '%handover%')",
  ).all<{ name: string }>();
  const all: { table: string; row: Record<string, unknown> }[] = [];
  for (const { name } of tables) {
    const { results } = await env.DB.prepare(`SELECT * FROM "${name}"`).all<
      Record<string, unknown>
    >();
    for (const row of results) all.push({ table: name, row });
  }
  const first = all.filter((r) => JSON.stringify(r.row).includes(id));
  const ids = first.map((r) => String(r.row.id ?? "")).filter((x) => x.length > 4);
  const second = all.filter(
    (r) => !first.includes(r) && ids.some((x) => JSON.stringify(r.row).includes(x)),
  );
  return [...first, ...second];
}

/** Rows anywhere in core_* naming `text`, as strings (to see what a step added). */
async function coreRowsNaming(text: string) {
  const { results: tables } = await env.DB.prepare(
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name LIKE 'core_%'",
  ).all<{ name: string }>();
  const out = new Set<string>();
  for (const { name } of tables) {
    const { results } = await env.DB.prepare(`SELECT * FROM "${name}"`).all<
      Record<string, unknown>
    >();
    for (const row of results) {
      const s = JSON.stringify(row);
      if (s.includes(text)) out.add(`${name}:${s}`);
    }
  }
  return out;
}

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  member = await createMember();
  pricer = await staffAccount("Pat Prices");
  await run("user.setPermissions", { id: pricer.id, permissions: ["jobs:prices"] }, staff(admin));
  crew = await staffAccount("Ari Crew");
  otherCrew = await staffAccount("Bo Crew");
  for (const c of [crew, otherCrew]) {
    await run("user.setPackRole", { id: c.id, role: "jobs.crew" }, staff(admin));
  }
  visitType = String(
    (
      await env.DB.prepare("SELECT id FROM rec_x_jobs_visittype WHERE name = 'Electrical'").first<{
        id: string;
      }>()
    )?.id,
  );
}, 180_000);

// In order: the wording is attached part way through, as a business would.
describe("stage 39 step 4: acceptance of a record (the hand-over tools, the office)", () => {
  it("1. given no wording at the variation point, when the crew starts an approval, then it is refused no_wording; the office can still record the customer's word", async () => {
    const c = await customer();
    const job = await newJob(c.id);
    const v = await newVariation(job.jobId);
    const refused = await refusal(
      run(
        "x.jobs.startApproval",
        { variationId: v.variationId, customerPresent: true },
        staff(member),
      ),
    );
    expect(codeOf(refused, "no_wording"), JSON.stringify(refused)).toBe(true);
    expect(refused.all + refused.message).toContain("variation");
    expect((await get(VARIATION, v.variationId)).values.state).toBe("proposed");
    // The office, on the customer's word, needs no wording.
    await run(
      "x.jobs.approveVariation",
      { variationId: v.variationId, note: "Customer said yes on the phone" },
      staff(member),
    );
    expect((await get(VARIATION, v.variationId)).values).toMatchObject({
      state: "approved",
      decidedBy: "office",
    });
  });

  it("2. given wording attached at variation, when the crew starts an approval with the customer present, then it answers a one-time URL at /accept on the desk origin ending 15 minutes on", async () => {
    await attachWording("variation");
    const c = await customer();
    const job = await newJob(c.id);
    const v = await newVariation(job.jobId);
    const before = Date.now();
    const answer = await run<Record<string, unknown>>(
      "x.jobs.startApproval",
      { variationId: v.variationId, customerPresent: true },
      staff(member),
    );
    const { url, ends } = handoverOf(answer);
    expect(url, JSON.stringify(answer)).toBeDefined();
    const parsed = new URL(String(url));
    expect(parsed.origin).toBe(DESK.origin);
    expect(parsed.pathname.replace(/\/+$/, "").startsWith("/accept")).toBe(true);
    expect(ends).toBeGreaterThanOrEqual(before + 14 * MINUTE);
    expect(ends).toBeLessThanOrEqual(Date.now() + 15 * MINUTE + 5_000);
    // Starting does not decide anything.
    expect((await get(VARIATION, v.variationId)).values.state).toBe("proposed");
    // A second start answers a different URL (the earlier one ends: the e2e opens it).
    const again = handoverOf(
      await run<Record<string, unknown>>(
        "x.jobs.startApproval",
        { variationId: v.variationId, customerPresent: true },
        staff(member),
      ),
    );
    expect(again.url).not.toBe(url);
  });

  it("3. given a fixed-price job with an unpriced variation line, when an approval is started, then it is refused not_priced naming the line; on a time and materials job it starts", async () => {
    const c = await customer();
    const fixed = await newJob(c.id, "fixed");
    const v = await newVariation(fixed.jobId, false);
    const refused = await refusal(
      run(
        "x.jobs.startApproval",
        { variationId: v.variationId, customerPresent: true },
        staff(member),
      ),
    );
    expect(codeOf(refused, "not_priced"), JSON.stringify(refused)).toBe(true);
    expect(refused.all + refused.message).toContain(String(v.lineIds[0]));
    const tm = await newJob(c.id, "time_and_materials");
    const w = await newVariation(tm.jobId, false);
    const answer = await run<Record<string, unknown>>(
      "x.jobs.startApproval",
      { variationId: w.variationId, customerPresent: true },
      staff(member),
    );
    expect(handoverOf(answer).url).toMatch(new RegExp(`^${DESK.origin}/accept`));
  });

  it("4. given the crew has not confirmed the customer is present, when it starts an approval, then it is refused customer_only", async () => {
    const c = await customer();
    const job = await newJob(c.id);
    const v = await newVariation(job.jobId);
    for (const input of [
      { variationId: v.variationId },
      { variationId: v.variationId, customerPresent: false },
    ]) {
      const refused = await refusal(run("x.jobs.startApproval", input, staff(member)));
      expect(codeOf(refused, "customer_only"), JSON.stringify(refused)).toBe(true);
    }
    // And with it confirmed, it starts.
    const answer = await run<Record<string, unknown>>(
      "x.jobs.startApproval",
      { variationId: v.variationId, customerPresent: true },
      staff(member),
    );
    expect(handoverOf(answer).url).toBeDefined();
  });

  it("5. given a deployment with no desk hostname, when either hand-over is started, then both are refused no_handover", async () => {
    await attachWording("signoff");
    const c = await customer();
    const job = await newJob(c.id);
    const v = await newVariation(job.jobId);
    await run(
      "record.update",
      { object: JOB, id: job.jobId, values: { workDone: "Rewired the kitchen circuits." } },
      staff(member),
    );
    const approval = await refusal(
      run(
        "x.jobs.startApproval",
        { variationId: v.variationId, customerPresent: true },
        noDesk(member),
      ),
    );
    expect(codeOf(approval, "no_handover"), JSON.stringify(approval)).toBe(true);
    const other = await newJob(c.id);
    await run(
      "record.update",
      { object: JOB, id: other.jobId, values: { workDone: "Replaced the switchboard." } },
      staff(member),
    );
    const signOff = await refusal(
      run("x.jobs.startSignOff", { jobId: other.jobId }, noDesk(member)),
    );
    expect(codeOf(signOff, "no_handover"), JSON.stringify(signOff)).toBe(true);
    // With the desk hostname, the sign-off starts.
    const answer = await run<Record<string, unknown>>(
      "x.jobs.startSignOff",
      { jobId: other.jobId },
      staff(member),
    );
    expect(handoverOf(answer).url).toMatch(new RegExp(`^${DESK.origin}/accept`));
  });

  it("6. given a sign-off, when it is started with no work done written, with a variation proposed, or for a customer with no email address, then it is refused no_work_done, variation_waiting and no_address", async () => {
    const c = await customer();
    const job = await newJob(c.id);
    const noWork = await refusal(run("x.jobs.startSignOff", { jobId: job.jobId }, staff(member)));
    expect(codeOf(noWork, "no_work_done"), JSON.stringify(noWork)).toBe(true);

    await run(
      "record.update",
      { object: JOB, id: job.jobId, values: { workDone: "Fitted six downlights." } },
      staff(member),
    );
    expect((await get(JOB, job.jobId)).values.workDone).toBe("Fitted six downlights.");
    const v = await newVariation(job.jobId);
    const waiting = await refusal(run("x.jobs.startSignOff", { jobId: job.jobId }, staff(member)));
    expect(codeOf(waiting, "variation_waiting"), JSON.stringify(waiting)).toBe(true);
    // Decided, the sign-off starts.
    await run(
      "x.jobs.declineVariation",
      { variationId: v.variationId, note: "Customer said no on the phone" },
      staff(member),
    );
    const answer = await run<Record<string, unknown>>(
      "x.jobs.startSignOff",
      { jobId: job.jobId },
      staff(member),
    );
    expect(handoverOf(answer).url).toBeDefined();

    const silent = await customer(null);
    const quiet = await newJob(silent.id);
    await run(
      "record.update",
      { object: JOB, id: quiet.jobId, values: { workDone: "Patched the ceiling." } },
      staff(member),
    );
    const noAddress = await refusal(
      run("x.jobs.startSignOff", { jobId: quiet.jobId }, staff(member)),
    );
    expect(codeOf(noAddress, "no_address"), JSON.stringify(noAddress)).toBe(true);
  });

  it("7. given the crew place's person on the job, when they start a sign-off, then it starts; another crew member with no place on the job cannot, and nor can the AI", async () => {
    const c = await customer();
    const job = await newJob(c.id);
    const tomorrow = new Date(Date.now() + 86_400_000);
    tomorrow.setUTCHours(9, 0, 0, 0);
    await run(
      "x.jobs.bookVisit",
      {
        jobId: job.jobId,
        visitTypeId: visitType,
        starts: tomorrow.toISOString(),
        ends: new Date(tomorrow.getTime() + 2 * 3_600_000).toISOString(),
        crew: [{ staffId: crew.id }],
      },
      staff(member),
    );
    await run(
      "record.update",
      { object: JOB, id: job.jobId, values: { workDone: "Hung the new light fittings." } },
      staff(member),
    );
    const answer = await run<Record<string, unknown>>(
      "x.jobs.startSignOff",
      { jobId: job.jobId },
      staff(crew),
    );
    expect(handoverOf(answer).url).toMatch(new RegExp(`^${DESK.origin}/accept`));
    const stranger = await refusal(
      run("x.jobs.startSignOff", { jobId: job.jobId }, staff(otherCrew)),
    );
    expect(["not_found", "forbidden"]).toContain(stranger.inner ?? stranger.code);
    const v = await newVariation(job.jobId);
    for (const [name, input] of [
      ["x.jobs.startSignOff", { jobId: job.jobId }],
      ["x.jobs.startApproval", { variationId: v.variationId, customerPresent: true }],
    ] as const) {
      const ai = await refusal(run(name, input, assistant(admin)));
      expect(ai.code, name).toBe("forbidden");
    }
  });

  it("8. given the office records the customer's word, when it approves a variation, then an acceptance is recorded as the office's with a fingerprint and the snapshot, the copy is queued to the customer's address, and the AI cannot do it", async () => {
    const c = await customer();
    const job = await newJob(c.id);
    const v = await newVariation(job.jobId);
    const ai = await refusal(
      run(
        "x.jobs.approveVariation",
        { variationId: v.variationId, note: "Customer said yes" },
        assistant(admin),
      ),
    );
    expect(ai.code).toBe("forbidden");
    expect(await acceptanceRows(v.variationId)).toEqual([]);

    const mailBefore = await coreRowsNaming(String(c.email));
    await run(
      "x.jobs.approveVariation",
      { variationId: v.variationId, note: "Customer said yes by email" },
      staff(member),
    );
    expect((await get(VARIATION, v.variationId)).values).toMatchObject({
      state: "approved",
      decidedBy: "office",
    });
    for (const lineId of v.lineIds) expect((await get(LINE, lineId)).values.state).toBe("approved");

    const rows = await acceptanceRows(v.variationId);
    const text = JSON.stringify(rows);
    expect(rows.length, "an acceptance naming the variation").toBeGreaterThan(0);
    expect(text).toContain("office");
    expect(text).toContain(member.id);
    expect(text).toMatch(/[0-9a-f]{64}/);
    // The snapshot shown: the variation's title and its lines' words.
    expect(text).toContain(v.title);
    expect(text).toContain("Double power point");

    // The copy, queued to the customer's address.
    const mailAfter = await coreRowsNaming(String(c.email));
    const added = [...mailAfter].filter((r) => !mailBefore.has(r));
    expect(added.length, "a row queuing the copy to the customer's address").toBeGreaterThan(0);
  });

  it("9. given an approved variation, when anyone changes its title, why or who asked, then it is refused; voiding a line by jobs:prices still works and the acceptance keeps what was approved", async () => {
    const c = await customer();
    const job = await newJob(c.id);
    const v = await newVariation(job.jobId);
    await run(
      "x.jobs.approveVariation",
      { variationId: v.variationId, note: "Customer said yes on the phone" },
      staff(member),
    );
    const held = await get(VARIATION, v.variationId);
    for (const values of [
      { title: "Something else" },
      { why: "A different reason" },
      { askedBy: "office" },
    ]) {
      await expect(
        run("record.update", { object: VARIATION, id: v.variationId, values }, staff(admin)),
        JSON.stringify(values),
      ).rejects.toBeDefined();
    }
    const after = await get(VARIATION, v.variationId);
    expect(after.values.title).toBe(held.values.title);
    expect(after.values.why).toBe(held.values.why);
    expect(after.values.askedBy).toBe(held.values.askedBy);
    // Nor does a raw write in the database get past it (the hold is a trigger, not the tool).
    await expect(
      env.DB.prepare("UPDATE x_jobs_variation SET title = 'Raw write' WHERE id = ?")
        .bind(v.variationId)
        .run(),
    ).rejects.toBeDefined();
    // Charging less stays possible.
    const voided = await run<{ state: string }>(
      "x.jobs.voidLine",
      { lineId: v.lineIds[1] },
      staff(pricer),
    );
    expect(voided.state).toBe("void");
    expect(JSON.stringify(await acceptanceRows(v.variationId))).toContain("Cable run");
    // Decided once: no hand-over for it now.
    const again = await refusal(
      run(
        "x.jobs.startApproval",
        { variationId: v.variationId, customerPresent: true },
        staff(member),
      ),
    );
    expect(again.code).toBeDefined();
  });

  it("10. given the office records the customer declining, when it declines a variation, then an acceptance is recorded as the office's and the customer is sent the copy", async () => {
    const c = await customer();
    const job = await newJob(c.id);
    const v = await newVariation(job.jobId);
    const mailBefore = await coreRowsNaming(String(c.email));
    await run(
      "x.jobs.declineVariation",
      { variationId: v.variationId, note: "Customer said no on the phone" },
      staff(member),
    );
    expect((await get(VARIATION, v.variationId)).values).toMatchObject({
      state: "declined",
      decidedBy: "office",
    });
    const rows = await acceptanceRows(v.variationId);
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).toContain("office");
    const added = [...(await coreRowsNaming(String(c.email)))].filter((r) => !mailBefore.has(r));
    expect(added.length).toBeGreaterThan(0);
  });
});
