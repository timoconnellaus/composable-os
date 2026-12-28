// Stage 180 (ADRs 2400 to 2402): warnings, suspensions and set fees in the host, on a fixture plan
// whose payments a small provider keeps. The bookings a suspension takes and gives back are on the
// shipped Bookings pack: apps/runner/test/bookings-warnings.test.ts. The clock is each test's own.
//
// What is checked, by the spec's "Done when":
//   - a 3rd warning inside 12 months offers a suspension, one inside 13 does not once the first is old
//   - a suspended parent's child keeps their payments, and may still book
//   - what happened, its photo and who gave it never reach the person, an AI or other staff
//   - a membership the business ends, ends on its day; "can't join again" holds until let back
//   - a set fee waits for the next payment, is told first, and comes off when taken back
import { jsonColumn } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  addPeriods,
  memoryEventSink,
  newId,
  type ProviderInvoice,
  type ProviderSubscription,
  runWarningSweep,
  sendPersonStopMail,
  sendWarningMail,
} from "../src/index.ts";
import { personMay } from "../src/person-stops/may.ts";
import { monthsBefore } from "../src/warnings/store.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";

const GYM = extId("warnings");
const PLAN = `${GYM}.plan`;
const RULE = `${GYM}.houserule`;
const NOTE = "Fixture private note 4e81";
const TUESDAY = "2027-02-02T09:00:00.000Z";
const DAY = 86_400_000;
const FOB = { id: "lost-fob", name: "Lost fob", amount: 2500, minutes: null };
const LATE = { id: "late-pick-up", name: "Late pick-up", amount: 1500, minutes: 15 };

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { runtime, gw } = payments;
let admin: ActingUser;
let manager: ActingUser;
let coach: ActingUser;
let desk: ActingUser;
let priya: Buyer;
let rule: { object: string; id: string };
let bought: { plan: string; price: string };
let now = TUESDAY;
const clock = () => new Date(now);
const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();

const staff = (user = admin) => context(user, { integrations: runtime, events, clock });
const asManager = () => staff(manager);
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });

interface Preview {
  nth: number;
  step: { does: string; days: number | null; until: string | null };
  mayDecide: boolean;
  tells: string[];
  child: boolean;
  payments: { title: string; ok: boolean; why: string | null }[];
  lastPaid: { left: number } | null;
  fee: { title: string; amount: number } | null;
  message: string | null;
  barred: boolean;
}
interface Given {
  id: string;
  until: string | null;
  payments: { title: string; ok: boolean; why: string | null }[];
  book?: boolean;
  comeIn?: boolean;
  stillEnded?: string[];
  charge: { state: string; orderId: string | null } | null;
}
interface Listed {
  items: {
    id: string;
    does: string;
    note: string | null;
    counts: boolean;
    live: boolean;
    waiting: boolean;
    ending: string | null;
    barred: boolean;
    after: { book: boolean; comeIn: boolean; payments: boolean } | null;
    messages: { byStaff: boolean; name: string; words: string }[];
  }[];
  mayDecide: boolean;
}
interface Mine {
  items: {
    id: string;
    does: string;
    person: { name: string; self: boolean };
    about: string | null;
    told: string | null;
    live: boolean;
    takenBackAt: string | null;
    messages: { mine: boolean; name: string | null; words: string }[];
  }[];
}
const preview = (personId: string, more: Record<string, unknown> = {}, ctx = staff()) =>
  run<Preview>("warning.preview", { personId, ...more }, ctx);
const give = (personId: string, does: string, more: Record<string, unknown> = {}, ctx = staff()) =>
  run<Given>(
    "warning.give",
    { personId, does, rule, note: NOTE, ...(does === "note" ? {} : { message: "Told." }), ...more },
    ctx,
  );
const list = (personId: string, ctx = staff()) => run<Listed>("warning.list", { personId }, ctx);
const mine = (buyer: Buyer) => run<Mine>("me.warnings", {}, as(buyer));
const settings = (change: Record<string, unknown>) =>
  run("warning.settings.update", change, context(admin));
const idOf = (buyer: Buyer) => buyer.principal.personId;
const may = (person: string) => personMay(db.query, person, now);

const event = async (
  sub: ProviderSubscription,
  trigger: "checkout_completed" | "invoice_paid" | "updated" | "deleted",
  invoice?: ProviderInvoice,
) =>
  payments.deliver(
    {
      kind: "subscription",
      provider: "fake",
      eventId: `fevt_${unique("s")}`,
      trigger,
      subscription: sub,
      ...(invoice ? { invoice } : {}),
      occurredAt: now,
    } as Parameters<typeof payments.deliver>[0],
    clock,
  );

/** A running subscription: started, its page paid. */
async function join(buyer: Buyer, more: Record<string, unknown> = {}) {
  const { subscriptionId: id } = await run<{ subscriptionId: string }>(
    "subscription.start",
    {
      plan: { object: PLAN, id: bought.plan },
      priceId: bought.price,
      returnUrl: "https://gym.example.com/account",
      ...more,
    },
    as(buyer),
  );
  const sub: ProviderSubscription = {
    provider: "fake",
    ref: `fsub_${id}`,
    customerRef: `fcus_${id}`,
    subscriptionId: id,
    status: "active",
    amount: 6200,
    currency: CURRENCY,
    interval: "week",
    intervalCount: 2,
    cancelAtPeriodEnd: false,
    cancelAt: null,
    trialEnd: null,
    currentPeriodStart: now,
    currentPeriodEnd: addPeriods(now, "week", 2),
    canceledAt: null,
    endedAt: null,
    endReason: null,
    observedAt: now,
  } as ProviderSubscription;
  await event(sub, "checkout_completed");
  await event({ ...sub, observedAt: plusDays(now, 0.0001) }, "invoice_paid", {
    ref: `fin_${id}`,
    status: "paid",
    amountPaid: 6200,
    amountDue: 6200,
    currency: CURRENCY,
    paymentRef: `fpi_${id}`,
    periodStart: now,
    periodEnd: sub.currentPeriodEnd,
    billingReason: "subscription_create",
    attemptCount: 1,
    nextAttemptAt: null,
    hostedUrl: null,
  } as ProviderInvoice);
  return { id, sub };
}

/** The provider's own event: the subscription as it is there now. */
const becomes = (own: { sub: ProviderSubscription }, status: "paused" | "active" | "canceled") =>
  event(
    {
      ...own.sub,
      status,
      ...(status === "canceled" ? { endedAt: now } : {}),
      observedAt: plusDays(now, 0.01),
    } as ProviderSubscription,
    status === "canceled" ? "deleted" : "updated",
  );
