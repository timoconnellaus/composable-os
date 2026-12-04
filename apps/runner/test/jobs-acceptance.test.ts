// Stage 39 step 4 (ADR 0753): the acceptance of a record, with the Jobs pack in the real host, its
// tools run in the sandbox, real D1 and the fake provider's outbox for the copy.
//
// What it shows, by the step's acceptance criteria: with no wording at the point the hand-over is
// refused, and with it the tool answers a URL on the desk origin ending 15 minutes on (1); a
// fixed-price job's unpriced line refuses it, a time and materials job's does not (2); the URL
// opens once, and the page's calls refuse a staff session (3); accepting on the phone approves the
// variation and its lines in one write, with the fingerprint, the snapshot, the customer as who
// approved, the crew member who started it, and the copy sent (4); what was shown changed: refused
// and nothing written (5); what was approved is held against record.update, a tool and the host,
// while voiding a line stays open to jobs:prices (6); the office's record is shown as the
// office's, holds the same fields and emails a copy, and an AI's is refused (7); the sign-off's
// refusals (8); a sign-off on the phone sets signedOffAt and nothing else, holds what it covers and
// emails the copy, the Signed off stage then taking the job (9); no desk hostname, no hand-over
// (10); approving needs the customer, confirmed (11). Who may start one: the crew on the job or
// the office, never an AI. All text here is fixture text.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type DeskHost,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
  resolveChannelTarget,
  sendAgreementCopies,
} from "@composable-os/core";
import { toManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import jobsPack from "../../../packs/jobs/index.ts";
import { fakeProviderStub } from "../src/integrations/fake.ts";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { connectFake } from "./fake-connection.ts";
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

const DESK: DeskHost = {
  secret: "fixture-desk-secret-fixture-desk-secret",
  origin: "https://desk.jobs.example.test",
};
const JOB = "jobs.job";
const LINE = "jobs.line";
const VARIATION = "jobs.variation";
const integrations = integrationRuntime(env);

let admin: ActingUser;
let member: ActingUser;
let pricer: ActingUser;
let crew: ActingUser;
let stranger: ActingUser;
let customer: string;
let customerEmail: string;
let customerName: string;
let outbox: string;
let visitType: string;
const stages: Record<string, string> = {};

const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  integrations,
  blobs: blobStore(env),
  extensionHost: shippedHost,
  desk: DESK,
  ...extra,
});
const assistant = (user: ActingUser) =>
  staff(user, { actor: "assistant", origin: { surface: "assistant", sessionId: unique("s") } });

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

/** What a call was refused with: its code and rule (unwrapped from a tool's error). */
async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    const inner = (e.details?.details ?? e.details) as Record<string, unknown> | undefined;
    const code = e.code === "extension_error" ? String(e.details?.code) : e.code;
    return { code, message: e.message ?? "", rule: inner?.rule, details: inner };
  }
  throw new Error("expected a refusal");
}

async function staffAccount(name: string) {
  const id = `usr_${unique("j")}`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, 1, ?, ?, 'member')",
  )
    .bind(id, name, `${unique("j")}@example.com`, now, now)
    .run();
  return { id, email: "", name, role: "member" } as ActingUser;
}

type Rec = { id: string; values: Record<string, unknown> };
const get = (object: string, id: string) => run<Rec>("record.get", { object, id }, staff(admin));

