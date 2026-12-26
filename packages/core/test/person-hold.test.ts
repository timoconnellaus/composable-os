// On hold, and what one person can book (stage 146, ADRs 2060 to 2063), on a fixture class and
// booking: a held person is refused everywhere with one sentence (the member, a guardian, staff, an
// AI, the waitlist) and keeps their account; a hold is over on its minute with nothing run; the
// private note and the reason reach only who may read them; a child's hold does not stop the
// parent; a merge keeps a live hold and an erase removes it; the races a hold has with a booking;
// what one person can book; the emails; money owed. The shipped Bookings pack:
// apps/runner/test/bookings-hold.test.ts. Every clock is injected.
import { anywayFields, validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  coreRegistry,
  createInvoker,
  createRegistry,
  type InvocationContext,
  newId,
  OperationError,
  runWaitlistDue,
  ValidationError,
} from "../src/index.ts";
import { sendPersonStopMail } from "../src/person-stops/mail.ts";
import { personMay } from "../src/person-stops/may.ts";
import { errorForAudit } from "../src/pipeline/audit.ts";
import { mailDouble } from "./agreement-mail-double.ts";
import { fixtureOperations } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, createBuyer, outside, refusal } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { racingDatabase } from "./racing-database.ts";

const invoker = createInvoker(createRegistry([...coreRegistry.list(), ...fixtureOperations]));
const run = <T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: Parameters<typeof invoker.invokeByName>[2],
) => invoker.invokeByName(name, input, ctx) as Promise<T>;

const EXT = extId("hold");
const KIND = `${EXT}.kind`;
const KLASS = `${EXT}.klass`;
const BOOKING = `${EXT}.booking`;
const STATES = ["booked", "waiting", "cancelled", "left", "cancelled_by_us"];

const NOTE = "Fixture private note 7f2a";
const WHY = "You have a balance to talk about";
const NOW = "2026-03-05T00:00:00.000Z";
const SOON = "2026-03-07T08:00:00.000Z";
const LATER = "2026-03-20T08:00:00.000Z";
const UNTIL = "2026-03-10";
const ENDS = "2026-03-10T00:00:00.000Z";
const JUST_BEFORE = "2026-03-09T23:59:59.000Z";
const HELD = "Bookings are on hold until Tue 10 Mar.";
const HELD_WHY = `${HELD} ${WHY}. Message the business.`;

const fixture = (id: string) =>
  manifest(id, {
    objects: {
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: { type: "datetime", label: "Starts at" },
          zone: { type: "timezone", label: "Time zone" },
          kind: { type: "relation", label: "Kind", to: `${id}.kind` },
          places: { type: "number", label: "Places" },
        },
        capacity: { places: "places" },
        public: { read: ["name", "startsAt"] },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          klass: { type: "relation", label: "Class", to: `${id}.klass` },
          person: { type: "relation", label: "Person", to: "person" },
          madeBy: { type: "relation", label: "Made by", to: "person", readOnly: true },
          state: {
            type: "select",
            label: "State",
            options: STATES.map((value) => ({ value, label: value })),
          },
          promotedAt: { type: "datetime", label: "Promoted", readOnly: true },
          passedOverAt: { type: "datetime", label: "Passed over", readOnly: true },
          passedOverReason: { type: "text", label: "Why", readOnly: true },
          ...anywayFields(),
        },
        states: {
          field: "state",
          initial: "booked",
          create: { in: { waiting: ["staff", "customer"] } },
          moves: [
            { from: "waiting", to: "booked", by: ["host"] },
            { from: "waiting", to: "left", by: ["staff", "customer"], final: true },
            { from: "booked", to: "cancelled", by: ["staff", "customer"], final: true },
            { from: ["booked", "waiting"], to: "cancelled_by_us", by: ["host"], final: true },
          ],
        },
        claims: {
          on: "klass",
          confirmed: ["booked"],
          waitlist: {
            state: "waiting",
            promote: "booked",
            until: { at: "klass.startsAt", minutesBefore: 60 },
            promotedAt: "promotedAt",
            passedOverAt: "passedOverAt",
            passedOverReason: "passedOverReason",
          },
        },
        customer: {
          field: "person",
          read: ["person", "klass", "state"],
          write: ["klass", "state"],
          createOnly: ["klass"],
          guardians: { write: true, madeBy: "madeBy" },
        },
        personRules: {
          person: "person",
          enter: ["booked", "waiting"],
          at: "klass.startsAt",
          zone: "klass.zone",
          what: ["klass.kind"],
          cancel: "cancelled_by_us",
          anyway: "anywayRules",
        },
      },
    },
  });

