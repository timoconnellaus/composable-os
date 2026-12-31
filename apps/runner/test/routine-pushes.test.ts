// Alerts on the phone (stage 148, ADRs 2080 to 2083), through the real push gatekeeper module and
// its fake provider, with Bookings' own messages:
//   - every kind that has words for an alert makes one, to each phone the person is signed in on,
//     and asking again sends none twice; signing out of one phone stops that one;
//   - quiet hours hold a reminder until 7am; a cancelled class and a place that came free go at
//     once, also at 9:30 pm;
//   - an alert about a child goes to the parent's phone;
//   - "text only without the app" waits for the alert to be taken or refused, never sends both;
//   - a phone whose app is gone is forgotten; one the platform could not take is tried again;
//   - the person's own switch and the pack's are asked; a business with alerts off sends none;
//   - only the host's own alerts use the connection; no token or words are ever logged;
//   - a member of staff's notice reaches their phone, once, after quiet hours.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  jobsEventSink,
  newId,
  notifyStatements,
  type OutsideInvocationContext,
  prepareRoutineMail,
  refreshSchemaRegistry,
  releaseWaitingRoutineMessages,
  runNotificationDelivery,
  sendReadyPushes,
  sendReadyTexts,
} from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { env } from "@composable-os/db/testing/env";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fakePushLedger } from "../../../packages/gatekeeper-push/src/fake.ts";
import { REFUSED } from "../../../packages/gatekeeper-push/src/queue-class.ts";
import { fakeTextLedger } from "../../../packages/gatekeeper-text/src/fake.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";

const packFiles = (glob: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(glob)
      .map(([path, text]) => [path.split("/").pop() as string, text] as const)
      .filter(([name]) => name !== "vitest.config.ts"),
  );