const suspend = (more: Record<string, unknown> = {}, buyer = priya) =>
  give(idOf(buyer), "suspend", { until: "2027-02-16", ...more });
const end = (id: string) => run<Given>("warning.end", { id }, staff());
const takeBack = (id: string) => run<Given>("warning.takeBack", { id }, staff());
const sweep = () => runWarningSweep(db, { integrations: runtime, events, clock });
/** What was asked of the provider for one subscription, in order: "until" of a moved end, or "now". */
const asksOf = (own: { id: string }) =>
  gw.changes
    .filter((c) => c.request.subscriptionId === own.id)
    .map((c) => ({ method: c.method.replace("Subscription", ""), until: c.request.until ?? null }));
const waitingApprovals = async (own: { id: string }) =>
  rawSql.all<{ id: string; status: string }>(
    `SELECT p.id, p.status FROM core_pending_action p
      WHERE p.id IN (SELECT approval_id FROM core_subscription_change WHERE subscription_id = ?)
        OR p.id IN (SELECT asked ->> ? FROM core_warning)`,
    own.id,
    own.id,
  );
const decide = (id: string, status: "applied" | "rejected") =>
  rawSql.run("UPDATE core_pending_action SET status = ? WHERE id = ?", status, id);
const takenBackWords = async (id: string) =>
  (
    await rawSql.first<{ words: string }>(
      "SELECT words FROM core_warning_mail WHERE warning_id = ? AND what = 'taken_back'",
      id,
    )
  )?.words;
const noticesOf = async (key: string) =>
  rawSql.all<{ title: string; body: string }>(
    "SELECT title, body FROM core_notifications WHERE user_id = ? AND dedupe_key LIKE ?",
    admin.id,
    `${key}%`,
  );

const calls = (method: string) =>
  gw.changes.filter((c) => c.method === method).map((c) => c.request);
const subState = async (id: string) =>
  (await rawSql.first<{ state: string }>("SELECT state FROM core_subscription WHERE id = ?", id))
    ?.state;
const mailTo = (buyer: Buyer) =>
  gw.emails.filter((m) => m.to.includes(buyer.email) && !/order/.test(m.subject));
const send = async () => {
  const deps = { db: db.query, integrations: runtime, clock };
  await sendWarningMail(deps);
  await sendPersonStopMail(deps);
};
const newChild = async (parent: Buyer) => {
  const { id } = await run<{ id: string }>(
    "person.create",
    { givenName: "Leo", familyName: unique("Nair"), birthDate: "2017-05-01" },
    staff(),
  );
  await run("person.link.add", { guardianId: idOf(parent), dependantId: id }, staff());
  return id;
};

beforeAll(async () => {
  [admin, manager, coach, desk] = await Promise.all([
    createUser("admin"),
    createUser("member"),
    createUser("member"),
    createUser("member"),
  ]);
  await rawSql.run(
    "UPDATE core_user SET granted_permissions = ? WHERE id = ?",
    JSON.stringify(["people:hold"]),
    desk.id,
  );
  await run("user.setManager", { id: manager.id, manager: true }, context(admin));
  const m = planPricesFixture(GYM);
  (m.objects as Record<string, unknown>).houserule = {
    label: "House rule",
    plural: "House rules",
    titleField: "rule",
    fields: { rule: { type: "text", label: "Rule", required: true } },
    houseRules: true,
  };
  expect(validateManifest(m).issues).toEqual([]);
  await reconcile(m);
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    GYM,
    jsonColumn(m),
    admin.id,
    at,
    at,
  );
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    context(admin),
  );
  await payments.connect(admin.id);
  gw.approvalsUntil = "2027-12-31T00:00:00.000Z";
  const connection = newId("connection");
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'email-send', 'org', ?, 'Mail', 'active', ?, ?, ?)",
    connection,
    admin.id,
    JSON.stringify([
      {
        key: "k1",
        url: "email-send://sender/gym%40example.com",
        pattern: "email-send://sender/:address",
        title: "Mail",
        tsType: "X",
        bindingName: "X",
      },
    ]),
    at,
    at,
  );
  await run("notification.updateDeliverySettings", { email: connection }, context(admin));
  events = memoryEventSink();
  const make = async (object: string, values: Record<string, unknown>) =>
    (await run<{ id: string }>("record.create", { object: `${GYM}.${object}`, values }, staff()))
      .id;
  rule = { object: RULE, id: await make("houserule", { rule: "Put your weights away" }) };
  const plan = await make("plan", { title: "Unlimited", status: "on_sale", uses: 3 });
  bought = {
    plan,
    price: await make("price", {
      title: "62",
      plan,
      amount: 62,
      unit: "week",
      count: 2,
      lengthUnit: "none",
      shown: "shown",
    }),
  };
});

beforeEach(async () => {
  events = memoryEventSink();
  now = TUESDAY;
  // The hourly step is for everybody: an earlier test's people have nothing left for it.
  await rawSql.run("UPDATE core_warning SET stops_payments = false, asked = '{}'");
  await rawSql.run("UPDATE core_warning SET ending = 'done' WHERE ending = 'due'");
  await rawSql.run("UPDATE core_subscription_change SET suspended = false WHERE suspended");
  priya = await createBuyer(admin, unique("priya"));
  await settings({
    steps: [{ does: "warn" }, { does: "warn" }, { does: "suspend", days: 14 }],
    months: 12,
    payments: "stop",
    who: "owner",
    fees: [FOB, LATE],
  });
});