const payments = paymentsDouble(() => undefined as never);
const mail = mailDouble(payments.runtime);
let admin: ActingUser;
let member: ActingUser;
let yoga: string;
let boxing: string;

const staff = (extra: Partial<InvocationContext> = {}, now = NOW) =>
  context(admin, { clock: () => new Date(now), integrations: mail.runtime, ...extra });
/** The pack's own tool booking someone in, as `calledBy` called it. */
const byTool = (calledBy = "human") =>
  staff({
    actor: "extension",
    origin: { surface: "extension", extensionId: EXT },
    extension: {
      id: EXT,
      tool: {
        name: "bookFor",
        humanOnly: false,
        permission: null,
        calledBy: { account: admin.id, actor: calledBy },
      },
      permissions: {
        read: [BOOKING, KLASS, "person"],
        write: [BOOKING],
        operations: [],
        modules: ["ops"],
      },
    },
  });
const as = (principal: CustomerPrincipal, now = NOW) =>
  outside(principal, { clock: () => new Date(now) });

async function klass(extra: Record<string, unknown> = {}) {
  const values = {
    name: unique("Class"),
    startsAt: SOON,
    zone: "UTC",
    kind: yoga,
    places: 10,
    ...extra,
  };
  return (await run<{ id: string }>("record.create", { object: KLASS, values }, staff())).id;
}
const book = (
  who: Buyer | string,
  k: string,
  {
    anyway,
    ctx = anyway ? byTool() : staff(),
    values = {},
  }: {
    ctx?: InvocationContext;
    values?: Record<string, unknown>;
    /** What a pack's tool writes when staff let someone past (`throughAnyway`). */
    anyway?: { rule?: string; reason?: string };
  } = {},
) =>
  run<{ id: string; values: Record<string, unknown> }>(
    "record.create",
    {
      object: BOOKING,
      values: {
        klass: k,
        person: typeof who === "string" ? who : who.principal.personId,
        ...values,
        ...(anyway
          ? {
              anywayRules: [anyway.rule ?? "person_on_hold"],
              ...(anyway.reason ? { anywayReason: anyway.reason } : {}),
            }
          : {}),
      },
    },
    ctx,
  );
/** The member's own booking (my.create), or a child's by their guardian. */
const bookOwn = (who: Buyer, k: string, now = NOW, forPersonId?: string) =>
  run<{ id: string }>(
    "fixture.myCreate",
    { object: BOOKING, values: { klass: k }, ...(forPersonId ? { forPersonId } : {}) },
    as(who.principal, now),
  );
const hold = (who: Buyer, extra: Record<string, unknown> = {}, ctx = staff()) =>
  run<{ id: string; cancelled: number }>(
    "person.hold.start",
    { personId: who.principal.personId, until: UNTIL, words: WHY, note: NOTE, ...extra },
    ctx,
  );
const values = async (id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object: BOOKING, id }, staff()))
    .values;
const buyer = (label = "held") => createBuyer(admin, label);
const link = (guardian: Buyer, child: Buyer) =>
  run(
    "person.link.add",
    { guardianId: guardian.principal.personId, dependantId: child.principal.personId },
    staff(),
  );
const sweep = (at: string) =>
  sendPersonStopMail({ db: db.query, integrations: mail.runtime, clock: () => new Date(at) });