const files: Record<string, Record<string, string>> = {
  programs: packFiles(
    import.meta.glob<string>("../../../packs/programs/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
  bookings: packFiles(
    import.meta.glob<string>("../../../packs/bookings/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
  memberships: packFiles(
    import.meta.glob<string>("../../../packs/memberships/*.ts", {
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
    { id: "bookings", version: "0.1.0" },
    { id: "memberships", version: "0.1.0" },
    { id: "programs", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const integrations = integrationRuntime(env);
const deps = { db: db.query, integrations };
const ledger = fakePushLedger();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SITE = "https://gym.example";
const ZONE = "Australia/Sydney";

/** An instant at a local time in Sydney, `days` from today there. */
const local = (days: number, clock: string) => {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(
    new Date(Date.now() + days * DAY),
  );
  const at = Date.parse(`${day}T${clock}:00+11:00`);
  const shown = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(at));
  return new Date(shown === clock ? at : at + HOUR).toISOString();
};

let admin: ActingUser;
let mailConnection: string;
let pushConnection: string;
let type: string;
const sink = jobsEventSink(jobScopeOf(env));
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
  events: sink,
  ...extra,
});
const as = (principal: CustomerPrincipal, sessionId?: string): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
  events: sink,
  ...(sessionId ? { origin: { surface: "client", sessionId } } : {}),
});
const run = <T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext | OutsideInvocationContext,
) => invokeByName(name, input, ctx) as Promise<T>;
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;

interface Row {
  id: string;
  channel: string;
  status: string;
  subject: string | null;
  body: string | null;
  error: string | null;
  wait_until: string | null;
  after_push_id: string | null;
}
const rowsOf = async (recordId: string, runId: string) =>
  Object.fromEntries(
    (
      await rawSql.all<Row>(
        "SELECT * FROM core_routine_mail WHERE record_id = ? AND run_id = ?",
        recordId,
        runId,
      )
    ).map((r) => [r.channel, r]),
  ) as Record<"email" | "push" | "text", Row>;

type Member = CustomerPrincipal & { email: string };
let numberSeq = 0;
async function member(label: string, options: { mobile?: boolean } = {}): Promise<Member> {
  const tag = unique(label).toLowerCase();
  const email = `${tag}@members.test`;
  const person = await run<{ id: string }>(
    "person.create",
    { givenName: `Given-${tag}`, emails: [{ email }] },
    staff(),
  );
  if (options.mobile) {
    numberSeq += 1;
    const digits = String((Date.now() + numberSeq) % 100_000_000).padStart(8, "0");
    await run(
      "person.update",
      { id: person.id, phones: [{ number: `04${digits}`, primary: true }] },
      staff(),
    );
  }
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?)",
    `cus_${tag}`,
    person.id,
    email,
    now,
    now,
  );
  return { kind: "customer", customerId: `cus_${tag}`, personId: person.id, email };
}

let tokenSeq = 0;
/** Signs the account in on a phone, as the app does, and turns its alerts on there. */
async function phone(who: Member | ActingUser, platform: "ios" | "android" = "ios") {
  const session = `dvs_${unique("p")}`;
  const now = new Date().toISOString();
  const customer = "customerId" in who;
  await rawSql.run(
    `INSERT INTO core_device_session (id, audience, ${customer ? "customer_id" : "user_id"}, device_name, access_hash,
       access_expires_at, refresh_hash, created_at, last_used_at) VALUES (?, ?, ?, 'Phone', ?, ?, ?, ?, ?)`,
    session,
    customer ? "customer" : "staff",
    customer ? who.customerId : who.id,
    unique("a"),
    now,
    unique("r"),
    now,
    now,
  );
  tokenSeq += 1;
  const token =
    platform === "ios"
      ? `${Date.now().toString(16)}${tokenSeq.toString(16)}`.padEnd(64, "0")
      : `android-token-${Date.now()}-${tokenSeq}`;
  await run(
    customer ? "me.phone.register" : "phone.register",
    { platform, token, appVersion: "1.0.0" },
    customer
      ? as(who, session)
      : staff({ user: who, origin: { surface: "client", sessionId: session } }),
  );
  return { token, session };
}

async function klass(startsAt = new Date(Date.now() + 2 * DAY).toISOString()): Promise<string> {
  return create("bookings.class", {
    classType: type,
    title: "Strength",
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    places: 10,
  });
}

async function booking(who: Member, startsAt?: string, forPersonId?: string) {
  const passType = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses: 10,
    validDays: 60,
    status: "on_sale",
  });
  await run(
    "x.memberships.givePass",
    { personId: forPersonId ?? who.personId, passTypeId: passType, reason: "Integration test" },
    staff(),
  );
  const out = await run<{ result: string; bookingId: string }>(
    "x.bookings.book",
    { classId: await klass(startsAt), ...(forPersonId ? { forPersonId } : {}) },
    as(who),
  );
  expect(out.result).toBe("booked");
  return out.bookingId;
}

const AUTOMATIONS = {
  confirmation: ["bookingConfirmed", { message: "booked" }],
  reminder: ["classReminder", { message: "reminder" }],
  cancellation: ["classCancelled", { values: { money: "membership" } }],
  change: [
    "classChanged",
    {
      message: "changed",
      values: {
        moved: false,
        notMoved: true,
        endChanged: false,
        roomChanged: true,
        stays: "booking",
        keep: true,
      },
    },
  ],
  waitingList: ["placeFree", { message: "placeFree" }],
} as const;

/** Prepares one of Bookings' messages at `now`, as its automation's run would. */
async function prepare(kind: keyof typeof AUTOMATIONS, bookingId: string, now = local(0, "12:00")) {
  const [automation, extra] = AUTOMATIONS[kind];
  const runId = newId("automationRun");
  const at = new Date().toISOString();
  await rawSql.run(
    `INSERT INTO core_automation_runs (id, automation_id, extension_id, trigger, record_object,
       record_id, status, started_at, updated_at)
     VALUES (?, ?, 'bookings', ?, 'bookings.booking', ?, 'running', ?, ?)`,
    runId,
    `bookings.${automation}`,
    JSON.stringify({ type: "record" }),
    bookingId,
    at,
    at,
  );
  await prepareRoutineMail(db.query, {
    extensionId: "bookings",
    automationId: `bookings.${automation}`,
    runId,
    connectionId: mailConnection,
    send: { kind, record: bookingId, ...extra },
    now,
  });
  return { runId, rows: await rowsOf(bookingId, runId) };
}