describe("the steps", () => {
  it("offer a suspension the 3rd time in 12 months, and not once the first is too old", async () => {
    const id = idOf(priya);
    expect(await preview(id)).toMatchObject({ nth: 1, step: { does: "warn" }, mayDecide: true });
    await give(id, "warn");
    now = "2027-08-02T09:00:00.000Z";
    await give(id, "warn");
    // What was only written down does not count, nor does a fee.
    await give(id, "note");
    await give(id, "fee", { fee: { id: FOB.id } });
    // Twelve months less a day after the first.
    now = "2028-02-01T09:00:00.000Z";
    expect(await preview(id)).toMatchObject({
      nth: 3,
      step: { does: "suspend", days: 14, until: "2028-02-15" },
    });
    // Thirteen months after it: the first no longer counts.
    now = "2028-03-02T09:00:00.000Z";
    expect(await preview(id)).toMatchObject({ nth: 2, step: { does: "warn" } });
    expect((await list(id)).items.map((w) => [w.does, w.counts])).toEqual([
      ["fee", false],
      ["note", false],
      ["warn", true],
      ["warn", false],
    ]);
    await settings({ months: null });
    expect(await preview(id)).toMatchObject({ nth: 3 });
  });

  it("repeat the last one, and leave out what was taken back", async () => {
    const id = idOf(priya);
    await settings({ steps: [{ does: "warn" }, { does: "ask" }] });
    const first = await give(id, "warn");
    await give(id, "warn");
    await give(id, "warn");
    expect(await preview(id)).toMatchObject({ nth: 4, step: { does: "ask" } });
    await run("warning.takeBack", { id: first.id }, staff());
    expect(await preview(id)).toMatchObject({ nth: 3 });
  });

  it("count months by the calendar", () => {
    expect(monthsBefore("2027-03-31T10:00:00.000Z", 1)).toBe("2027-02-28T10:00:00.000Z");
    expect(monthsBefore("2027-02-02T09:00:00.000Z", 12)).toBe("2026-02-02T09:00:00.000Z");
  });

  it("start as warn, warn, two weeks off, and are an owner's to change", async () => {
    await rawSql.run("DELETE FROM core_settings WHERE key LIKE 'warning_%'");
    expect(await run("warning.settings.get", {}, asManager())).toMatchObject({
      steps: [{ does: "warn" }, { does: "warn" }, { does: "suspend", days: 14 }],
      months: 12,
      payments: "stop",
      who: "owner",
      fees: [],
    });
    expect((await refusal(run("warning.settings.update", { months: 6 }, asManager()))).code).toBe(
      "forbidden",
    );
    const ai = context(admin, { actor: "mcp", origin: { surface: "mcp" } });
    expect((await refusal(run("warning.settings.update", { months: 6 }, ai))).code).toBe(
      "forbidden",
    );
  });
});

describe("a warning", () => {
  it("is written ready in plain words, emailed, and read in their account with no private word", async () => {
    const id = idOf(priya);
    const ready = await preview(id, { does: "warn", rule });
    expect(ready.message).toBe(
      "This is about our house rule: Put your weights away. This is a warning. If you see it " +
        "differently, tell us your side in your account, under Warnings.",
    );
    const { id: warning } = await give(id, "warn", { message: ready.message });
    expect(await preview(id, { does: "warn", rule })).toMatchObject({
      message: expect.stringContaining("If it happens again, you're suspended for 2 weeks."),
    });
    await give(id, "note");
    await send();
    expect(mailTo(priya)).toMatchObject([{ subject: "A warning", text: ready.message }]);
    const { items } = await mine(priya);
    // The one only written down is not theirs to read.
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: warning,
      does: "warn",
      about: "Put your weights away",
      told: ready.message,
      person: { self: true },
    });
    expect(JSON.stringify(items)).not.toContain(NOTE);
    expect(JSON.stringify(items)).not.toContain(admin.id);
    const audit = await rawSql.all("SELECT CAST(to_jsonb(a) AS text) AS row FROM core_audit a");
    expect(JSON.stringify(audit)).not.toContain(NOTE);
    // Nor does the timeline everybody reads say there was one.
    const seen = await rawSql.all<{ subject: string }>(
      "SELECT a.subject FROM core_activity a JOIN core_activity_links l ON l.activity_id = a.id WHERE l.record_id = ?",
      id,
    );
    expect(JSON.stringify(seen)).not.toMatch(/warn/i);
  });

  it("is read and given by staff who may put people on hold, and by nobody else", async () => {
    const id = idOf(priya);
    await give(id, "warn", {}, asManager());
    expect((await list(id, asManager())).items[0]).toMatchObject({ note: NOTE });
    const others = [
      staff(coach),
      context(admin, { actor: "mcp", origin: { surface: "mcp" }, clock }),
      context(admin, { actor: "assistant", clock }),
    ];
    for (const ctx of others) {
      for (const [name, input] of [
        ["warning.list", { personId: id }],
        ["warning.preview", { personId: id }],
        ["warning.give", { personId: id, does: "note" }],
        ["warning.rules", {}],
      ] as const) {
        expect((await refusal(run(name, input, ctx))).code, name).toBe("forbidden");
      }
    }
    // A customer has no way to ask for any of it.
    expect((await refusal(run("warning.list", { personId: id }, as(priya)))).code).not.toBe("ok");
  });

  it("can be answered by them, and staff answer back", async () => {
    const id = idOf(priya);
    const { id: warning } = await give(id, "warn", {}, asManager());
    const stranger = await createBuyer(admin, unique("sam"));
    const answer = (who: Buyer, words = "It wasn't me") =>
      run("me.warning.answer", { id: warning, words }, as(who));
    expect((await refusal(answer(stranger))).code).toBe("not_found");
    await answer(priya);
    const told = await rawSql.all<{ user_id: string; title: string; body: string }>(
      "SELECT user_id, title, body FROM core_notifications WHERE dedupe_key LIKE ?",
      `warning.answer:${warning}%`,
    );
    expect(told.map((n) => n.user_id)).toContain(admin.id);
    expect(JSON.stringify(told)).not.toContain("It wasn't me");
    expect((await list(id)).items[0]).toMatchObject({
      waiting: true,
      messages: [{ byStaff: false, words: "It wasn't me" }],
    });
    await run("warning.reply", { id: warning, words: "Thanks, we'll look" }, asManager());
    now = plusDays(now, 0.01);
    await send();
    expect(mailTo(priya).at(-1)).toMatchObject({ text: "Thanks, we'll look" });
    expect((await mine(priya)).items[0]?.messages).toMatchObject([
      { mine: true },
      { mine: false, words: "Thanks, we'll look" },
    ]);
    for (let n = 0; n < 4; n++) await answer(priya, `More ${n}`);
    expect((await refusal(answer(priya))).code).toBe("rate_limited");
    // Something only written down cannot be found, and has nobody to answer.
    const note = await give(id, "note");
    expect(
      (await refusal(run("me.warning.answer", { id: note.id, words: "Hi" }, as(priya)))).code,
    ).toBe("not_found");
    expect((await refusal(run("warning.reply", { id: note.id, words: "Hi" }, staff()))).code).toBe(
      "conflict",
    );
  });

  it("about a child goes to the parent, who reads and answers it", async () => {
    const leo = await newChild(priya);
    const ready = await preview(leo, { does: "warn", rule });
    expect(ready).toMatchObject({ child: true });
    expect(ready.tells).toHaveLength(1);
    expect(ready.message).toContain("This is a warning for Leo.");
    const { id } = await give(leo, "warn", { message: ready.message });
    await send();
    expect(mailTo(priya)).toMatchObject([{ subject: "A warning for Leo" }]);
    expect((await mine(priya)).items).toMatchObject([{ id, person: { name: "Leo", self: false } }]);
    await run("me.warning.answer", { id, words: "We'll talk to Leo" }, as(priya));
    const other = await createBuyer(admin, unique("other"));
    expect((await mine(other)).items).toEqual([]);
  });

  it("is a part of the account only for someone who can read one: never for one only written down", async () => {
    const shown = async (buyer: Buyer) =>
      (await run<{ sections: { key: string }[] }>("me.portal", {}, as(buyer))).sections.some(
        (s) => s.key === "warnings",
      );
    const buyer = await createBuyer(admin, "shown");
    await give(idOf(buyer), "note");
    expect(await shown(buyer)).toBe(false);
    await give(idOf(buyer), "warn");
    expect(await shown(buyer)).toBe(true);
    expect(await shown(await createBuyer(admin, "stranger"))).toBe(false);
  });
});