const DAY = 86_400_000;
const at = (days: number, hour: number) => {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

let slot = 0;
/** A job for the customer, with the crew member on a visit in the next few days (no clash). */
async function newJob(title: string, extra: Record<string, unknown> = {}, who = customer) {
  const job = await run<{ jobId: string }>(
    "x.jobs.enquire",
    {
      title,
      customerId: who,
      site: { line1: `${unique("")} Example St`, suburb: "Newtown", postcode: "2042" },
      ...extra,
    },
    staff(member),
  );
  await run(
    "x.jobs.bookVisit",
    {
      jobId: job.jobId,
      visitTypeId: visitType,
      starts: at(1 + Math.floor(slot / 8), 2 * (slot % 8)),
      ends: at(1 + Math.floor(slot / 8), 2 * (slot % 8) + 1),
      crew: [{ staffId: crew.id }],
    },
    staff(member),
  );
  slot += 1;
  return job.jobId;
}

/** A proposed variation on the job, its line priced by the office when `price` is given. */
async function newVariation(jobId: string, price: number | null = 120) {
  const v = await run<{ variationId: string; lineIds: string[] }>(
    "x.jobs.proposeVariation",
    {
      jobId,
      title: "Extra socket",
      why: "Asked for on site",
      askedBy: "customer",
      lines: [{ description: "Double power point", quantity: 2, unit: "each" }],
    },
    staff(crew),
  );
  if (price === null) return { variationId: v.variationId, lineId: String(v.lineIds[0]) };
  const priced = await run<{ id: string }>(
    "x.jobs.editLine",
    { lineId: v.lineIds[0], unitPrice: price },
    staff(pricer),
  );
  return { variationId: v.variationId, lineId: priced.id };
}

/** The business's phone: one browser view, holding only the hand-over page's cookie. */
function phone() {
  let cookie: string | null = null;
  return {
    async call<T = Record<string, unknown>>(name: string, input: unknown = {}): Promise<T> {
      const pending: { handover?: string | null } = {};
      const ctx = {
        principal: { kind: "public" as const },
        db,
        integrations,
        blobs: blobStore(env),
        extensionHost: shippedHost,
        desk: {
          ...DESK,
          request: {
            credential: null,
            token: null,
            handover: cookie,
            userAgent: "Fixture phone browser",
            address: "192.0.2.40",
            issue: (set: { handover?: string | null }) => Object.assign(pending, set),
          },
        },
      };
      const value = await invokeByName(name, input, ctx);
      if (pending.handover !== undefined) cookie = pending.handover;
      return value as T;
    },
  };
}

const tokenOf = (url: string) => url.split("#")[1] as string;

/** Opens a started page on a new phone and reads what it shows. */
async function opened(url: string) {
  const p = phone();
  await p.call("handover.open", { token: tokenOf(url) });
  const shown = await p.call<{
    fingerprint: string;
    customerName: string | null;
    act: string;
    copyTo: string | null;
    snapshot: {
      lists: { name: string; items: unknown[]; total?: { minor: number | null } }[];
      fields: { name: string; value: unknown }[];
    };
  }>("handover.show");
  return { p, shown };
}

const sentTo = async (to: string) =>
  (await fakeProviderStub(env, outbox).sent()).filter((m) => m.to.includes(to));

async function publishAt(points: string[]) {
  const { id: documentId } = await run<{ id: string }>(
    "agreement.create",
    { title: unique("Fixture terms"), kind: "terms" },
    staff(admin),
  );
  const saved = await run<{ hash: string; rev: number }>(
    "agreement.draft.save",
    {
      id: documentId,
      body: { blocks: [{ type: "paragraph", content: [{ type: "text", text: "Fixture text." }] }] },
      tickLabel: "I agree to this fixture",
    },
    staff(admin),
  );
  await run(
    "agreement.publish",
    { documentId, draftHash: saved.hash, draftRev: saved.rev, number: 1, change: "small" },
    staff(admin),
  );
  await run("agreement.attach", { documentId, points }, staff(admin));
}

let published = false;
/** The business's wording at both points, published once (the first test runs without it). */
async function wording() {
  if (published) return;
  published = true;
  await publishAt(["variation", "signoff"]);
}

const acceptancesOf = (recordId: string) =>
  env.DB.prepare("SELECT * FROM core_record_acceptance WHERE record_id = ? ORDER BY accepted_at")
    .bind(recordId)
    .all<Record<string, unknown>>()
    .then((r) => r.results);

beforeAll(async () => {
  await setPreset("balanced");
  admin = await createAdmin();
  await run("integration.setVendor", { vendor: "fake", enabled: true }, staff(admin));
  outbox = `${unique("copies")}@example.com`;
  const connectionId = await connectFake((name, input) => run(name, input, staff(admin)), outbox);
  await run(
    "connection.bindResource",
    { id: connectionId, url: `fake://outbox/${encodeURIComponent(outbox)}` },
    staff(admin),
  );
  await run("notification.updateDeliverySettings", { email: connectionId }, staff(admin));
  const resolved = await resolveChannelTarget(db.query, "email", connectionId);
  if ("problem" in resolved) throw new Error(resolved.problem);

  await run("extension.install", { id: "jobs", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  member = await createMember();
  pricer = await staffAccount("Pat Prices");
  await run("user.setPermissions", { id: pricer.id, permissions: ["jobs:prices"] }, staff(admin));
  crew = await staffAccount("Ari Crew");
  stranger = await staffAccount("Bo Elsewhere");
  for (const c of [crew, stranger]) {
    await run("user.setPackRole", { id: c.id, role: "jobs.crew" }, staff(admin));
  }
  customerEmail = `${unique("casey")}@outside.test`;
  customerName = `Casey ${unique("Customer")}`;
  const [givenName, familyName] = customerName.split(" ");
  customer = (
    await run<{ id: string }>(
      "person.create",
      { givenName, familyName, emails: [{ email: customerEmail }] },
      staff(admin),
    )
  ).id;
  const { results } = await env.DB.prepare(
    "SELECT s.id AS id, s.name AS name, p.name AS pipeline FROM rec_x_jobs_stage s JOIN rec_x_jobs_pipeline p ON p.id = s.pipeline",
  ).all<{ id: string; name: string; pipeline: string }>();
  for (const r of results) stages[`${r.pipeline}:${r.name}`] = r.id;
  visitType = String(
    (
      await env.DB.prepare("SELECT id FROM rec_x_jobs_visittype WHERE name = 'Electrical'").first<{
        id: string;
      }>()
    )?.id,
  );
}, 180_000);

describe("starting the hand-over (AC 1, 2, 10, 11)", () => {
  it("needs the business's wording at the point first, then answers a URL on the desk origin", async () => {
    const jobId = await newJob("Wording first");
    const { variationId } = await newVariation(jobId);
    const refused = await refusal(
      run("x.jobs.startApproval", { variationId, customerPresent: true }, staff(crew)),
    );
    expect(refused).toMatchObject({ code: "conflict", rule: "no_wording" });
    expect(refused.details?.point).toBe("variation");
    await wording();
    const before = Date.now();
    const started = await run<{ url: string; endsAt: string }>(
      "x.jobs.startApproval",
      { variationId, customerPresent: true },
      staff(crew),
    );
    expect(started.url).toMatch(/^https:\/\/desk\.jobs\.example\.test\/accept#[A-Za-z0-9_-]{40,}$/);
    const ends = Date.parse(started.endsAt) - before;
    expect(ends).toBeGreaterThan(14 * 60_000);
    expect(ends).toBeLessThanOrEqual(15 * 60_000 + 5_000);
    // Kept as its hash only.
    const row = await env.DB.prepare(
      "SELECT token_hash, started_by, customer_present FROM core_record_handover WHERE record_id = ?",
    )
      .bind(variationId)
      .first<{ token_hash: string; started_by: string; customer_present: number }>();
    expect(row).toMatchObject({ started_by: crew.id, customer_present: 1 });
    expect(row?.token_hash).not.toContain(tokenOf(started.url));
  });

  it("on a fixed-price job every line is priced first; on time and materials it need not be", async () => {
    await wording();
    const fixed = await newJob("Fixed price");
    const unpriced = await newVariation(fixed, null);
    const refused = await refusal(
      run(
        "x.jobs.startApproval",
        { variationId: unpriced.variationId, customerPresent: true },
        staff(crew),
      ),
    );
    expect(refused).toMatchObject({ code: "conflict", rule: "not_priced" });
    expect(refused.details?.lines).toEqual([unpriced.lineId]);
    const tm = await newJob("Time and materials", { billing: "time_and_materials" });
    const open = await newVariation(tm, null);
    const started = await run<{ url: string }>(
      "x.jobs.startApproval",
      { variationId: open.variationId, customerPresent: true },
      staff(crew),
    );
    const { shown } = await opened(started.url);
    expect(shown.snapshot.lists[0]?.total?.minor).toBeNull();
  });

  it("approving needs the customer, confirmed by whoever hands the phone over", async () => {
    await wording();
    const jobId = await newJob("Customer only");
    const { variationId } = await newVariation(jobId);
    for (const customerPresent of [false, undefined]) {
      expect(
        await refusal(
          run(
            "x.jobs.startApproval",
            customerPresent === undefined ? { variationId } : { variationId, customerPresent },
            staff(crew),
          ),
        ),
      ).toMatchObject({ code: "forbidden", rule: "customer_only" });
    }
    // Confirmed, the page still asks before anything is recorded.
    const started = await run<{ url: string }>(
      "x.jobs.startApproval",
      { variationId, customerPresent: true },
      staff(crew),
    );
    const { p, shown } = await opened(started.url);
    expect(shown.customerName).toBe(customerName);
    expect(
      await refusal(
        p.call("handover.accept", { fingerprint: shown.fingerprint, typedName: "Someone Else" }),
      ),
    ).toMatchObject({ rule: "customer_only" });
    expect(await acceptancesOf(variationId)).toEqual([]);
  });

  it("with no desk hostname both tools are refused", async () => {
    await wording();
    const jobId = await newJob("No desk");
    const { variationId } = await newVariation(jobId);
    await run("x.jobs.writeWorkDone", { jobId, workDone: "Done" }, staff(crew));
    const noDesk = staff(crew, { desk: undefined });
    expect(
      await refusal(run("x.jobs.startApproval", { variationId, customerPresent: true }, noDesk)),
    ).toMatchObject({ rule: "no_handover" });
    await run("x.jobs.withdrawVariation", { variationId }, staff(member));
    expect(await refusal(run("x.jobs.startSignOff", { jobId }, noDesk))).toMatchObject({
      rule: "no_handover",
    });
  });

  it("only the crew on the job or the office start one, and never an AI", async () => {
    await wording();
    const jobId = await newJob("Who starts");
    const { variationId } = await newVariation(jobId);
    // A crew account not on the job does not reach it.
    expect(
      (
        await refusal(
          run("x.jobs.startApproval", { variationId, customerPresent: true }, staff(stranger)),
        )
      ).code,
    ).toBe("not_found");
    await run("x.jobs.startApproval", { variationId, customerPresent: true }, staff(member));
    expect(
      (
        await refusal(
          run("x.jobs.startApproval", { variationId, customerPresent: true }, assistant(admin)),
        )
      ).code,
    ).toBe("forbidden");
    // The host's operation itself is the pack's, inside a person's own tool call.
    expect(
      await refusal(
        run(
          "agreement.record.handover",
          { object: VARIATION, id: variationId, customerPresent: true },
          staff(admin),
        ),
      ),
    ).toMatchObject({ code: "forbidden", details: { allowed: ["extension"] } });
    // Called by pack code outside a tool a person started, the host refuses it too.
    const outside = await refusal(
      run(
        "agreement.record.handover",
        { object: VARIATION, id: variationId, customerPresent: true },
        staff(admin, {
          actor: "extension",
          extension: { id: "jobs", permissions: toManifest(jobsPack).permissions },
        }),
      ),
    );
    expect(outside).toMatchObject({ code: "forbidden", rule: "person_only" });
  });

  it("a customer with no address is refused, and the crew cannot add one", async () => {
    await wording();
    const noMail = (
      await run<{ id: string }>(
        "person.create",
        { givenName: "Nomail", familyName: unique("Customer") },
        staff(admin),
      )
    ).id;
    const jobId = await newJob("No address", {}, noMail);
    const { variationId } = await newVariation(jobId);
    expect(
      await refusal(
        run("x.jobs.startApproval", { variationId, customerPresent: true }, staff(crew)),
      ),
    ).toMatchObject({ rule: "no_address" });
    // A sign-off as well (AC 8): its copy has nowhere to go.
    const finished = await newJob("No address, finished", {}, noMail);
    await run(
      "x.jobs.writeWorkDone",
      { jobId: finished, workDone: "Rewired the kitchen" },
      staff(crew),
    );
    expect(
      await refusal(run("x.jobs.startSignOff", { jobId: finished }, staff(crew))),
    ).toMatchObject({
      rule: "no_address",
    });
  });
});

describe("the page on the business's phone (AC 3, 4, 5, 6)", () => {
  beforeEach(wording);
  it("opens once, and its calls refuse a staff session", async () => {
    const jobId = await newJob("Opens once");
    const { variationId } = await newVariation(jobId);
    const { url } = await run<{ url: string }>(
      "x.jobs.startApproval",
      { variationId, customerPresent: true },
      staff(crew),
    );
    const { p } = await opened(url);
    expect((await refusal(phone().call("handover.open", { token: tokenOf(url) }))).code).toBe(
      "not_found",
    );
    // The first phone still reads its page.
    expect((await p.call<{ act: string }>("handover.show")).act).toBe("approve");
    // A staff session never reaches the page's calls.
    // A staff session never reaches the page's calls: no surface but the desk origin's handler, for
    // a caller with no staff session, resolves them, so a staff call (even one carrying the desk's
    // request) is answered as an unknown name.
    for (const ctx of [
      staff(admin),
      staff(admin, {
        desk: {
          ...DESK,
          request: {
            credential: null,
            token: null,
            handover: null,
            userAgent: null,
            address: null,
            issue: () => {},
          },
        },
      }),
    ]) {
      expect(await refusal(run("handover.show", {}, ctx))).toMatchObject({
        code: "unknown_operation",
      });
    }
    // Starting another for the same record ends the earlier page.
    await run("x.jobs.startApproval", { variationId, customerPresent: true }, staff(crew));
    expect(await refusal(p.call("handover.show"))).toMatchObject({ rule: "handover_ended" });
  });

  it("accepting approves the variation and its lines in one write, with what was shown, and emails the copy", async () => {
    const jobId = await newJob("Approve once");
    const { variationId, lineId } = await newVariation(jobId, 85.5);
    const { url } = await run<{ url: string }>(
      "x.jobs.startApproval",
      { variationId, customerPresent: true },
      staff(crew),
    );
    const { p, shown } = await opened(url);
    expect(shown.act).toBe("approve");
    expect(shown.copyTo).toMatch(/•/);
    expect(shown.copyTo).not.toBe(customerEmail);
    expect(shown.snapshot.lists[0]?.items).toHaveLength(1);
    expect(shown.snapshot.lists[0]?.total?.minor).toBe(17100);
    const out = await p.call<{ acceptanceId: string; decision: string }>("handover.accept", {
      fingerprint: shown.fingerprint,
      confirmed: true,
      typedName: "Casey C",
    });
    expect(out.decision).toBe("accepted");
    expect((await get(VARIATION, variationId)).values).toMatchObject({
      state: "approved",
      decidedBy: "customer",
    });
    expect((await get(LINE, lineId)).values.state).toBe("approved");
    const [row] = await acceptancesOf(variationId);
    expect(row).toMatchObject({
      id: out.acceptanceId,
      object: VARIATION,
      decision: "accepted",
      fingerprint: shown.fingerprint,
      person_id: customer,
      by: "customer",
      how: "typed",
      channel: "handover",
      typed_name: "Casey C",
      started_by: crew.id,
      email: customerEmail,
    });
    expect(JSON.parse(String(row?.snapshot))).toMatchObject({ record: variationId });
    expect(row?.version_id).toBeTruthy();
    // The page ends with it.
    expect(await refusal(p.call("handover.show"))).toMatchObject({ rule: "handover_ended" });
    const sent = await sentTo(customerEmail);
    expect(sent.some((m) => m.attachments?.includes("agreement.pdf"))).toBe(true);
    const copy = await env.DB.prepare("SELECT state FROM core_record_copy WHERE acceptance_id = ?")
      .bind(out.acceptanceId)
      .first<{ state: string }>();
    expect(copy?.state).toBe("sent");
  });

  it("what was shown changed: accepting is refused and nothing is written", async () => {
    const jobId = await newJob("Changed while shown");
    const { variationId, lineId } = await newVariation(jobId, 100);
    const { url } = await run<{ url: string }>(
      "x.jobs.startApproval",
      { variationId, customerPresent: true },
      staff(crew),
    );
    const { p, shown } = await opened(url);
    // The office reprices the line while the customer reads.
    await run("x.jobs.editLine", { lineId, unitPrice: 140 }, staff(pricer));
    expect(
      await refusal(
        p.call("handover.accept", {
          fingerprint: shown.fingerprint,
          confirmed: true,
          typedName: "Casey C",
        }),
      ),
    ).toMatchObject({ code: "conflict", rule: "changed" });
    expect(await acceptancesOf(variationId)).toEqual([]);
    expect((await get(VARIATION, variationId)).values.state).toBe("proposed");
    // Looking again shows what is there now, and that is accepted.
    const again = await p.call<{ fingerprint: string }>("handover.show");
    expect(again.fingerprint).not.toBe(shown.fingerprint);
    await p.call("handover.accept", {
      fingerprint: again.fingerprint,
      confirmed: true,
      typedName: "Casey C",
    });
    expect((await get(VARIATION, variationId)).values.state).toBe("approved");
  });

  it("the accepting batch writes nothing when a covered value changed after it was read", async () => {
    // A change between the read and the write (a race the page cannot stage): the batch itself
    // re-checks every covered value, so the acceptance is not written.
    const { readShown, recordPointOf, acceptanceStatements } = await import(
      "../../../packages/core/src/agreements/record.ts"
    );
    const jobId = await newJob("Changed in the race");
    const { variationId, lineId } = await newVariation(jobId, 100);
    const rp = recordPointOf(VARIATION);
    if (!rp) throw new Error("no record point");
    const batchFor = async (read: Awaited<ReturnType<typeof readShown>>) => {
      const { statements } = acceptanceStatements(db.query, {
        rp,
        read,
        decision: "accepted",
        by: "office",
        channel: "office",
        how: "office",
        personId: customer,
        email: customerEmail,
        wording: null,
        recordedBy: admin.id,
        now: new Date().toISOString(),
      });
      return db.batch(statements);
    };
    const stale = await readShown(db.query, rp, variationId);
    await run("x.jobs.editLine", { lineId, unitPrice: 140 }, staff(pricer));
    await expect(batchFor(stale)).rejects.toThrow(/core_record_changed/);
    expect(await acceptancesOf(variationId)).toEqual([]);
    // Read again, the same batch is written.
    await batchFor(await readShown(db.query, rp, variationId));
    expect(await acceptancesOf(variationId)).toHaveLength(1);
  });

  it("declining records the decision with the reason and voids the lines", async () => {
    const jobId = await newJob("Decline");
    const { variationId, lineId } = await newVariation(jobId);
    const { url } = await run<{ url: string }>(
      "x.jobs.startApproval",
      { variationId, customerPresent: true },
      staff(crew),
    );
    const { p, shown } = await opened(url);
    await p.call("handover.decline", {
      fingerprint: shown.fingerprint,
      confirmed: true,
      reason: "Too dear",
    });
    expect((await get(VARIATION, variationId)).values).toMatchObject({
      state: "declined",
      decidedBy: "customer",
      decisionNote: "Too dear",
    });
    expect((await get(LINE, lineId)).values.state).toBe("void");
    expect(await acceptancesOf(variationId)).toMatchObject([
      { decision: "declined", by: "customer", note: "Too dear" },
    ]);
  });

  it("holds what was approved against every writer; voiding a line stays open", async () => {
    const jobId = await newJob("Held");
    const { variationId, lineId } = await newVariation(jobId);
    const { url } = await run<{ url: string }>(
      "x.jobs.startApproval",
      { variationId, customerPresent: true },
      staff(crew),
    );
    const { p, shown } = await opened(url);
    await p.call("handover.accept", {
      fingerprint: shown.fingerprint,
      confirmed: true,
      typedName: "Casey C",
    });
    for (const values of [{ title: "Changed" }, { why: "Changed" }, { askedBy: "office" }]) {
      expect(
        await refusal(
          run("record.update", { object: VARIATION, id: variationId, values }, staff(admin)),
        ),
      ).toMatchObject({ code: "conflict", rule: "held" });
    }
    // The host's own write, and a raw statement, are refused by the database too.
    await expect(
      env.DB.prepare("UPDATE x_jobs_line SET quantity = 9 WHERE id = ?").bind(lineId).run(),
    ).rejects.toThrow(/core_record_held/);
    await expect(
      env.DB.prepare("UPDATE x_jobs_variation SET title = 'x' WHERE id = ?")
        .bind(variationId)
        .run(),
    ).rejects.toThrow(/core_record_held/);
    // Every held column of a line, by a raw statement.
    for (const set of ["description = 'x'", "unit = 'box'", "unit_price = 1"]) {
      await expect(
        env.DB.prepare(`UPDATE x_jobs_line SET ${set} WHERE id = ?`).bind(lineId).run(),
      ).rejects.toThrow(/core_record_held/);
    }
    // Nothing is added to what was approved: a line naming the variation, by a raw insert (a
    // copy of the approved line under a new id) and by the host.
    const columns = (
      await env.DB.prepare("SELECT name FROM pragma_table_info('x_jobs_line')").all<{
        name: string;
      }>()
    ).results
      .map((c) => c.name)
      // A new id and no request key, so nothing but the hold could refuse it.
      .filter((c) => c !== "id" && c !== "request_key");
    await expect(
      env.DB.prepare(
        `INSERT INTO x_jobs_line (id, ${columns.join(", ")}) SELECT ?, ${columns.join(", ")} FROM x_jobs_line WHERE id = ?`,
      )
        .bind(unique("ln"), lineId)
        .run(),
    ).rejects.toThrow(/core_record_held/);
    // The pack's own writes (what any of its tools would send; a line's fields are the pack's
    // alone): adding a line to the approved variation, and changing an approved line's price.
    const asPack = staff(admin, {
      actor: "extension",
      extension: { id: "jobs", permissions: toManifest(jobsPack).permissions },
    });
    expect(
      await refusal(
        run(
          "record.create",
          {
            object: LINE,
            values: {
              job: jobId,
              variation: variationId,
              kind: "variation",
              description: "One more",
              quantity: 1,
              unitPrice: 10,
              state: "draft",
            },
          },
          asPack,
        ),
      ),
    ).toMatchObject({ code: "conflict", rule: "held" });
    expect(
      await refusal(
        run("record.update", { object: LINE, id: lineId, values: { unitPrice: 1 } }, asPack),
      ),
    ).toMatchObject({ code: "conflict", rule: "held" });
    // A tool's correction of an approved line is refused already by the line's own rule (only a
    // draft is replaced, ADR 0863), before the hold.
    expect(
      (await refusal(run("x.jobs.editLine", { lineId, unitPrice: 1 }, staff(pricer)))).code,
    ).toBe("conflict");
    // Charging less stays possible: the acceptance keeps what was approved.
    await run("x.jobs.voidLine", { lineId }, staff(pricer));
    expect((await get(LINE, lineId)).values.state).toBe("void");
    expect(await acceptancesOf(variationId)).toHaveLength(1);
  });
});

describe("the office's record on the customer's word (AC 7)", () => {
  beforeEach(wording);
  it("is shown as the office's, holds the same fields and emails the copy; an AI's is refused", async () => {
    const jobId = await newJob("Office");
    const { variationId, lineId } = await newVariation(jobId);
    expect(
      (
        await refusal(
          run("x.jobs.approveVariation", { variationId, note: "On the phone" }, assistant(admin)),
        )
      ).code,
    ).toBe("forbidden");
    await run(
      "x.jobs.approveVariation",
      { variationId, note: "Said yes on the phone" },
      staff(member),
    );
    expect((await get(VARIATION, variationId)).values).toMatchObject({
      state: "approved",
      decidedBy: "office",
      decidedByName: member.name,
      decisionNote: "Said yes on the phone",
    });
    expect((await get(LINE, lineId)).values.state).toBe("approved");
    const [row] = await acceptancesOf(variationId);
    expect(row).toMatchObject({
      by: "office",
      how: "office",
      channel: "office",
      recorded_by: member.id,
      person_id: customer,
      version_id: null,
      note: "Said yes on the phone",
    });
    expect(String(row?.fingerprint)).toMatch(/^[0-9a-f]{64}$/);
    expect(
      await refusal(
        run(
          "record.update",
          { object: VARIATION, id: variationId, values: { title: "Changed" } },
          staff(admin),
        ),
      ),
    ).toMatchObject({ rule: "held" });
    // Queued with the acceptance; a tool's own calls hold no mail runtime, so the minute's sender
    // (the same one the cron runs) sends it.
    await sendAgreementCopies({ db: db.query, integrations });
    const copy = await env.DB.prepare("SELECT state FROM core_record_copy WHERE acceptance_id = ?")
      .bind(row?.id)
      .first<{ state: string }>();
    expect(copy?.state).toBe("sent");
    expect((await sentTo(customerEmail)).some((m) => /recorded/i.test(m.text ?? ""))).toBe(true);
    // Sent again: the same decision, nothing more recorded.
    await run("x.jobs.approveVariation", { variationId, note: "Again" }, staff(member));
    expect(await acceptancesOf(variationId)).toHaveLength(1);
  });
});

describe("the sign-off (AC 8, 9)", () => {
  beforeEach(wording);
  it("is refused with no work done, a variation waiting, or a job signed off", async () => {
    const jobId = await newJob("Sign-off refusals");
    expect(await refusal(run("x.jobs.startSignOff", { jobId }, staff(crew)))).toMatchObject({
      rule: "no_work_done",
    });
    await run("x.jobs.writeWorkDone", { jobId, workDone: "Rewired the kitchen" }, staff(crew));
    const { variationId } = await newVariation(jobId);
    expect(await refusal(run("x.jobs.startSignOff", { jobId }, staff(crew)))).toMatchObject({
      rule: "variation_waiting",
    });
    await run("x.jobs.approveVariation", { variationId, note: "Yes" }, staff(member));
    expect((await run<{ url: string }>("x.jobs.startSignOff", { jobId }, staff(crew))).url).toMatch(
      /\/accept#/,
    );
  });

  it("on the phone sets signedOffAt and nothing else, holds what it covers, and emails the copy", async () => {
    const jobId = await newJob("Sign off on site");
    await run("x.jobs.writeWorkDone", { jobId, workDone: "Replaced the switchboard" }, staff(crew));
    const stage = (await get(JOB, jobId)).values.stage;
    const { url } = await run<{ url: string }>("x.jobs.startSignOff", { jobId }, staff(crew));
    const { p, shown } = await opened(url);
    expect(shown.act).toBe("signOff");
    // Whoever is there for the customer signs: no confirmation asked.
    expect(shown.customerName).toBeNull();
    expect(shown.snapshot.fields.map((f) => f.name)).toEqual(["title", "workDone"]);
    expect(JSON.stringify(shown.snapshot)).not.toMatch(/unitPrice|price/i);
    // Nothing to decline on a sign-off.
    expect(
      await refusal(p.call("handover.decline", { fingerprint: shown.fingerprint })),
    ).toMatchObject({ rule: "no_decline" });
    await p.call("handover.accept", { fingerprint: shown.fingerprint, typedName: "Terry Tenant" });
    const job = await get(JOB, jobId);
    expect(job.values.signedOffAt).toBeTruthy();
    expect(job.values.stage).toBe(stage);
    expect(await acceptancesOf(jobId)).toMatchObject([
      { by: "present", channel: "handover", typed_name: "Terry Tenant", person_id: customer },
    ]);
    for (const values of [{ title: "Changed" }, { workDone: "Changed" }]) {
      expect(
        await refusal(run("record.update", { object: JOB, id: jobId, values }, staff(admin))),
      ).toMatchObject({ rule: "held" });
    }
    expect(await refusal(run("x.jobs.startSignOff", { jobId }, staff(crew)))).toMatchObject({
      rule: "already_signed_off",
    });
    // The office moves the stage: Signed off now takes it.
    await run(
      "record.update",
      { object: JOB, id: jobId, values: { stage: stages["Trades:Signed off"] } },
      staff(admin),
    );
    expect((await get(JOB, jobId)).values.stage).toBe(stages["Trades:Signed off"]);
    const [row] = await acceptancesOf(jobId);
    const copy = await env.DB.prepare("SELECT state FROM core_record_copy WHERE acceptance_id = ?")
      .bind(row?.id)
      .first<{ state: string }>();
    expect(copy?.state).toBe("sent");
  });

  it("the record's acceptances read back in people's words", async () => {
    const jobId = await newJob("Read back");
    await run("x.jobs.writeWorkDone", { jobId, workDone: "Done" }, staff(crew));
    const { url } = await run<{ url: string }>("x.jobs.startSignOff", { jobId }, staff(crew));
    const { p, shown } = await opened(url);
    await p.call("handover.accept", { fingerprint: shown.fingerprint, typedName: "Terry Tenant" });
    const out = await run<{ items: { words: string }[] }>(
      "agreement.record.acceptances",
      { object: JOB, id: jobId },
      staff(admin),
    );
    expect(out.items[0]?.words).toMatch(
      /Signed on site by Terry Tenant on the business's phone, started by Ari Crew/,
    );
  });
});