const mailTo = (b: Buyer) => mail.delivered.filter((m) => m.to.includes(b.email));

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await reconcile(fixture(EXT));
  const connection = newId("connection");
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'email-send', 'org', ?, 'Mail', 'active', ?, ?, ?)",
    connection,
    admin.id,
    JSON.stringify([
      {
        key: "k1",
        url: "email-send://sender/crm%40example.com",
        pattern: "email-send://sender/:address",
        title: "Mail",
        tsType: "X",
        bindingName: "X",
      },
    ]),
    NOW,
    NOW,
  );
  await run("notification.updateDeliverySettings", { email: connection }, staff());
  const kind = async (name: string) =>
    (await run<{ id: string }>("record.create", { object: KIND, values: { name } }, staff())).id;
  [yoga, boxing] = [await kind("Yoga"), await kind("Boxing")];
}, 60_000);

it("an audit row keeps a private sentence's public half, through a pack's tool as well", () => {
  const refusal = {
    rule: "person_on_hold",
    steps: ["pay"],
    logged: { message: "Bookings are on hold.", details: { rule: "person_on_hold" } },
  };
  const own = new ValidationError(`Bookings are on hold. ${WHY}`, refusal);
  const byTool = new OperationError("extension_error", own.message, {
    tool: "book",
    details: refusal,
  });
  expect(errorForAudit(own)).toEqual({
    code: "invalid_input",
    message: "Bookings are on hold.",
    details: { rule: "person_on_hold" },
  });
  expect(errorForAudit(byTool)).toEqual({
    code: "extension_error",
    message: "Bookings are on hold.",
    details: { tool: "book", details: { rule: "person_on_hold" } },
  });
});

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(fixture("okhold")).issues).toEqual([]);
    const broken = fixture("badhold");
    const booking = (broken.objects as Record<string, Record<string, unknown>>).booking as {
      personRules: Record<string, unknown>;
    };
    booking.personRules = {
      person: "klass",
      enter: ["nope"],
      at: "klass.name",
      zone: "klass.startsAt",
      what: ["klass.name"],
      cancel: "cancelled",
      anyway: "name",
    };
    const paths = validateManifest(broken).issues.map((i) => i.path);
    for (const at of ["person", "enter", "at", "zone", "what.0", "cancel", "anyway"]) {
      expect(paths).toContain(`objects.booking.personRules.${at}`);
    }
  });
});