describe("a suspension", () => {
  it("stops booking, the door and what they hold, never their child's; ending it early starts all of it again", async () => {
    const leo = await newChild(priya);
    const own = await join(priya);
    const childs = await join(priya, { holderPersonId: leo });
    const ready = await preview(idOf(priya), { does: "suspend", until: "2027-02-16", rule });
    expect(ready.payments).toEqual([{ title: "Unlimited", ok: true, why: null }]);
    expect(ready.message).toBe(
      "This is about our house rule: Put your weights away. You're suspended until Tue 16 Feb, " +
        "and can't book or come in until then. Payments stop until then. Everything comes back " +
        "by itself. If you see it differently, tell us your side in your account, under Warnings.",
    );
    const given = await give(idOf(priya), "suspend", { until: "2027-02-16" });
    expect(given).toMatchObject({
      until: "2027-02-16T00:00:00.000Z",
      payments: [{ title: "Unlimited", ok: true }],
    });
    expect(calls("pauseSubscription").filter((c) => c.subscriptionId === own.id)).toMatchObject([
      { until: "2027-02-16T00:00:00.000Z" },
    ]);
    expect(calls("pauseSubscription").filter((c) => c.subscriptionId === childs.id)).toEqual([]);
    expect(await may(idOf(priya))).toMatchObject({ book: false, comeIn: false });
    expect(await may(leo)).toMatchObject({ book: true, comeIn: true });
    expect((await mine(priya)).items[0]).toMatchObject({ live: true, does: "suspend" });
    // It is ended through its warning, which starts the payments again too.
    const hold = await rawSql.first<{ stop_id: string }>(
      "SELECT stop_id FROM core_warning WHERE id = ?",
      given.id,
    );
    expect((await refusal(run("person.hold.end", { id: hold?.stop_id }, staff()))).code).toBe(
      "conflict",
    );
    expect(
      (
        await refusal(
          run("person.hold.start", { personId: idOf(priya), kind: "suspended" }, staff()),
        )
      ).code,
    ).toBe("invalid_input");
    await event({ ...own.sub, status: "paused", observedAt: plusDays(now, 0.01) }, "updated");
    now = plusDays(now, 1);
    const ended = await run<Given>("warning.end", { id: given.id }, staff());
    expect(ended.payments).toEqual([{ title: "Unlimited", ok: true, why: null }]);
    expect(calls("unpauseSubscription").filter((c) => c.subscriptionId === own.id)).toHaveLength(1);
    expect(await may(idOf(priya))).toMatchObject({ book: true, comeIn: true });
    // It still counts.
    expect((await list(idOf(priya))).items[0]).toMatchObject({ counts: true, live: false });
    await send();
    expect(mailTo(priya).map((m) => m.subject)).toContain("You can book and come in again");
    expect((await refusal(run("warning.end", { id: given.id }, staff()))).code).toBe("conflict");
  });

  it("is over by the clock, and tells them once", async () => {
    await give(idOf(priya), "suspend", { until: "2027-02-16" });
    await send();
    now = "2027-02-15T23:59:00.000Z";
    await send();
    expect(await may(idOf(priya))).toMatchObject({ book: false });
    expect(mailTo(priya)).toHaveLength(1);
    now = "2027-02-16T00:01:00.000Z";
    await send();
    await send();
    expect(await may(idOf(priya))).toMatchObject({ book: true });
    expect(mailTo(priya).map((m) => m.subject)).toEqual([
      "You're suspended",
      "You can book and come in again",
    ]);
  });

  it("is an owner's, unless managers may; letting payments go on is off until it is turned on", async () => {
    const id = idOf(priya);
    expect(await preview(id, {}, asManager())).toMatchObject({ mayDecide: false });
    const until = { until: "2027-02-16" };
    for (const does of ["suspend", "end"]) {
      expect((await refusal(give(id, does, does === "end" ? {} : until, asManager()))).code).toBe(
        "forbidden",
      );
    }
    await settings({ who: "managers" });
    const given = await give(id, "suspend", until, asManager());
    // The front desk may put people on hold too, and is no manager.
    expect(await preview(id, {}, staff(desk))).toMatchObject({ mayDecide: false });
    expect(await list(id, staff(desk))).toMatchObject({ mayDecide: false });
    for (const does of ["suspend", "end"]) {
      expect(await refusal(give(id, does, until, staff(desk)))).toMatchObject({
        code: "forbidden",
        details: { rule: "warning_owner" },
      });
    }
    for (const operation of ["warning.end", "warning.takeBack", "warning.letBack"]) {
      expect((await refusal(run(operation, { id: given.id }, staff(desk)))).code).toBe("forbidden");
    }
    await give(id, "warn", {}, staff(desk));
    await run("warning.takeBack", { id: given.id }, asManager());
    expect((await refusal(give(id, "suspend", { ...until, payments: "go" }))).code).toBe(
      "invalid_input",
    );
    await settings({ payments: "go" });
    const own = await join(priya);
    const before = calls("pauseSubscription").length;
    await give(id, "suspend", { ...until, payments: "go" });
    expect(calls("pauseSubscription")).toHaveLength(before);
    expect(await subState(own.id)).toBe("active");
  });

  it("says which payments the provider would not stop, and is given all the same", async () => {
    await join(priya);
    gw.nextChange = "refused";
    const given = await give(idOf(priya), "suspend", { until: "2027-02-16" });
    expect(given.payments).toMatchObject([{ ok: false }]);
    expect(given.payments[0]?.why).toBeTruthy();
    expect(await may(idOf(priya))).toMatchObject({ book: false });
  });
});

