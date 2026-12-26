// Weekly updates (stage 176) in the real host and sandbox, with Memberships for paused ones and
// the message automations bound to the fake outbox. The stage's "Done when": a paused client gets
// no reminder and no miss; four missed in a row is one item for the coach, not four, and one
// notice; a new coach reads only what was sent since they became the coach, until the client says
// yes to more; changing the questions changes nothing sent before. And who reads an answer: the
// client and their coach, never an admin, another coach or an assistant.
//
// The gym's time zone is picked so that it is around noon there: an update due later today can
// always be made. A day goes by when the update's own times are put back in the database.
import {
  type ActingUser,
  type CustomerPrincipal,
  type EventSink,
  type InvocationContext,
  jobsEventSink,
  newId,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { env } from "@composable-os/db/testing/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { READY_QUESTIONS } from "../../../packs/programs/updates.ts";
import { runAutomationCron, runMomentDateRelative } from "../src/automations/schedule.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { type FastEngines, fastEngines, waitWithJobs } from "./jobs.ts";
import { gymHost } from "./pack-files.ts";
import { twoWeeks } from "./programs-fixture.ts";

const integrations = integrationRuntime(env);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAILS = ["updateOpens", "updateReplied", "updateNoted", "updateNoticed"];
const TERMINAL = ["completed", "failed", "skipped", "cancelled", "expired"];

/** Places that never change their clocks, by the hours they are ahead of UTC. */
const ZONES: Record<number, string> = {
  [-11]: "Pacific/Pago_Pago",
  [-10]: "Pacific/Honolulu",
  [-9]: "Pacific/Gambier",
  [-8]: "Pacific/Pitcairn",
  [-7]: "America/Phoenix",
  [-6]: "America/Costa_Rica",
  [-5]: "America/Bogota",
  [-4]: "America/La_Paz",
  [-3]: "America/Montevideo",
  [-2]: "America/Noronha",
  [-1]: "Atlantic/Cape_Verde",
  0: "Africa/Abidjan",
  1: "Africa/Lagos",
  2: "Africa/Johannesburg",
  3: "Africa/Nairobi",
  4: "Asia/Dubai",
  5: "Asia/Karachi",
  6: "Asia/Dhaka",
  7: "Asia/Bangkok",
  8: "Asia/Singapore",
  9: "Asia/Tokyo",
  10: "Australia/Brisbane",
  11: "Pacific/Guadalcanal",
  12: "Pacific/Tarawa",
};
/** The one where it is between noon and one now. */
const ahead = 12 - new Date().getUTCHours();
const ZONE = ZONES[ahead] as string;
const localDay = (at: number) => new Date(at + ahead * 3_600_000).toISOString().slice(0, 10);
const weekday = (date: string) =>
  ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(date).getUTCDay()] as string;

interface Mine {
  toSend: {
    id: string;
    day: string;
    state: string;
    coach: string | null;
    questions: { words: string }[];
  }[];
  sent: {
    id: string;
    late: boolean;
    coach: string | null;
    reply: string | null;
    answers: { id: string; words: string; number?: number; text?: string }[];
  }[];
  messages: { coach: string | null; words: string }[];
  earlier: { coachId: string; coach: string | null; count: number } | null;
  help: { name: string; phone: string | null };
}
interface Coached {
  fresh: { id: string; person: string; before: unknown[]; late: boolean }[];
  answered: { id: string }[];
  waiting: { id: string; person: string }[];
  missed: {
    id: string;
    personId: string;
    count: number;
    days: { id: string }[];
    words: string;
    messagedOn: string | null;
  }[];
}
interface SetUp {
  id: string;
  next: string | null;
  questions: { words: string }[];
}

let fast: FastEngines;
let admin: ActingUser;
let tess: ActingUser;
let kai: ActingUser;
const queue = jobsEventSink(jobScopeOf(env));
const sink: EventSink = {
  statements: (d, messages, now) => queue.statements(d, messages, now),
  committed() {},
};
const staff = (user = admin, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: gymHost,
  events: sink,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: gymHost,
  events: sink,
});
type Client = CustomerPrincipal & { email: string };

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "programs", values }, staff());
const mine = (who: Client) => run<Mine>("x.programs.updatesMine", {}, as(who));
const list = (who: ActingUser, input = {}) => run<Coached>("x.programs.updates", input, staff(who));