describe("a person on hold", () => {
  it("is refused everywhere with one sentence, and keeps their account", async () => {
    const who = await buyer();
    const k = await klass();
    await hold(who);

    // Themselves: booking, and joining a waitlist.
    expect(await refusal(bookOwn(who, k))).toMatchObject({
      message: HELD_WHY,
      details: { rule: "person_on_hold", until: ENDS, anyway: false },
    });
    const full = await klass({ places: 0 });
    const wait = run(
      "fixture.myCreate",
      { object: BOOKING, values: { klass: full, state: "waiting" } },
      as(who.principal),
    );
    expect((await refusal(wait)).message).toBe(HELD_WHY);

    // Staff who may set holds read why; staff who may not read only that they are on hold.
    expect(await refusal(book(who, k))).toMatchObject({
      message: HELD_WHY,
      details: { anyway: true },
    });
    const other = await refusal(
      book(who, k, { ctx: context(member, { clock: () => new Date(NOW) }) }),
    );
    expect(other.message).toBe(HELD);
    // A coach's page of them (`person.basics`) says so too, never why.
    const basics = await run<Record<string, unknown>>(
      "person.basics",
      { id: who.principal.personId },
      staff(),
    );
    expect(basics.onHold).toEqual({ book: false, until: ENDS, timezone: "UTC" });
    expect(JSON.stringify(basics)).not.toContain(WHY);

    // An AI reads that alone, and cannot book them anyway.
    const ai = staff({ actor: "mcp", origin: { surface: "mcp" } });
    expect(await refusal(book(who, k, { ctx: ai }))).toMatchObject({
      message: HELD,
      details: { anyway: false },
    });
    expect(
      (await refusal(book(who, k, { ctx: byTool("mcp"), anyway: { reason: "Asked to" } }))).code,
    ).toBe("forbidden");

    // Their account stays open: what they read, and what they may do.
    const may = await run<Record<string, unknown>>("me.may", {}, as(who.principal));
    expect(may).toMatchObject({
      book: false,
      comeIn: false,
      bookFrom: ENDS,
      message: HELD_WHY,
      steps: ["message"],
    });
    expect(may.doorMessage).toBe(
      `You can't come in until Tue 10 Mar. ${WHY}. Message the business.`,
    );
    await run("fixture.myList", { object: BOOKING }, as(who.principal));
    await run("me.attention", {}, as(who.principal));
  });

  it("is over on its minute, with nothing run", async () => {
    const who = await buyer();
    const k = await klass({ startsAt: LATER });
    await hold(who);
    expect((await refusal(bookOwn(who, k, JUST_BEFORE))).message).toBe(HELD_WHY);
    await bookOwn(who, k, ENDS);
  });

  it("is booked anyway by a person on the staff, with a reason that is kept", async () => {
    const who = await buyer();
    const k = await klass();
    await hold(who);
    expect(await refusal(book(who, k, { anyway: {} }))).toMatchObject({
      details: { rule: "anyway_reason" },
    });
    const made = await book(who, k, { anyway: { reason: "One last class" } });
    expect(await values(made.id)).toMatchObject({
      state: "booked",
      anywayReason: "One last class",
      anywayRules: ["person_on_hold"],
    });
    // Given to someone else, it was never about them: they are asked about afresh, and what was
    // said of the first is not kept.
    const give = (to: Buyer) =>
      run(
        "record.update",
        { object: BOOKING, id: made.id, values: { person: to.principal.personId } },
        staff(),
      );
    const alsoHeld = await buyer("also");
    await hold(alsoHeld);
    expect(await refusal(give(alsoHeld))).toMatchObject({
      details: { rule: "person_on_hold", anyway: false },
    });
    await give(await buyer("neither"));
    const given = await values(made.id);
    expect([given.anywayReason ?? null, given.anywayRules ?? []]).toEqual([null, []]);
  });

  it("several at once: the latest end wins, and the door is asked apart from bookings", async () => {
    const who = await buyer();
    const id = who.principal.personId;
    await hold(who, { covers: "door", until: undefined, words: undefined });
    let may = await personMay(db.query, id, NOW);
    expect(may).toMatchObject({ book: true, comeIn: false, comeInFrom: null });
    await hold(who, { covers: "bookings" });
    await hold(who, { covers: "bookings", until: "2026-03-15", words: "Second reason" });
    may = await personMay(db.query, id, NOW);
    expect(may).toMatchObject({ book: false, bookFrom: "2026-03-15T00:00:00.000Z" });
    expect(may.reasons.map((r) => r.covers)).toEqual(["door", "bookings", "bookings"]);
    // The first is over; the second still holds.
    may = await personMay(db.query, id, ENDS);
    expect(may.book).toBe(false);
    expect((await personMay(db.query, id, "2026-03-15T00:00:00.000Z")).book).toBe(true);
  });

  it("who is waiting is passed over when a place comes free, and stays waiting", async () => {
    const [first, second] = [await buyer("first"), await buyer("second")];
    const k = await klass({ places: 1 });
    const taken = await book(await buyer("taken"), k);
    const waiting = await book(first, k, { values: { state: "waiting" } });
    const next = await book(second, k, { values: { state: "waiting" } });
    await hold(first);
    await run(
      "record.update",
      { object: BOOKING, id: taken.id, values: { state: "cancelled" } },
      staff(),
    );
    await runWaitlistDue(db, { clock: () => new Date(NOW) });
    expect(await values(waiting.id)).toMatchObject({
      state: "waiting",
      passedOverReason: "on_hold",
    });
    await runWaitlistDue(db, { clock: () => new Date(NOW) });
    expect((await values(next.id)).state).toBe("booked");
  });

  it("put on a waitlist anyway, is moved in without being asked again", async () => {
    const who = await buyer();
    const k = await klass({ places: 1 });
    const taken = await book(await buyer("taken"), k);
    await hold(who);
    const waiting = await book(who, k, {
      values: { state: "waiting" },
      anyway: { reason: "Agreed with them" },
    });
    await run(
      "record.update",
      { object: BOOKING, id: taken.id, values: { state: "cancelled" } },
      staff(),
    );
    await runWaitlistDue(db, { clock: () => new Date(NOW) });
    expect(await values(waiting.id)).toMatchObject({
      state: "booked",
      anywayReason: "Agreed with them",
    });
  });
});