describe("taking one back", () => {
  it("ends the hold, starts payments again and tells them so, once", async () => {
    const own = await join(priya);
    const given = await give(idOf(priya), "suspend", { until: "2027-02-16" });
    await event({ ...own.sub, status: "paused", observedAt: plusDays(now, 0.01) }, "updated");
    await send();
    now = plusDays(now, 1);
    const back = await run<{ payments: { ok: boolean }[] }>(
      "warning.takeBack",
      { id: given.id, why: "Wrong person" },
      staff(),
    );
    expect(back.payments).toMatchObject([{ ok: true }]);
    expect(await may(idOf(priya))).toMatchObject({ book: true, comeIn: true });
    await send();
    now = "2027-02-17T00:00:00.000Z";
    await send();
    expect(mailTo(priya).map((m) => m.subject)).toEqual([
      "You're suspended",
      "Taken back: the warning",
    ]);
    const [seen] = (await mine(priya)).items;
    expect(seen?.takenBackAt).toBeTruthy();
    expect(JSON.stringify(seen)).not.toContain("Wrong person");
    expect((await refusal(run("warning.takeBack", { id: given.id }, staff()))).code).toBe(
      "conflict",
    );
  });

  it("before its email went sends neither", async () => {
    const given = await give(idOf(priya), "warn");
    await run("warning.takeBack", { id: given.id }, staff());
    await send();
    expect(mailTo(priya).map((m) => m.subject)).toEqual(["Taken back: the warning"]);
  });
});

describe("a set fee", () => {
  it("is for every part of its minutes, told first, on the next payment, and comes off again", async () => {
    await join(priya);
    const fee = { id: LATE.id, minutes: 40 };
    const ready = await preview(idOf(priya), { does: "fee", fee });
    expect(ready.fee).toMatchObject({ amount: 4500, title: "Late pick-up (40 minutes)" });
    expect(ready.message).toContain("Late pick-up (40 minutes). It's added to your next payment");
    const given = await give(idOf(priya), "fee", { fee, message: ready.message });
    expect(given.charge).toMatchObject({ state: "waiting" });
    const next = () =>
      run<{ next: { total: number }[] }>("owing.get", {}, as(priya)).then((o) => o.next[0]?.total);
    expect(await next()).toBe(10_700);
    await send();
    expect(mailTo(priya)).toMatchObject([{ subject: "A fee was added" }]);
    expect((await mine(priya)).items[0]).toMatchObject({ does: "fee" });
    const back = await run("warning.takeBack", { id: given.id }, staff());
    expect(back).toMatchObject({ fee: { state: "off" } });
    expect(await next()).toBe(6200);
  });

  it("is an order when no payment is coming, cancelled when taken back while unpaid", async () => {
    const given = await give(idOf(priya), "fee", { fee: { id: FOB.id } });
    expect(given.charge).toMatchObject({ state: "ordered" });
    await run("warning.takeBack", { id: given.id }, staff());
    expect(
      await rawSql.first("SELECT state FROM core_order WHERE id = ?", given.charge?.orderId),
    ).toMatchObject({ state: "cancelled" });
  });

  it("for a child is their parent's to pay, and none can be given until the business sets one", async () => {
    const leo = await newChild(priya);
    const given = await give(leo, "fee", { fee: { id: FOB.id } });
    expect(
      await rawSql.first(
        "SELECT person_id, title FROM core_pending_charge WHERE id = (SELECT charge_id FROM core_warning WHERE id = ?)",
        given.id,
      ),
    ).toMatchObject({ person_id: idOf(priya), title: "Lost fob, Leo" });
    await settings({ fees: [] });
    expect((await refusal(give(leo, "fee", { fee: { id: FOB.id } }))).code).toBe("invalid_input");
    // Somebody who may not take money for the business cannot add one.
    await settings({ fees: [FOB] });
    expect((await refusal(give(leo, "fee", { fee: { id: FOB.id } }, staff(desk)))).code).toBe(
      "forbidden",
    );
  });
});

describe("ending a membership", () => {
  const start = (buyer: Buyer) => join(buyer);

  it("today ends the payments at once; they can't join again until they are let back", async () => {
    const own = await start(priya);
    const ready = await preview(idOf(priya), { does: "end", barred: true });
    expect(ready.lastPaid).toMatchObject({ left: 6200 });
    expect(ready.message).toContain("We're ending your membership today");
    expect(ready.message).toContain("You can't join again unless we say so.");
    const given = await give(idOf(priya), "end", { barred: true });
    expect(calls("cancelSubscription").filter((c) => c.subscriptionId === own.id)).toMatchObject([
      { when: "now" },
    ]);
    expect((await list(idOf(priya))).items[0]).toMatchObject({ ending: "done", barred: true });
    await event(
      { ...own.sub, status: "canceled", endedAt: now, observedAt: plusDays(now, 0.01) },
      "deleted",
    );
    expect(await may(idOf(priya))).toMatchObject({ book: false, bookFrom: null });
    const again = await refusal(start(priya));
    expect(again).toMatchObject({ code: "forbidden", details: { rule: "cant_join_again" } });
    expect(again.message).toContain("You can't join again for now.");
    await run("warning.letBack", { id: given.id }, staff());
    expect(await may(idOf(priya))).toMatchObject({ book: true });
    await start(priya);
    expect((await refusal(run("warning.letBack", { id: given.id }, staff()))).code).toBe(
      "conflict",
    );
  });

  it("from a later day ends it on that day, tried each hour until the provider does", async () => {
    const own = await start(priya);
    const given = await give(idOf(priya), "end", { from: "2027-02-10" });
    const sweep = () => runWarningSweep(db, { integrations: runtime, events, clock });
    const asked = () => calls("cancelSubscription").filter((c) => c.subscriptionId === own.id);
    expect(await may(idOf(priya))).toMatchObject({ book: true });
    await sweep();
    expect(asked()).toHaveLength(0);
    now = "2027-02-10T00:07:00.000Z";
    expect(await may(idOf(priya))).toMatchObject({ book: false });
    gw.refuseCancelOf = own.id;
    expect(await sweep()).toMatchObject({ waiting: 1 });
    expect((await list(idOf(priya))).items[0]).toMatchObject({ ending: "due" });
    gw.refuseCancelOf = undefined;
    expect(await sweep()).toMatchObject({ ended: 1 });
    expect((await list(idOf(priya))).items[0]).toMatchObject({ id: given.id, ending: "done" });
    const n = asked().length;
    await sweep();
    expect(asked()).toHaveLength(n);
  });

  it("taken back before its day never ends it", async () => {
    const own = await start(priya);
    const given = await give(idOf(priya), "end", { from: "2027-02-10", barred: true });
    expect(await run("warning.takeBack", { id: given.id }, staff())).toMatchObject({
      stillEnded: [],
    });
    now = "2027-02-10T00:07:00.000Z";
    await runWarningSweep(db, { integrations: runtime, events, clock });
    expect(calls("cancelSubscription").filter((c) => c.subscriptionId === own.id)).toEqual([]);
    expect(await may(idOf(priya))).toMatchObject({ book: true });
  });
});