async function coachAccount(name: string): Promise<ActingUser> {
  const id = newId("user");
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${id}@example.com`,
    now,
    now,
  );
  await run("user.setPackRole", { id, role: "programs.staffmember" }, staff());
  return { id, email: `${id}@example.com`, name, role: "viewer" } as ActingUser;
}

let program: string;
/** A client of `coach`'s: a member with a program of theirs that is running. */
async function client(label: string, coach: ActingUser): Promise<Client> {
  const { principal, email } = await newCustomer(staff(), label.replace(/\W+/g, "").toLowerCase(), {
    givenName: label,
  });
  await coachedBy(principal.personId, coach);
  return { ...principal, email };
}
async function coachedBy(person: string, coach: ActingUser) {
  const { assignmentId } = await run<{ assignmentId: string }>(
    "x.programs.assign",
    { personId: person, programId: program, startDate: localDay(Date.now()) },
    staff(),
  );
  await run(
    "record.update",
    { object: "programs.assignment", id: assignmentId, values: { coach: coach.id } },
    staff(),
  );
}

const dues = (person: string) =>
  rawSql.all<{ id: string; state: string; coach: string; repliedAt: string | null }>(
    `SELECT id, state, coach, "replied_at" AS "repliedAt" FROM x_programs_updatedue WHERE person = ? AND deleted_at IS NULL ORDER BY due_at DESC`,
    person,
  );
const until = (check: () => Promise<void>) =>
  waitWithJobs(check, { timeout: 30_000, interval: 100 });
/** Waits until an automation has run for this record and every run of it has ended well. */
const ran = (automation: string, record: string, count = 1) =>
  until(async () => {
    const runs = await rawSql.all<{ status: string }>(
      "SELECT status FROM core_automation_runs WHERE automation_id = ? AND record_id = ? AND NOT test",
      `programs.${automation}`,
      record,
    );
    expect(runs.length).toBeGreaterThanOrEqual(count);
    expect(runs.map((r) => r.status).filter((s) => !TERMINAL.includes(s))).toEqual([]);
    expect(runs.map((r) => r.status)).not.toContain("failed");
  });

const setUp = (who: Client, coach: ActingUser, extra: Record<string, unknown> = {}) =>
  run<SetUp>(
    "x.programs.updateSave",
    {
      personId: who.personId,
      every: "week",
      day: weekday(localDay(Date.now())),
      hour: 22,
      questions: READY_QUESTIONS,
      ...extra,
    },
    staff(coach),
  );
/** Sets one up due today and waits for today's to be made. */
async function asked(who: Client, coach: ActingUser, extra: Record<string, unknown> = {}) {
  const made = await setUp(who, coach, extra);
  await until(async () =>
    expect((await dues(who.personId)).some((d) => d.state === "waiting")).toBe(true),
  );
  return { setUp: made, due: (await dues(who.personId))[0]?.id as string };
}
/** As if this one had been due `days` days ago, or a minute ago. */
async function putBack(due: string, days = 0) {
  const at = Date.now() - days * DAY - MINUTE;
  await rawSql.run(
    "UPDATE x_programs_updatedue SET due_at = ?, opens_at = ?, day = ? WHERE id = ?",
    new Date(at).toISOString(),
    new Date(at - 60 * MINUTE).toISOString(),
    localDay(at),
    due,
  );
  return new Date(at);
}
/** The hour it is due comes, with nothing sent. */
async function passes(due: string, days = 0) {
  const at = await putBack(due, days);
  await runMomentDateRelative(env, at);
  await ran("updateCloses", due);
}
/** Lets `count` updates go by unsent, the newest a minute ago; returns the due ids. */
async function misses(who: Client, coach: ActingUser, count: number) {
  const out: string[] = [];
  const first = await asked(who, coach);
  for (let i = count - 1; i >= 0; i--) {
    const due =
      i === count - 1
        ? first.due
        : // Another hour, or nothing would have changed and nothing be made before the morning.
          (await asked(who, coach, { id: first.setUp.id, hour: 21 + (i % 2) })).due;
    await passes(due, i);
    out.push(due);
  }
  return out;
}

interface Sent {
  to: string[];
  subject: string;
  text?: string;
}
const mailTo = async (address: string) =>
  ((await env.TEST_EMAIL_OUTBOX.list()) as Sent[]).filter((m) =>
    m.to.includes(address.toLowerCase()),
  );
const told = (who: ActingUser) =>
  rawSql.all<{ title: string }>(
    "SELECT title FROM core_notifications WHERE user_id = ? AND title LIKE '%updates in a row%'",
    who.id,
  );
/** One of them, in the state given, as the payments provider leaves it. */
async function subscription(who: Client, state: string) {
  const now = new Date().toISOString();
  const id = `sbs_${unique("upd")}`;
  await rawSql.run(
    `INSERT INTO core_subscription (id, payer_person_id, holder_person_id, email, placed_as,
       plan_object, plan_id, plan_title, amount, currency, interval, state, provider, provider_ref,
       cancel_at_period_end, observed_at, created_at, updated_at, version)
     VALUES (?, ?, ?, ?, 'public', 'memberships.plan', 'plan', 'Monthly', 4000, 'AUD', 'month', ?, 'fake', ?, false, ?, ?, ?, 0)`,
    id,
    who.personId,
    who.personId,
    who.email,
    state,
    `fsub_${id}`,
    now,
    now,
    now,
  );
}
const send = (who: Client, id: string, answers: Record<string, unknown>[] = []) =>
  run<{ sent: boolean; late: boolean; coach: string | null }>(
    "x.programs.updateSend",
    { id, answers },
    as(who),
  );
const refused = async (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: { code?: string; details?: { code?: string } }) =>
      error.details?.code ?? error.code ?? "error",
  );

beforeAll(async () => {
  fast = fastEngines();
  admin = await createAdmin();
  await setPreset("autonomous");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "programs"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff());
  await run("integration.setVendor", { vendor: "email-send", enabled: true }, staff());
  const mail = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "email-send", scope: "org" },
    staff(),
  );
  await run(
    "connection.bindResource",
    { id: mail.connection.id, url: `email-send://sender/${encodeURIComponent("gym@example.com")}` },
    staff(),
  );
  await run("routineMail.settings.update", { packs: { programs: true } }, staff());
  for (const name of MAILS) {
    await run(
      "automation.bindConnection",
      { id: `programs.${name}`, slot: "mail", connectionId: mail.connection.id },
      staff(),
    );
  }
  tess = await coachAccount("Tess Walker");
  kai = await coachAccount("Kai Mercer");
  const bank = {
    pike: await create("programs.exercise", { name: "Pike press", measure: "reps" }),
    row: await create("programs.exercise", { name: "Ring row", measure: "weight_reps" }),
  };
  program = await create("programs.program", {
    title: "Strength",
    kind: "client",
    layout: twoWeeks(bank),
  });
  await run("record.publish", { object: "programs.program", id: program }, staff());
}, 180_000);