const shownOn = (...phones: { token: string }[]) =>
  ledger.shown().filter((s) => phones.some((p) => p.token === s.token));
const send = (row: Row, now = local(0, "12:00")) => sendReadyPushes(deps, { ids: [row.id], now });

const settings = (input: Record<string, unknown>) =>
  run("routineMail.settings.update", input, staff());
const channels = (text: boolean) =>
  Object.fromEntries(Object.keys(AUTOMATIONS).map((k) => [`bookings.${k}`, { text, push: true }]));

const SETTINGS = {
  siteOrigin: SITE,
  packs: { bookings: true },
  senderName: "Example Gym",
  quietZone: ZONE,
  channels: channels(true),
  textSegmentPriceMinor: 10,
  textLimitMinor: 1_000_000,
  textCountries: ["AU"],
};

const printed: string[] = [];

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  const connect = async (vendor: string, url: string) => {
    await run("integration.setVendor", { vendor, enabled: true }, staff());
    const made = await run<{ connection: { id: string } }>(
      "connection.create",
      { vendor, scope: "org" },
      staff(),
    );
    await run("connection.bindResource", { id: made.connection.id, url }, staff());
    return made.connection.id;
  };
  mailConnection = await connect(
    "email-send",
    `email-send://sender/${encodeURIComponent("gym@example.com")}`,
  );
  await connect("text", "text://sender");
  pushConnection = await connect("push", "push://app");
  await settings(SETTINGS);
  await run(
    "extensionSettings.update",
    { extension: "bookings", values: { bookingsUrl: `${SITE}/bookings` } },
    staff(),
  );
  type = await create("bookings.classtype", { name: unique("Strength") });
}, 120_000);