describe("payments while a suspension stands", () => {
  const stopped = (why: unknown = null) => [{ title: "Unlimited", ok: why === null, why }];

  it("an answer that was lost is asked for again; one waiting for approval is asked for once", async () => {
    const own = await join(priya);
    gw.nextChange = "throw";
    expect((await suspend()).payments).toEqual(stopped(expect.stringContaining("answer was lost")));
    // Owners are told before the next payment, and only once.
    const paying = () => noticesOf(`warning.paying:${own.id}`);
    expect(await paying()).toMatchObject([
      { body: expect.stringContaining("The next payment is on Tue 16 Feb.") },
    ]);
    gw.nextChange = "unknown";
    now = plusDays(now, 0.05);
    await sweep();
    expect(asksOf(own)).toHaveLength(2);
    expect(await paying()).toHaveLength(1);
    await sweep();
    expect(asksOf(own)).toHaveLength(3);
    await becomes(own, "paused");
    await sweep();
    expect(asksOf(own)).toHaveLength(3);

    const leah = await createBuyer(admin, unique("leah"));
    const theirs = await join(leah);
    gw.nextChange = "pending";
    const given = await suspend({}, leah);
    expect(given.payments).toEqual(stopped("it's waiting for approval"));
    now = plusDays(now, 2);
    await sweep();
    await sweep();
    expect(asksOf(theirs)).toHaveLength(1);
    // Taken back before anyone approves it, nothing is left to approve and nothing to start.
    const back = await takeBack(given.id);
    expect(back.payments).toEqual([]);
    expect(await waitingApprovals(theirs)).toMatchObject([{ status: "rejected" }]);
    await sweep();
    expect(asksOf(theirs)).toHaveLength(1);
  });

  it("one turned down is not asked for again for the same suspension", async () => {
    const own = await join(priya);
    gw.nextChange = "pending";
    const given = await suspend();
    const [waits] = await waitingApprovals(own);
    await decide(waits?.id as string, "rejected");
    now = plusDays(now, 2);
    await sweep();
    expect(asksOf(own)).toHaveLength(1);
    await end(given.id);
    expect((await suspend()).payments).toEqual(stopped());
    expect(asksOf(own)).toHaveLength(2);
  });

  it("starting them again counts only once it is sent", async () => {
    const own = await join(priya);
    const given = await suspend({ until: undefined });
    await becomes(own, "paused");
    gw.nextChange = "unknown";
    expect((await end(given.id)).payments).toEqual(
      stopped(expect.stringContaining("answer was lost")),
    );
    gw.nextChange = "pending";
    await sweep();
    const asked = asksOf(own).length;
    await sweep();
    expect(asksOf(own)).toHaveLength(asked);
    const [waits] = await waitingApprovals(own);
    expect(waits).toMatchObject({ status: "pending" });
    // Suspended once more before it is approved: they stay stopped.
    expect((await suspend({ until: undefined })).payments).toEqual(stopped());
    expect(await waitingApprovals(own)).toEqual([]);
    expect(
      await rawSql.first("SELECT status FROM core_pending_action WHERE id = ?", waits?.id),
    ).toMatchObject({ status: "rejected" });
    await sweep();
    expect(asksOf(own)).toHaveLength(asked);
  });

  it("with no end day it is moved on before the provider's longest pause runs out", async () => {
    const own = await join(priya);
    await suspend({ until: undefined });
    const first = plusDays(TUESDAY, 366);
    expect(asksOf(own)).toEqual([{ method: "pause", until: first }]);
    await becomes(own, "paused");
    now = plusDays(TUESDAY, 335);
    await sweep();
    expect(asksOf(own)).toHaveLength(1);
    now = plusDays(TUESDAY, 337);
    gw.nextChange = "refused";
    await sweep();
    // Told a month before it next charges.
    expect(await noticesOf(`warning.paying:${own.id}`)).toHaveLength(1);
    await sweep();
    expect(asksOf(own).at(-1)).toEqual({ method: "unpause", until: plusDays(now, 366) });
    const asked = asksOf(own).length;
    await sweep();
    expect(asksOf(own)).toHaveLength(asked);
  });

  it("two that overlap: the longer one keeps them stopped, whichever is ended first", async () => {
    const own = await join(priya);
    const short = await suspend();
    await becomes(own, "paused");
    expect((await preview(idOf(priya), { does: "suspend", until: "2027-03-02" })).payments).toEqual(
      stopped(),
    );
    const long = await suspend({ until: "2027-03-02" });
    expect(long.payments).toEqual(stopped());
    const march = "2027-03-02T00:00:00.000Z";
    expect(asksOf(own).slice(1)).toEqual([{ method: "unpause", until: march }]);
    const [shown] = (await list(idOf(priya))).items.filter((w) => w.id === short.id);
    expect(shown?.after).toEqual({ book: false, comeIn: false, payments: false });
    // The first is ended: nothing starts, and they are not told that it does.
    expect(await end(short.id)).toMatchObject({ payments: stopped(), book: false, comeIn: false });
    expect(asksOf(own)).toHaveLength(2);
    // A third, longer, taken back: the end goes back to the one that still stands.
    const third = await suspend({ until: "2027-04-01" });
    await takeBack(third.id);
    expect(asksOf(own).slice(3)).toEqual([{ method: "unpause", until: march }]);
    expect(await takenBackWords(third.id)).toBe(
      "We've taken back your suspension. You still can't book or come in, because of another hold.",
    );
    expect(await end(long.id)).toMatchObject({ payments: stopped(), book: true, comeIn: true });
    expect(asksOf(own).slice(4)).toEqual([{ method: "unpause", until: null }]);
    await sweep();
    expect(asksOf(own)).toHaveLength(5);
  });

  it("a shorter break of their own is made longer, and given back its end", async () => {
    const own = await join(priya);
    // Staff paused it for them until 10 February, as plans that allow it are.
    const pauseId = newId("subscriptionChange");
    await rawSql.run(
      `INSERT INTO core_subscription_change (id, subscription_id, kind, state, from_plan_id,
        from_plan_title, from_amount, pause_until, effective_at, expires_at, call_outcome, reason,
        requested_by, requested_at, applied_at, updated_at)
       VALUES (?, ?, 'pause', 'applied', ?, 'Unlimited', 6200, '2027-02-10T00:00:00.000Z', ?, ?,
        'sent', 'Travel', 'staff', ?, ?, ?)`,
      pauseId,
      own.id,
      bought.plan,
      now,
      plusDays(now, 1),
      now,
      now,
      now,
    );
    await becomes(own, "paused");
    const given = await suspend();
    expect(asksOf(own)).toEqual([{ method: "unpause", until: "2027-02-16T00:00:00.000Z" }]);
    // Nobody starts them by hand while they are suspended.
    expect(
      (await refusal(run("subscription.unpause", { id: own.id }, staff()))).details,
    ).toMatchObject({ rule: "suspended" });
    now = plusDays(now, 1);
    await takeBack(given.id);
    expect(asksOf(own).slice(1)).toEqual([
      { method: "unpause", until: "2027-02-10T00:00:00.000Z" },
    ]);
    await sweep();
    expect(asksOf(own)).toHaveLength(2);
    // Their break is over before the suspension is: they start with it.
    const again = await suspend();
    now = "2027-02-12T09:00:00.000Z";
    await end(again.id);
    expect(asksOf(own).at(-1)).toEqual({ method: "unpause", until: null });
  });

  it("a plan that starts later, or was started again at the provider, is stopped within the hour", async () => {
    await suspend();
    const own = await join(priya);
    await sweep();
    expect(asksOf(own)).toEqual([{ method: "pause", until: "2027-02-16T00:00:00.000Z" }]);
    await becomes(own, "paused");
    await event({ ...own.sub, status: "active", observedAt: plusDays(now, 0.02) }, "updated");
    now = plusDays(now, 2);
    await sweep();
    expect(asksOf(own)).toHaveLength(2);
  });

  it("two plans, one that can't be stopped: the message says which", async () => {
    const own = await join(priya);
    await join(priya);
    await rawSql.run("UPDATE core_subscription SET plan_title = 'Swim' WHERE id = ?", own.id);
    await event({ ...own.sub, status: "past_due", observedAt: plusDays(now, 0.01) }, "updated");
    const { message } = await preview(idOf(priya), { does: "suspend", until: "2027-02-16" });
    expect(message).toContain(
      "Payments for Unlimited stop until then. Payments for Swim keep going.",
    );
    await suspend();
    expect(await noticesOf(`warning.paying:${own.id}`)).toMatchObject([
      {
        body: expect.stringContaining(
          "Swim: payments could not be stopped, because a payment is owed.",
        ),
      },
    ]);
  });
});