afterAll(async () => {
  await setPreset("balanced");
  await fast[Symbol.asyncDispose]();
});

describe("weekly updates", { timeout: 120_000 }, () => {
  it("start off: nothing can be set up until the business turns them on", async () => {
    const ana = await client("Ana", tess);
    expect(await refused(setUp(ana, tess))).toBe("forbidden");
    await settings({ updates: true });
    const made = await setUp(ana, tess);
    expect(made.next).toBe(localDay(Date.now()));
  });

  it("a client is asked, answers, and the coach replies; nobody else reads it", async () => {
    const who = await client("Priya", tess);
    const { due } = await asked(who, tess);
    // Told when it opens: at once, for one set up on the day.
    await runMomentDateRelative(env, new Date());
    await ran("updateOpens", due);
    await until(async () => expect(await mailTo(who.email)).toHaveLength(1));
    expect((await mailTo(who.email))[0]).toMatchObject({
      subject: "Your update for Tess Walker is due today",
      text: expect.stringContaining("by 10:00 pm today"),
    });

    const before = await mine(who);
    expect(before.toSend).toMatchObject([{ id: due, state: "waiting", coach: "Tess Walker" }]);
    expect(before.toSend[0]?.questions).toHaveLength(4);
    expect(before.help.name).toBeTruthy();

    const answers = [
      { id: "training", number: 4 },
      { id: "sore", text: "Left knee, a fixture secret" },
    ];
    expect(await send(who, due, answers)).toMatchObject({ sent: true, late: false });
    // Sent again, by a tap that went through twice: the first one stays.
    expect(await send(who, due, [{ id: "training", number: 1 }])).toMatchObject({ sent: false });
    const after = await mine(who);
    expect(after.toSend).toEqual([]);
    expect(after.sent[0]?.answers).toMatchObject([
      { id: "training", number: 4, words: "How did training go?" },
      { id: "sleep" },
      { id: "sore", text: "Left knee, a fixture secret" },
      { id: "need" },
    ]);

    expect((await list(tess)).fresh.filter((f) => f.id === due)).toHaveLength(1);
    // Another coach, and an admin: no answer by their own list, the records or a reply.
    expect((await list(kai)).fresh.filter((f) => f.id === due)).toEqual([]);
    for (const other of [kai, admin]) {
      const seen = await run<{ items: { values: unknown }[] }>(
        "record.list",
        { object: "programs.updateanswer", limit: 100 },
        staff(other),
      ).catch(() => ({ items: [] }));
      expect(JSON.stringify(seen)).not.toContain("fixture secret");
      expect(
        await refused(run("x.programs.updateReply", { id: due, reply: "Hello" }, staff(other))),
      ).not.toBeNull();
    }
    // An assistant working for the coach reads none, by the tool or the records.
    const assistant = staff(tess, { actor: "assistant" });
    expect(await refused(run("x.programs.updates", {}, assistant))).not.toBeNull();
    const byAi = await run<unknown>(
      "record.list",
      { object: "programs.updateanswer", limit: 100 },
      assistant,
    ).catch(() => null);
    expect(JSON.stringify(byAi)).not.toContain("fixture secret");

    await run("x.programs.updateReply", { id: due, reply: "Rest that knee." }, staff(tess));
    await ran("updateReplied", due);
    expect((await mine(who)).sent[0]?.reply).toBe("Rest that knee.");
    await until(async () => expect(await mailTo(who.email)).toHaveLength(2));
    const reply = (await mailTo(who.email))[1];
    expect(reply?.subject).toBe("Tess Walker replied to your update");
    expect(reply?.text).not.toContain("knee");
    // Changed after: read by the client, and nobody is told twice.
    await run("x.programs.updateReply", { id: due, reply: "Rest it a week." }, staff(tess));
    expect((await mine(who)).sent[0]?.reply).toBe("Rest it a week.");
    const read = await list(tess);
    expect(read.fresh.some((f) => f.id === due)).toBe(false);
    expect(read.answered.some((f) => f.id === due)).toBe(true);

    // Nothing of an answer or a reply in the audit log, or in what search reads.
    for (const table of ["core_audit", "core_audit_changes", "core_events", "core_search"]) {
      const rows = await rawSql
        .all(
          `SELECT t::text AS row FROM ${table} t WHERE t::text ILIKE '%fixture secret%' OR t::text ILIKE '%rest that knee%'`,
        )
        .catch((error: Error) => {
          if (/does not exist/.test(error.message)) return [];
          throw error;
        });
      expect(rows, table).toEqual([]);
    }
  });

  it("changing the questions changes nothing asked or sent before", async () => {
    const who = await client("Noor", tess);
    const { setUp: made, due } = await asked(who, tess);
    const changed = [{ id: "training", kind: "rating", words: "A new question" }];
    await setUp(who, tess, { id: made.id, questions: changed });
    // Today's was asked already: it stays as it was asked.
    expect((await mine(who)).toSend[0]?.questions[0]?.words).toBe("How did training go?");
    await send(who, due, [{ id: "training", number: 5 }]);
    await putBack(due, 7);
    await setUp(who, tess, { id: made.id, questions: changed, hour: 21 });
    await until(async () => expect(await dues(who.personId)).toHaveLength(2));
    const now = await mine(who);
    expect(now.toSend[0]?.questions.map((q) => q.words)).toEqual(["A new question"]);
    expect(now.sent[0]?.answers.map((a) => a.words)).toEqual(READY_QUESTIONS.map((q) => q.words));
  });

  it("a paused client gets no reminder and no miss", async () => {
    const who = await client("Paused", tess);
    await subscription(who, "paused");
    const { due } = await asked(who, tess);
    await runMomentDateRelative(env, new Date());
    await ran("updateOpens", due);
    expect((await dues(who.personId))[0]?.state).toBe("excused");
    expect(await mailTo(who.email)).toEqual([]);
    // Paused after it was asked: excused at its hour.
    const later = await client("Pauses later", tess);
    const second = await asked(later, tess);
    await subscription(later, "paused");
    await passes(second.due);
    expect((await dues(later.personId))[0]?.state).toBe("excused");
    expect((await list(tess)).missed.map((m) => m.personId)).not.toContain(who.personId);
  });

  it("a week the coach is on leave does not count", async () => {
    const away = await coachAccount("On leave");
    const who = await client("Bea", away);
    const { due } = await asked(who, away);
    await rawSql.run(
      "INSERT INTO core_staff_away (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'leave', ?, ?, 'UTC', ?, ?)",
      unique("away"),
      away.id,
      new Date(Date.now() - DAY).toISOString(),
      new Date(Date.now() + DAY).toISOString(),
      admin.id,
      new Date().toISOString(),
    );
    await passes(due);
    expect((await dues(who.personId))[0]?.state).toBe("excused");
  });

  it("four missed in a row is one item, not four, and one notice; a late one ends it", async () => {
    await settings({ updatesNotice: true, updatesNoticeWords: "Tell us why within 7 days." });
    const coach = await coachAccount("Mo Reyes");
    const who = await client("Leaves it", coach);
    const missed = await misses(who, coach, 4);
    expect((await dues(who.personId)).map((d) => d.state)).toEqual(Array(4).fill("missed"));
    const items = (await list(coach, { only: "missed" })).missed;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: missed[3], count: 4, messagedOn: null });
    expect(items[0]?.words).toContain("Hi Leaves");
    // Told once, at the second; the notice once, at the fourth.
    expect(await told(coach)).toHaveLength(1);
    await ran("updateNoticed", missed[3] as string);
    await until(async () =>
      expect((await mailTo(who.email)).map((m) => m.text)).toEqual([
        expect.stringContaining("Tell us why within 7 days."),
      ]),
    );
    expect((await mine(who)).messages).toMatchObject([
      { coach: null, words: "Tell us why within 7 days." },
    ]);
    await settings({ updatesNotice: false });

    // The coach's own words. One the host would hold back is refused, and they stay on Today.
    for (const words of ["See www.example.com", "Ring me on 0400 123 456"]) {
      expect(
        await refused(run("x.programs.updateMessage", { id: missed[3], words }, staff(coach))),
      ).toBe("invalid_input");
    }
    expect((await list(coach, { only: "missed" })).missed[0]?.messagedOn).toBeNull();
    await run(
      "x.programs.updateMessage",
      { id: missed[3], words: "Hi, is everything OK?" },
      staff(coach),
    );
    await until(async () =>
      expect((await mailTo(who.email)).map((m) => m.subject)).toContain("A message from Mo Reyes"),
    );
    expect((await list(coach, { only: "missed" })).missed[0]?.messagedOn).toBeTruthy();

    // One excused no longer counts.
    await run("x.programs.updateExcuse", { ids: [missed[0]] }, staff(coach));
    expect((await list(coach, { only: "missed" })).missed[0]?.count).toBe(3);
    // Only the newest can still be sent; it is marked late and the run is over.
    expect(await refused(send(who, missed[2] as string))).toBe("conflict");
    expect(await send(who, missed[3] as string)).toMatchObject({ sent: true, late: true });
    expect((await list(coach, { only: "missed" })).missed).toEqual([]);
    expect((await mine(who)).sent[0]?.late).toBe(true);
  });

  it("a new coach reads only what is sent to them, until the client says yes to more", async () => {
    const who = await client("Changes coach", tess);
    const { setUp: made, due } = await asked(who, tess);
    await send(who, due, [{ id: "need", text: "For Tess alone" }]);
    await putBack(due, 7);
    const history = (coach: ActingUser) =>
      run<{ sent: { id: string }[] }>(
        "x.programs.updateHistory",
        { personId: who.personId },
        staff(coach),
      )
        .then((h) => h.sent.length)
        .catch(() => 0);
    expect(await history(tess)).toBe(1);

    await rawSql.run(
      "UPDATE x_programs_assignment SET state = 'finished' WHERE person = ?",
      who.personId,
    );
    await coachedBy(who.personId, kai);
    await setUp(who, kai, { id: made.id, hour: 21 });
    await until(async () => expect(await dues(who.personId)).toHaveLength(2));
    const second = (await dues(who.personId))[0]?.id as string;
    await send(who, second, [{ id: "need", text: "For Kai" }]);
    expect(await history(kai)).toBe(1);
    // The coach they had reads nothing any more.
    expect(await history(tess)).toBe(0);
    expect((await mine(who)).earlier).toEqual({
      coachId: kai.id,
      coach: "Kai Mercer",
      count: 1,
    });
    // Shown to the coach on their screen, never to whoever it is by then.
    const share = (coachId: string) => run("x.programs.updatesShare", { coachId }, as(who));
    expect(await refused(share(tess.id))).toBe("conflict");
    expect(await history(kai)).toBe(1);
    expect(await share(kai.id)).toEqual({ shared: 1 });
    expect(await history(kai)).toBe(2);
    expect((await mine(who)).earlier).toBeNull();
  });

  it("one sent after the coach changed goes to the new coach, and with no coach to nobody", async () => {
    const who = await client("Sends late", tess);
    const { due } = await asked(who, tess);
    await passes(due);
    // Their program ends before they send it.
    const over = () =>
      rawSql.run("UPDATE x_programs_assignment SET state = 'ended' WHERE person = ?", who.personId);
    await over();
    expect((await mine(who)).toSend).toEqual([]);
    expect(await refused(send(who, due, [{ id: "need", text: "Anyone?" }]))).toBe("forbidden");
    expect((await dues(who.personId))[0]?.state).toBe("missed");

    // A new coach, who did not ask for it: named on the card, and the one who reads it.
    await coachedBy(who.personId, kai);
    await until(async () => expect((await dues(who.personId))[0]?.coach).toBe(kai.id));
    expect((await mine(who)).toSend).toMatchObject([{ id: due, coach: "Kai Mercer" }]);
    expect(await send(who, due, [{ id: "need", text: "Talk to me" }])).toMatchObject({
      sent: true,
      coach: "Kai Mercer",
    });
    expect((await mine(who)).sent).toMatchObject([{ id: due, coach: "Kai Mercer" }]);
    expect((await list(kai)).fresh.map((f) => f.id)).toContain(due);
    expect((await list(tess)).fresh.map((f) => f.id)).not.toContain(due);

    // Sent before anything has put the new coach on it: theirs all the same.
    const quick = await client("Sends at once", tess);
    const second = await asked(quick, tess);
    await rawSql.run(
      "UPDATE x_programs_assignment SET coach = ? WHERE person = ?",
      kai.id,
      quick.personId,
    );
    expect((await mine(quick)).toSend).toMatchObject([{ id: second.due, coach: null }]);
    expect(await send(quick, second.due)).toMatchObject({ sent: true, coach: null });
    await ran("updateSent", second.due);
    expect((await mine(quick)).sent).toMatchObject([{ id: second.due, coach: "Kai Mercer" }]);
    expect((await list(kai)).fresh.map((f) => f.id)).toContain(second.due);
    expect((await list(tess)).fresh.map((f) => f.id)).not.toContain(second.due);
  });

  it("nobody under 18 is asked, and one marked later is not chased", async () => {
    const minor = (person: string) =>
      run("agreement.setMinor", { personId: person, minor: true }, staff());
    // Marked, or a child of somebody's: the coach is told, and nothing is set up.
    const marked = await client("Marked", tess);
    await minor(marked.personId);
    const linked = await client("Leo", tess);
    const parent = await client("Priya", tess);
    await run(
      "person.link.add",
      { guardianId: parent.personId, dependantId: linked.personId },
      staff(),
    );
    for (const child of [marked, linked]) {
      expect(await refused(setUp(child, tess))).toBe("forbidden");
      const seen = await run<{ adult: boolean }>(
        "x.programs.updateSetUps",
        { personId: child.personId },
        staff(tess),
      );
      expect(seen.adult).toBe(false);
    }

    // Marked after they were asked: nothing to send, the host takes no answer, and it is excused.
    const later = await client("Marked later", tess);
    const { setUp: made, due } = await asked(later, tess);
    await minor(later.personId);
    expect((await mine(later)).toSend).toEqual([]);
    expect(await refused(send(later, due, [{ id: "need", text: "A word" }]))).toBe("forbidden");
    expect(
      await rawSql.all("SELECT id FROM x_programs_updateanswer WHERE person = ?", later.personId),
    ).toEqual([]);
    await passes(due);
    expect((await dues(later.personId))[0]?.state).toBe("excused");
    expect((await list(tess, { only: "missed" })).missed.map((m) => m.personId)).not.toContain(
      later.personId,
    );
    // And their coach can still turn it off.
    await setUp(later, tess, { id: made.id, on: false });
  });

  it("made once a day for everyone on a plan, but not who has their own or no coach", async () => {
    const plan = await create("memberships.plan", {
      title: unique("Coached "),
    });
    const on = await client("On the plan", tess);
    const own = await client("Asked their own", tess);
    const { principal: alone } = await newCustomer(staff(), "nocoach");
    const child = await client("A child on it", tess);
    await run("agreement.setMinor", { personId: child.personId, minor: true }, staff());
    for (const person of [on.personId, own.personId, alone.personId, child.personId]) {
      await rawSql.run(
        "INSERT INTO x_memberships_membership (id, title, plan, person, status, created_at, updated_at) VALUES (?, 'Coached', ?, ?, 'active', ?, ?)",
        newId("record"),
        plan,
        person,
        new Date().toISOString(),
        new Date().toISOString(),
      );
    }
    await asked(own, tess);
    const save = {
      planId: plan,
      every: "day",
      day: "sun",
      hour: 22,
      questions: READY_QUESTIONS.slice(0, 3),
    };
    expect(await refused(run("x.programs.updatePlanSave", save, staff(tess)))).not.toBeNull();
    await run("x.programs.updatePlanSave", save, staff());
    // Today's, and tomorrow's: it is asked for at eight, which may be before the next daily run.
    await until(async () => expect(await dues(on.personId)).toHaveLength(2));
    expect((await mine(on)).toSend.map((d) => d.day)).toEqual([localDay(Date.now())]);
    // The daily runs, on the automations' own clock (UTC), make neither again.
    const three = Date.parse(`${new Date().toISOString().slice(0, 10)}T03:00:00Z`);
    await runAutomationCron(env, new Date(three));
    await runAutomationCron(env, new Date(three + 10 * MINUTE));
    await until(async () => {
      const runs = await rawSql.all<{ status: string }>(
        "SELECT status FROM core_automation_runs WHERE automation_id IN ('programs.updatesDaily', 'programs.planUpdatesDaily')",
      );
      expect(runs.map((r) => r.status)).toEqual(["completed", "completed"]);
    });
    expect(await dues(on.personId)).toHaveLength(2);
    // New questions go into tomorrow's; today's was asked already.
    const plans = await run<{ plans: { planId: string; setUp: { id: string } | null }[] }>(
      "x.programs.updatePlans",
      {},
      staff(),
    );
    const id = plans.plans.find((p) => p.planId === plan)?.setUp?.id;
    const questions = [{ id: "sleep", kind: "rating", words: "Slept well?" }];
    await run("x.programs.updatePlanSave", { ...save, id, questions }, staff());
    await until(async () => {
      const rows = await rawSql.all<{ q: string }>(
        "SELECT questions::text AS q FROM x_programs_updatedue WHERE person = ? ORDER BY due_at",
        on.personId,
      );
      expect(rows.map((r) => r.q.includes("Slept well?"))).toEqual([false, true]);
    });
    expect(await dues(own.personId)).toHaveLength(1);
    expect(await dues(alone.personId)).toEqual([]);
    expect(await dues(child.personId)).toEqual([]);
  });
});