describe("a hold and a booking at the same moment", () => {
  it("a hold set after the check fails the booking", async () => {
    const who = await buyer();
    const k = await klass();
    const racing = racingDatabase(db, { beforeBatch: () => hold(who) });
    const error = await refusal(book(who, k, { ctx: staff({ db: racing.db }) }));
    expect(racing.fired).toBe(true);
    expect(error.code).toBe("conflict");
  });

  it("a booking made after the preview is not cancelled unseen", async () => {
    const who = await buyer();
    const made = await book(who, await klass());
    await book(who, await klass());
    const error = await refusal(hold(who, { cancelBookings: [made.id] }));
    expect(error).toMatchObject({ code: "conflict", details: { rule: "bookings_changed" } });
    expect((await personMay(db.query, who.principal.personId, NOW)).book).toBe(true);
  });
});

describe("starting one", () => {
  it("says what it does first, then cancels only what falls inside it", async () => {
    const who = await buyer();
    const [inside, waitingFor, after] = [
      await klass(),
      await klass({ places: 0 }),
      await klass({ startsAt: LATER }),
    ];
    const a = await book(who, inside);
    const b = await book(who, waitingFor, { values: { state: "waiting" } });
    const c = await book(who, after);
    const preview = await run<{
      bookings: { id: string; title: string }[];
      message: string;
      tells: string[];
    }>(
      "person.hold.preview",
      { personId: who.principal.personId, until: UNTIL, words: WHY, cancel: true },
      staff(),
    );
    expect(preview.bookings.map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
    expect(preview.bookings[0]?.title).toBe("Yoga");
    expect(preview.tells).toHaveLength(1);
    expect(preview.message).toBe(
      `Your bookings are on hold until Tue 10 Mar, and you can't come in until then. ${WHY}. We've cancelled the 2 bookings you had in that time. Everything comes back by itself. Message us if you'd like to talk about it.`,
    );
    const done = await hold(who, { cancelBookings: preview.bookings.map((x) => x.id) });
    expect(done.cancelled).toBe(2);
    expect((await values(a.id)).state).toBe("cancelled_by_us");
    expect((await values(b.id)).state).toBe("cancelled_by_us");
    expect((await values(c.id)).state).toBe("booked");
  });

  it("is a person's act with the right, and refuses a day that has come", async () => {
    const who = await buyer();
    const ai = staff({ actor: "mcp", origin: { surface: "mcp" } });
    expect((await refusal(hold(who, {}, ai))).code).toBe("forbidden");
    expect((await refusal(hold(who, {}, context(member) as never))).code).toBe("forbidden");
    expect((await refusal(hold(who, { until: "2026-03-05" }))).details).toMatchObject({
      rule: "until_past",
    });
  });
});

describe("who may read why", () => {
  it("the note is answered to a person with the right alone, and is in no log", async () => {
    const who = await buyer();
    const { id } = await hold(who, { message: "Fixture message" });
    const list = await run<{ items: Record<string, unknown>[] }>(
      "person.hold.list",
      { personId: who.principal.personId },
      staff(),
    );
    expect(list.items[0]).toMatchObject({ id, note: NOTE, words: WHY, live: true });
    // Not a coach without the right, an AI, or a customer.
    const personId = who.principal.personId;
    for (const ctx of [
      context(member),
      staff({ actor: "mcp", origin: { surface: "mcp" } }),
      as(who.principal),
    ]) {
      const error = await refusal(run("person.hold.list", { personId }, ctx as never));
      expect(["forbidden", "not_found", "unknown_operation"]).toContain(error.code);
    }
    // Nor in any answer they do get.
    const answers = JSON.stringify([
      await run(
        "person.may",
        { personIds: [personId] },
        context(member, { clock: () => new Date(NOW) }),
      ),
      await run("me.may", {}, as(who.principal)),
      await run("person.get", { id: personId }, context(member)),
      await refusal(bookOwn(who, await klass())),
    ]);
    expect(answers).not.toContain(NOTE);
    const staffSees = await run<{ items: Record<string, unknown>[] }>(
      "person.may",
      { personIds: [personId] },
      context(member, { clock: () => new Date(NOW) }),
    );
    expect(staffSees.items[0]).toMatchObject({ book: false, message: HELD });
    // Nor in the audit or the timeline.
    // The member's own refused booking is in the audit, which an admin's AI may read: it says they
    // are on hold, and not why.
    const refused = await rawSql.all(
      "SELECT * FROM core_audit WHERE error::text LIKE '%person_on_hold%'",
    );
    expect(JSON.stringify(refused)).toContain("Bookings are on hold until");
    // Nor by what to do about it: "pay" would say it is about money owed.
    expect(JSON.stringify(refused)).not.toMatch(/"steps":\s*\[\s*"|logged/);
    const logs = [
      ...(await rawSql.all("SELECT * FROM core_audit")),
      ...(await rawSql.all("SELECT * FROM core_activity")),
    ];
    expect(logs.length).toBeGreaterThan(1);
    expect(JSON.stringify(logs)).not.toContain(NOTE);
    expect(JSON.stringify(logs)).not.toContain(WHY);
  });

  it("a child on hold does not stop the parent, who is told why for the child", async () => {
    const [parent, child] = [await buyer("parent"), await buyer("child")];
    await link(parent, child);
    const k = await klass();
    await hold(child);
    await bookOwn(parent, k);
    const error = await refusal(bookOwn(parent, k, NOW, child.principal.personId));
    expect(error.message).toBe(HELD_WHY);
    const [mine, theirs] = [
      await run("me.may", {}, as(parent.principal)),
      await run("me.may", { forPersonId: child.principal.personId }, as(parent.principal)),
    ];
    expect(mine.book).toBe(true);
    expect(theirs.book).toBe(false);
    // Nobody else's child.
    const stranger = await buyer("stranger");
    const no = await refusal(
      run("me.may", { forPersonId: child.principal.personId }, as(stranger.principal)),
    );
    expect(no.code).toBe("not_found");
  });
});

describe("two people who are one, and one who is erased", () => {
  it("a merge keeps the live hold, and the limit in force", async () => {
    const [survivor, merged] = [await buyer("keep"), await buyer("goes")];
    // Two active accounts are never merged: the merged Person has none.
    await rawSql.run("DELETE FROM core_customer WHERE id = ?", merged.principal.customerId);
    await hold(merged);
    await run(
      "person.limit.set",
      { personId: merged.principal.personId, only: [{ object: KIND, id: yoga }] },
      staff(),
    );
    await run(
      "person.merge",
      { survivorId: survivor.principal.personId, mergedId: merged.principal.personId },
      staff(),
    );
    const may = await personMay(db.query, survivor.principal.personId, NOW);
    expect(may).toMatchObject({ book: false, limit: { only: [{ object: KIND, id: yoga }] } });
  });

  it("an erase removes the holds, the limit and the emails", async () => {
    const who = await buyer();
    const id = who.principal.personId;
    await hold(who, { message: "Fixture message" });
    await run("person.limit.set", { personId: id, only: [{ object: KIND, id: yoga }] }, staff());
    await run("person.erase", { id }, staff());
    for (const table of ["core_person_stop", "core_person_limit", "core_person_stop_mail"]) {
      expect(await rawSql.all(`SELECT * FROM ${table} WHERE person_id = ?`, id)).toEqual([]);
    }
  });
});

describe("what one person can book", () => {
  it("only chosen things, or only certain hours, until a day; staff may book it anyway", async () => {
    const who = await buyer();
    const personId = who.principal.personId;
    await run(
      "person.limit.set",
      {
        personId,
        only: [{ object: KIND, id: yoga }],
        hours: [{ days: [6], from: "08:00", to: "10:00" }],
        until: UNTIL,
      },
      staff(),
    );
    // 7 March 2026 is a Saturday: Yoga at 08:00 is inside both.
    await bookOwn(who, await klass());
    for (const outsideOf of [
      { kind: boxing },
      { startsAt: "2026-03-07T10:00:00.000Z" },
      { startsAt: "2026-03-08T08:00:00.000Z" },
      // 08:00 in UTC is the evening in Sydney: the hours are the class's own.
      { zone: "Australia/Sydney" },
    ]) {
      expect(await refusal(bookOwn(who, await klass(outsideOf)))).toMatchObject({
        message: "Talk to the desk before you book this one.",
        details: { rule: "person_limited" },
      });
    }
    const box = await klass({ kind: boxing });
    const made = await book(who, box, {
      anyway: { rule: "person_limited", reason: "A trial" },
    });
    expect(await values(made.id)).toMatchObject({ anywayRules: ["person_limited"] });
    // Over at its day, and at once when staff clear it.
    await bookOwn(who, await klass({ kind: boxing, startsAt: LATER }), ENDS);
    await run("person.limit.clear", { personId }, staff());
    await bookOwn(who, await klass({ kind: boxing }));
    // Someone else is not limited.
    await bookOwn(await buyer("other"), box);
  });
});

describe("the emails", () => {
  it("one when it starts, with staff's words, and one when it is over", async () => {
    const who = await buyer("mailed");
    await hold(who, { message: "Your bookings are on hold. Come and see us." });
    await sweep(NOW);
    expect(mailTo(who)).toHaveLength(1);
    expect(mailTo(who)[0]).toMatchObject({
      subject: "Your bookings are on hold",
      text: "Your bookings are on hold. Come and see us.",
    });
    await sweep(JUST_BEFORE);
    expect(mailTo(who)).toHaveLength(1);
    await sweep(ENDS);
    await sweep(ENDS);
    expect(mailTo(who)).toHaveLength(2);
    expect(mailTo(who)[1]?.subject).toBe("You can book and come in again");
    expect(JSON.stringify(mailTo(who))).not.toContain(NOTE);
  });

  it("nothing is said while another hold still stops them, and nobody is told unasked", async () => {
    const who = await buyer("twice");
    await hold(who, { message: "First" });
    await hold(who, { until: undefined });
    await sweep(NOW);
    await sweep(ENDS);
    expect(mailTo(who).map((m) => m.text)).toEqual(["First"]);
  });

  it("a hold ended before its first email went says nothing at all", async () => {
    const who = await buyer("undone");
    const { id } = await hold(who, { message: "Fixture" });
    await run("person.hold.end", { id }, staff());
    await sweep(ENDS);
    expect(mailTo(who)).toEqual([]);
    expect((await refusal(run("person.hold.end", { id }, staff()))).details).toMatchObject({
      rule: "person_hold_ended",
    });
  });
});

describe("money owed", () => {
  it("stops whoever owes it once the business says after how long, and is over when paid", async () => {
    const who = await buyer("owes");
    const personId = who.principal.personId;
    const k = await klass();
    const id = newId("order");
    await rawSql.run(
      `INSERT INTO core_order (id, person_id, state, currency, total, paid, placed_as, balance_due_at, created_at, updated_at)
       VALUES (?, ?, 'part_paid', 'AUD', 1000, 500, 'staff', '2026-02-20T00:00:00.000Z', ?, ?)`,
      id,
      personId,
      NOW,
      NOW,
    );
    // Off to start: a business already running keeps today's behaviour.
    expect(await run("person.hold.settings.get", {}, staff())).toEqual({
      owingDays: null,
      owingChildren: false,
      owingEntry: false,
    });
    expect((await personMay(db.query, personId, NOW)).book).toBe(true);
    await run("person.hold.settings.update", { owingDays: 7 }, staff());
    try {
      const error = await refusal(bookOwn(who, k));
      expect(error.message).toBe(
        "Bookings are on hold. $5.00 is owed. Pay it in your account and you can book again.",
      );
      expect(error.details.steps).toEqual(["pay"]);
      // They may still come in: only bookings stop.
      expect((await personMay(db.query, personId, NOW)).comeIn).toBe(true);
      await run("person.hold.settings.update", { owingDays: 14 }, staff());
      expect((await personMay(db.query, personId, NOW)).book).toBe(true);
      await run("person.hold.settings.update", { owingDays: 7 }, staff());
      await rawSql.run(
        "UPDATE core_order SET state = 'paid', version = version + 1 WHERE id = ?",
        id,
      );
      await bookOwn(who, k);
    } finally {
      await run("person.hold.settings.update", { owingDays: null }, staff());
    }
  });
});