describe("somebody who is leaving, and is then suspended", () => {
  const cancel = (own: { id: string }, more: Record<string, unknown>) =>
    run<{ lastDay: string | null; fee: number }>(
      "subscription.cancel",
      { id: own.id, ...more },
      staff(),
    );
  const charged = (own: { id: string }) =>
    rawSql.all<{ state: string }>(
      "SELECT state FROM core_pending_charge WHERE subscription_id = ? AND state = 'waiting'",
      own.id,
    );

  it("with nothing more to pay: it ends as it was, and owners have nothing to do", async () => {
    const own = await join(priya);
    await cancel(own, {});
    await event(
      { ...own.sub, cancelAtPeriodEnd: true, observedAt: plusDays(now, 0.01) },
      "updated",
    );
    expect((await suspend()).payments).toEqual([{ title: "Unlimited", ok: true, why: null }]);
    await sweep();
    expect(asksOf(own).map((a) => a.method)).toEqual(["cancel"]);
    expect(await noticesOf(`warning.paying:${own.id}`)).toEqual([]);
  });

  it("with a payment to come: their last day stands, and owners are told of the payment", async () => {
    const own = await join(priya);
    await cancel(own, { endsOn: "2027-03-16" });
    const [step] = (await suspend()).payments;
    expect(step).toMatchObject({ ok: false });
    expect(step?.why).toContain("already leaving");
    await sweep();
    expect(asksOf(own).map((a) => a.method)).toEqual(["cancel"]);
    expect(await noticesOf(`warning.paying:${own.id}`)).toHaveLength(1);
  });

  it("whose membership is ended: it ends today, and no leaving fee is owed", async () => {
    const own = await join(priya);
    await cancel(own, { endsOn: "2027-03-16" });
    await rawSql.run(
      "UPDATE core_subscription_leaving SET fee = 5000 WHERE subscription_id = ?",
      own.id,
    );
    expect((await give(idOf(priya), "end")).payments).toMatchObject([{ ok: true }]);
    await event(
      { ...own.sub, status: "canceled", endedAt: now, observedAt: plusDays(now, 0.01) },
      "deleted",
    );
    expect(
      await rawSql.first(
        "SELECT state, fee::int AS fee FROM core_subscription_leaving WHERE subscription_id = ?",
        own.id,
      ),
    ).toEqual({ state: "left", fee: 0 });
    expect(await charged(own)).toEqual([]);
  });

  it("the other way round: leaving while suspended ends it now and starts no payment", async () => {
    const own = await join(priya);
    await suspend();
    await becomes(own, "paused");
    await rawSql.run(
      `UPDATE core_subscription SET leave_terms = ? WHERE id = ?`,
      JSON.stringify({
        notice: { unit: "weeks", count: 6 },
        tellDays: 0,
        early: null,
        reasons: [],
        payments: null,
      }),
      own.id,
    );
    const shown = await run<{ items: { options: { payments: unknown[]; total: number }[] }[] }>(
      "subscription.leaving",
      { ids: [own.id] },
      as(priya),
    );
    expect(shown.items[0]?.options).toMatchObject([{ how: "notice", payments: [], total: 0 }]);
    expect(await refusal(cancel(own, { endsOn: "2027-03-16" }))).toMatchObject({
      details: { rule: "suspended" },
    });
    await run("subscription.cancel", { id: own.id }, as(priya));
    expect(asksOf(own).map((a) => a.method)).toEqual(["pause", "cancel"]);
    expect(calls("cancelSubscription").at(-1)).toMatchObject({
      subscriptionId: own.id,
      when: "now",
    });
  });
});