beforeEach(() => {
  ledger.clear();
  printed.length = 0;
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => {
      printed.push(args.map(String).join(" "));
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  // Whatever happened: no phone's token and no alert's words in the log.
  for (const s of ledger.shown()) {
    for (const line of printed) {
      expect(line).not.toContain(s.token);
      if (s.body) expect(line).not.toContain(s.body);
    }
  }
});

describe("an alert to a member's phones", { timeout: 60_000 }, () => {
  it("each kind makes one alert to every phone they are signed in on, never twice", async () => {
    const who = await member("two");
    const first = await phone(who);
    const second = await phone(who, "android");
    const id = await booking(who);
    for (const kind of Object.keys(AUTOMATIONS) as (keyof typeof AUTOMATIONS)[]) {
      ledger.clear();
      const { rows } = await prepare(kind, id);
      expect(rows.push.status).toBe("ready");
      await send(rows.push);
      await send(rows.push);
      expect(shownOn(first)).toHaveLength(1);
      expect(shownOn(second)).toHaveLength(1);
      const [alert] = shownOn(first);
      expect(alert?.title.length).toBeLessThanOrEqual(60);
      expect(alert?.body.length).toBeLessThanOrEqual(140);
      // What pressing it opens: this booking.
      expect(alert?.open).toEqual({ screen: "timetable", object: "bookings.booking", id });
    }
    // Settled, and its words not kept.
    const row = await rawSql.first<Row>(
      "SELECT * FROM core_routine_mail WHERE record_id = ? AND channel = 'push' ORDER BY created_at DESC",
      id,
    );
    expect(row).toMatchObject({ status: "sent", subject: null, body: null });
  });

  it("a send cut off half way is asked again and tells no phone twice", async () => {
    const who = await member("cut");
    const first = await phone(who);
    const { rows } = await prepare("confirmation", await booking(who));
    await send(rows.push);
    // As a process that stopped after the phone was told, before the row said so.
    await rawSql.run(
      "UPDATE core_routine_mail SET status = 'sending', subject = 'Booked', updated_at = ? WHERE id = ?",
      new Date(Date.parse(local(0, "12:00")) - HOUR).toISOString(),
      rows.push.id,
    );
    await send(rows.push);
    expect(shownOn(first)).toHaveLength(1);
  });

  it("signing out of one phone stops that one; a phone signed in as someone else is theirs", async () => {
    const who = await member("out");
    const gone = await phone(who);
    const kept = await phone(who);
    const id = await booking(who);
    await run("me.signOut", {}, as(who, gone.session));
    const { rows } = await prepare("confirmation", id);
    await send(rows.push);
    expect(shownOn(gone)).toHaveLength(0);
    expect(shownOn(kept)).toHaveLength(1);
    // The kept phone is now another member's.
    const other = await member("other");
    const session = `dvs_${unique("o")}`;
    const now = new Date().toISOString();
    await rawSql.run(
      `INSERT INTO core_device_session (id, audience, customer_id, device_name, access_hash, access_expires_at,
         refresh_hash, created_at, last_used_at) VALUES (?, 'customer', ?, 'Phone', ?, ?, ?, ?, ?)`,
      session,
      other.customerId,
      unique("a"),
      now,
      unique("r"),
      now,
      now,
    );
    await run("me.phone.register", { platform: "ios", token: kept.token }, as(other, session));
    const again = await prepare("reminder", id);
    expect(again.rows.push).toMatchObject({ status: "no_channel" });
    expect(shownOn(kept)).toHaveLength(1);
  });

  it("a cancelled class at 9:30 pm reaches the phone at once; a reminder waits for 7 am", async () => {
    const who = await member("night");
    const mine = await phone(who);
    const id = await booking(who, local(4, "18:00"));
    const late = local(1, "21:30");
    const cancelled = await prepare("cancellation", id, late);
    await send(cancelled.rows.push, late);
    expect(shownOn(mine).map((s) => s.title)).toEqual(["Class cancelled"]);

    // Nor can a place that came free wait: whoever books first gets it.
    const free = await prepare("waitingList", id, late);
    await send(free.rows.push, late);
    expect(shownOn(mine).map((s) => s.title)).toEqual(["Class cancelled", "A place is free"]);

    const reminder = await prepare("reminder", id, late);
    const sevenAm = local(2, "07:00");
    expect(reminder.rows.push).toMatchObject({ status: "waiting", wait_until: sevenAm });
    await send(reminder.rows.push, late);
    expect(shownOn(mine)).toHaveLength(2);
    await releaseWaitingRoutineMessages(db.query, sevenAm);
    await send(reminder.rows.push, sevenAm);
    expect(shownOn(mine)).toHaveLength(3);
  });

  it("an alert about a child goes to the parent's phone", async () => {
    const parent = await member("parent");
    const theirs = await phone(parent);
    const child = await run<{ id: string }>("person.create", { givenName: unique("Kid") }, staff());
    await run("person.link.add", { guardianId: parent.personId, dependantId: child.id }, staff());
    const { rows } = await prepare("confirmation", await booking(parent, undefined, child.id));
    await send(rows.push);
    expect(shownOn(theirs)).toHaveLength(1);
    expect(shownOn(theirs)[0]?.body).toMatch(/^Kid.*: Strength at /);
  });

  it("turned off by the member, or by the business, none is sent; no more than 20 a day", async () => {
    const who = await member("off");
    const mine = await phone(who);
    const id = await booking(who);
    const { rows } = await prepare("reminder", id);
    await run(
      "me.contact.setChoices",
      { choices: [{ scope: "bookings.reminder", channel: "push", value: "off" }] },
      as(who),
    );
    await send(rows.push);
    expect(shownOn(mine)).toHaveLength(0);
    expect((await prepare("reminder", id)).rows.push.status).toBe("stopped");

    const confirmed = await prepare("confirmation", id);
    await settings({
      channels: { ...channels(true), "bookings.confirmation": { text: true, push: false } },
    });
    await send(confirmed.rows.push);
    await settings({ channels: channels(true) });
    expect((await rowsOf(id, confirmed.runId)).push.status).toBe("off");

    const capped = await prepare("confirmation", id);
    for (let i = 0; i < 20; i++) {
      await rawSql.run(
        `INSERT INTO core_routine_mail (id, kind, message, extension_id, record_object, record_id, channel,
           recipient, recipient_key, recipient_rule, trigger_type, idempotency_key, routine, status,
           claimed_at, created_at, updated_at)
         VALUES (?, 'bookings.confirmation', 'booked', 'bookings', 'bookings.booking', ?, 'push', '', ?,
           'person', 'record', ?, TRUE, 'sent', ?, ?, ?)`,
        newId("routineMail"),
        id,
        `push:${who.personId}`,
        unique("k"),
        local(0, "11:00"),
        local(0, "11:00"),
        local(0, "11:00"),
      );
    }
    await send(capped.rows.push);
    expect((await rowsOf(id, capped.runId)).push.status).toBe("over_limit");
    expect(shownOn(mine)).toHaveLength(0);
  });

  it("a phone whose app is gone is forgotten; one that could not be reached is tried again", async () => {
    const who = await member("dead");
    const dead = await phone(who);
    const live = await phone(who);
    const id = await booking(who);
    ledger.answer(dead.token, "dead");
    ledger.answer(live.token, "later");
    const { rows, runId } = await prepare("confirmation", id);
    await send(rows.push);
    expect((await rowsOf(id, runId)).push.status).toBe("ready");
    ledger.answer(live.token, null);
    await send(rows.push);
    expect((await rowsOf(id, runId)).push.status).toBe("sent");
    expect(shownOn(live)).toHaveLength(1);
    expect(
      await rawSql.all(
        "SELECT d.id FROM core_push_device d JOIN core_device_session s ON s.id = d.session_id WHERE s.customer_id = ?",
        who.customerId,
      ),
    ).toHaveLength(1);
  });
});

describe("text only without the app (ADR 2081)", { timeout: 60_000 }, () => {
  const texts = async () => (await fakeTextLedger().sent()).length;

  it("the text waits for the alert: taken, no text; refused, the text goes", async () => {
    const who = await member("both", { mobile: true });
    const mine = await phone(who);
    const id = await booking(who);
    const noon = local(0, "12:00");

    const taken = await prepare("confirmation", id);
    expect(taken.rows.text).toMatchObject({ status: "waiting", after_push_id: taken.rows.push.id });
    const before = await texts();
    // Asked before the alert went: it waits.
    await sendReadyTexts(deps, { ids: [taken.rows.text.id], now: noon });
    expect((await rowsOf(id, taken.runId)).text.status).toBe("waiting");
    await send(taken.rows.push);
    await sendReadyTexts(deps, { ids: [taken.rows.text.id], now: noon });
    expect((await rowsOf(id, taken.runId)).text).toMatchObject({
      status: "no_channel",
      body: null,
      error: "reached by push (text only without the app)",
    });
    expect(await texts()).toBe(before);

    ledger.answer(mine.token, "refused");
    const refused = await prepare("confirmation", id);
    await send(refused.rows.push);
    expect((await rowsOf(id, refused.runId)).push.status).toBe("failed");
    await sendReadyTexts(deps, { ids: [refused.rows.text.id], now: noon });
    expect((await rowsOf(id, refused.runId)).text.status).toBe("sent");
    expect(await texts()).toBe(before + 1);
  });

  it("taken by one phone and never by the other: it was sent, and no text goes", async () => {
    const who = await member("half", { mobile: true });
    const [good, off] = [await phone(who), await phone(who)];
    ledger.answer(off.token, "later");
    const id = await booking(who);
    const noon = local(0, "12:00");
    const { rows, runId } = await prepare("confirmation", id);
    await send(rows.push, noon);
    expect((await rowsOf(id, runId)).push.status).toBe("ready");
    // Its row was made just now, whatever time the test says: past its ten minutes.
    const over = new Date(Math.max(Date.now(), Date.parse(noon)) + 11 * 60_000).toISOString();
    await send(rows.push, over);
    expect((await rowsOf(id, runId)).push.status).toBe("sent");
    expect(shownOn(good)).toHaveLength(1);
    const before = await texts();
    await sendReadyTexts(deps, { ids: [rows.text.id], now: over });
    expect((await rowsOf(id, runId)).text.status).toBe("no_channel");
    expect(await texts()).toBe(before);
  });

  it("a text released at night by an alert that failed waits for 7 am", async () => {
    const who = await member("late-text", { mobile: true });
    const mine = await phone(who);
    ledger.answer(mine.token, "refused");
    const id = await booking(who, local(5, "18:00"));
    const late = local(1, "21:30");
    const { rows, runId } = await prepare("cancellation", id, late);
    await send(rows.push, late);
    await sendReadyTexts(deps, { ids: [rows.text.id], now: late });
    expect((await rowsOf(id, runId)).text).toMatchObject({
      status: "waiting",
      wait_until: local(2, "07:00"),
      after_push_id: null,
    });
  });

  it("a business that texts everyone sends both", async () => {
    await settings({ textOnlyWithoutApp: false });
    const who = await member("everyone", { mobile: true });
    await phone(who);
    const { rows } = await prepare("confirmation", await booking(who));
    await settings({ textOnlyWithoutApp: true });
    expect(rows.text).toMatchObject({ status: "ready", after_push_id: null });
  });
});

describe("the ways a kind goes (ADR 2082)", { timeout: 60_000 }, () => {
  type Ways = { kinds: { id: string; channels: { channel: string; on: boolean }[] }[] };
  const ways = async (kind: string) => {
    const { kinds } = await run<Ways>("routineMail.get", {}, staff());
    const found = kinds.find((k) => k.id === `bookings.${kind}`)?.channels ?? [];
    return found.filter((c) => c.on).map((c) => c.channel);
  };

  it("a reminder may go without its email, but only to whom the app or a text can reach", async () => {
    await settings({
      channels: { "bookings.reminder": { email: false, text: false, push: true } },
    });
    expect(await ways("reminder")).toEqual(["push"]);
    const [withApp, without] = [await member("app"), await member("mail")];
    await phone(withApp);
    const app = await prepare("reminder", await booking(withApp));
    expect(app.rows.push).toMatchObject({ status: "ready" });
    expect(app.rows.email).toBeUndefined();
    const mail = await prepare("reminder", await booking(without));
    expect(mail.rows.push).toMatchObject({ status: "no_channel" });
    expect(mail.rows.email).toMatchObject({ status: "ready" });
    // Signed in on the app, but its alerts are turned off for reminders: the email goes.
    const optedOut = await member("optedout");
    await phone(optedOut);
    await run(
      "me.contact.setChoices",
      { choices: [{ scope: "bookings.reminder", channel: "push", value: "off" }] },
      as(optedOut),
    );
    const off = await prepare("reminder", await booking(optedOut));
    expect(off.rows.push).toMatchObject({ status: "stopped" });
    expect(off.rows.email).toMatchObject({ status: "ready" });
    // Words nobody stands behind: no alert goes, and the email is there for a person to decide.
    const heldFor = await member("heldfor");
    await phone(heldFor);
    const heldId = await booking(heldFor);
    const { values } = await run<{ values: { class: string } }>(
      "record.get",
      { object: "bookings.booking", id: heldId },
      staff(),
    );
    await run(
      "record.update",
      { object: "bookings.class", id: values.class, values: { title: "See www.example.com" } },
      staff(),
    );
    const held = await prepare("reminder", heldId);
    expect(held.rows.push).toMatchObject({ status: "held" });
    expect(held.rows.email).toBeDefined();
    await settings({ channels: { "bookings.reminder": { email: true, text: true } } });
  });

  it("what is about a booking is always emailed while it is on", async () => {
    await expect(
      settings({ channels: { "bookings.confirmation": { email: false } } }),
    ).rejects.toThrow(/always emailed/);
  });

  it("a pack turned on starts with the app beside email, and keeps what an admin chose", async () => {
    await rawSql.run("DELETE FROM core_settings WHERE key = 'routine_mail'");
    // With no zone for quiet hours, email only.
    await settings({ packs: { bookings: true } });
    expect(await ways("confirmation")).toEqual(["email"]);
    await settings({ packs: { bookings: false } });
    await settings({
      packs: { bookings: true },
      quietZone: ZONE,
      channels: { "bookings.reminder": { push: false } },
    });
    expect((await ways("confirmation")).sort()).toEqual(["email", "push"]);
    expect(await ways("reminder")).toEqual(["email"]);
    await settings(SETTINGS);
  });
});

describe("who may send an alert (ADR 2080)", { timeout: 60_000 }, () => {
  it("a person, an AI and an automation are refused by the connection", async () => {
    const who = await member("caller");
    const mine = await phone(who);
    const [bound] = await rawSql.all<{ resources: unknown }>(
      "SELECT resources FROM core_integration_connection WHERE id = ?",
      pushConnection,
    );
    const resources = (
      typeof bound?.resources === "string" ? JSON.parse(bound.resources) : bound?.resources
    ) as { key: string }[];
    for (const actor of ["human", "assistant", "mcp", "automation"] as const) {
      await expect(
        integrations.call({
          connectionId: pushConnection,
          resource: resources[0]?.key as string,
          method: "send",
          args: [
            {
              phones: [{ id: "pud_1", platform: "ios", token: mine.token }],
              title: "Hello",
              body: "",
              open: null,
              idempotencyKey: unique("k"),
            },
          ],
          caller: {
            actor,
            userId: admin.id,
            userName: admin.name,
            role: "admin",
            origin: { surface: "ui" },
          },
        }),
      ).rejects.toThrow(REFUSED);
    }
    expect(shownOn(mine)).toHaveLength(0);
  });

  it("a policy that lets nothing out on its own stops the alert, and says so", async () => {
    const who = await member("policy");
    const mine = await phone(who);
    const { rows, runId } = await prepare("confirmation", await booking(who));
    await setPreset("cautious");
    try {
      await send(rows.push);
    } finally {
      await setPreset("balanced");
    }
    const after = await rawSql.first<Row>(
      "SELECT * FROM core_routine_mail WHERE run_id = ? AND channel = 'push'",
      runId,
    );
    expect(after?.status).toBe("denied");
    expect(shownOn(mine)).toHaveLength(0);
  });
});

describe("a member of staff's notices (ADR 2083)", { timeout: 60_000 }, () => {
  const tick = (now: string) =>
    runNotificationDelivery({
      db: db.query,
      now: new Date(now),
      appOrigin: null,
      integrations,
      callIntegration: async () => {
        throw new Error("no email or Slack here");
      },
    });
  const notify = async (title: string, at: string, humanOnly = false) => {
    const plan = await notifyStatements(
      db.query,
      {
        to: [{ userId: admin.id }],
        type: "system.message",
        title,
        body: "Private words",
        humanOnly,
        source: { actor: "system" },
      },
      at,
    );
    await db.batch(plan.statements);
  };

  it("a chosen kind reaches the phone once, waits for the morning, and shows no body", async () => {
    const mine = await phone(admin);
    await run("notification.setPreferences", { channels: { "system.message": ["push"] } }, staff());
    await tick(local(2, "21:00"));
    await notify("Rowing class is short a coach", local(2, "21:29"));
    await tick(local(2, "21:31"));
    expect(shownOn(mine)).toHaveLength(0);
    await tick(local(3, "07:01"));
    await tick(local(3, "07:02"));
    expect(shownOn(mine)).toMatchObject([
      { title: "Messages", body: "Rowing class is short a coach" },
    ]);
    // One meant for them alone does not show even its title.
    await notify("Someone's signed form", local(3, "12:00"), true);
    await tick(local(3, "12:01"));
    expect(shownOn(mine)[1]).toMatchObject({
      title: "You have a new notice",
      body: "Open the app to read it.",
    });
  });
});