describe("ending what they hold, when the provider's answer isn't clear", () => {
  const ending = async () => (await list(idOf(priya))).items[0]?.ending;

  it("today: a lost answer stays due and is asked for again", async () => {
    const own = await join(priya);
    gw.nextCancel = "throw";
    const given = await give(idOf(priya), "end");
    expect(given.payments).toMatchObject([{ ok: false, why: expect.stringContaining("lost") }]);
    expect(await ending()).toBe("due");
    gw.nextCancel = "unknown";
    expect(await sweep()).toMatchObject({ ended: 0, waiting: 1 });
    expect(await noticesOf(`warning.ending:${given.id}`)).toHaveLength(1);
    expect(await sweep()).toMatchObject({ ended: 1 });
    expect(await ending()).toBe("done");
    expect(asksOf(own)).toHaveLength(3);
  });

  it("on a later day: it waits for one approval, and is done once that is given", async () => {
    const own = await join(priya);
    await give(idOf(priya), "end", { from: "2027-02-10" });
    now = "2027-02-10T00:07:00.000Z";
    gw.nextCancel = "pending";
    expect(await sweep()).toMatchObject({ waiting: 1 });
    expect(await sweep()).toMatchObject({ waiting: 1 });
    expect(asksOf(own)).toHaveLength(1);
    const [waits, ...more] = await waitingApprovals(own);
    expect(more).toEqual([]);
    await decide(waits?.id as string, "applied");
    expect(await sweep()).toMatchObject({ ended: 1 });
    expect(asksOf(own)).toHaveLength(1);
    expect(await ending()).toBe("done");
  });

  it("taken back while it waits, nobody can approve it any more", async () => {
    const own = await join(priya);
    gw.nextCancel = "pending";
    const given = await give(idOf(priya), "end");
    expect(await takeBack(given.id)).toMatchObject({ stillEnded: [] });
    expect(await waitingApprovals(own)).toMatchObject([{ status: "rejected" }]);
  });

  it("taken back once it has ended, they are told to join again", async () => {
    const own = await join(priya);
    const given = await give(idOf(priya), "end");
    await becomes(own, "canceled");
    expect(await takeBack(given.id)).toMatchObject({ stillEnded: ["Unlimited"] });
    expect(await takenBackWords(given.id)).toBe(
      "We've taken back our decision to end your membership, but it has already ended. You can " +
        "join again whenever you like.",
    );
  });

  it("one that can't be saved holds nobody else up, and owners are told", async () => {
    const leah = await createBuyer(admin, unique("leah"));
    const [own, theirs] = [await join(priya), await join(leah)];
    const bad = await give(idOf(priya), "end", { from: "2027-02-10" });
    await give(idOf(leah), "end", { from: "2027-02-10" });
    now = "2027-02-10T00:07:00.000Z";
    await rawSql.run(
      `CREATE FUNCTION fail_one() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN RAISE EXCEPTION 'can not be saved'; END $$`,
    );
    await rawSql.run(
      `CREATE TRIGGER fail_one BEFORE UPDATE OF ending ON core_warning FOR EACH ROW
       WHEN (new.id = '${bad.id}') EXECUTE FUNCTION fail_one()`,
    );
    try {
      expect(await sweep()).toMatchObject({ ended: 1, waiting: 1 });
      expect((await list(idOf(leah))).items[0]).toMatchObject({ ending: "done" });
      expect(await noticesOf(`warning.failed:${bad.id}`)).toHaveLength(1);
      // Its payments were ended all the same, and are not asked for twice.
      await sweep();
      expect([asksOf(own).length, asksOf(theirs).length]).toEqual([1, 1]);
    } finally {
      await rawSql.run("DROP TRIGGER fail_one ON core_warning");
      await rawSql.run("DROP FUNCTION fail_one()");
    }
    expect(await sweep()).toMatchObject({ ended: 1, waiting: 0 });
  });
});

describe("who reads and pays what", () => {
  it("names the other parent, and says You only to who wrote it", async () => {
    const leo = await newChild(priya);
    const sam = await createBuyer(admin, unique("sam"));
    await run("person.link.add", { guardianId: idOf(sam), dependantId: leo }, staff());
    const given = await give(leo, "warn");
    await run("me.warning.answer", { id: given.id, words: "He was tired." }, as(priya));
    await run("warning.reply", { id: given.id, words: "Thank you." }, staff());
    expect((await mine(priya)).items[0]?.messages).toMatchObject([
      { mine: true, name: null },
      { mine: false, name: null },
    ]);
    const [first] = (await mine(sam)).items[0]?.messages ?? [];
    expect(first?.mine).toBe(false);
    expect(first?.name).toBeTruthy();
  });

  it("a child's fee goes to a guardian who is told, not to a payer who isn't", async () => {
    const leo = await newChild(priya);
    const aunt = await createBuyer(admin, unique("aunt"));
    const childs = await join(priya, { holderPersonId: leo });
    await rawSql.run(
      "UPDATE core_subscription SET payer_person_id = ? WHERE id = ?",
      idOf(aunt),
      childs.id,
    );
    const given = await give(leo, "fee", { fee: { id: FOB.id } });
    expect(
      await rawSql.first(
        "SELECT person_id FROM core_pending_charge WHERE id = (SELECT charge_id FROM core_warning WHERE id = ?)",
        given.id,
      ),
    ).toMatchObject({ person_id: idOf(priya) });
  });

  it("the last payment is shown only to someone who may pay it back", async () => {
    await join(priya);
    const end = { does: "end" };
    expect((await preview(idOf(priya), end)).lastPaid).toBeTruthy();
    expect((await preview(idOf(priya), end, staff(desk))).lastPaid).toBeNull();
  });
});

describe("a person merged or erased", () => {
  it("keeps both sets of warnings, and loses them all when erased", async () => {
    const other = await createBuyer(admin, unique("double"));
    await give(idOf(priya), "warn");
    await give(idOf(other), "warn");
    await run("customer.disable", { id: other.principal.customerId }, staff());
    await run("person.merge", { survivorId: idOf(priya), mergedId: idOf(other) }, staff());
    expect(await preview(idOf(priya))).toMatchObject({ nth: 3 });
    await run("person.erase", { id: idOf(priya) }, staff());
    expect(
      await rawSql.all("SELECT id FROM core_warning WHERE person_id = ?", idOf(priya)),
    ).toEqual([]);
  });
});
