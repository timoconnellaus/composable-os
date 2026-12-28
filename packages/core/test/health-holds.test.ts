// Health answers that hold (stage 177, ADRs 2370 to 2374), on a fixture class, pass and plan: a yes
// the business chose to hold stops booking and the door for whoever books, and says why only to the
// person; "tell us" and switched off change nothing; a letter is opened by who may and a try by
// anybody else is recorded; OK lifts it at once; days off end by the clock; somebody hurt here; the
// first payment waits for the day they can train; and what is kept after an erase. Every clock is
// injected.
import { anywayFields } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { questionsSchema } from "../src/agreements/documents.ts";
import { READY_QUESTIONS } from "../src/health/ready.ts";
import {
  type ActingUser,
  coreRegistry,
  createInvoker,
  createRegistry,
  type InvocationContext,
  type MediaStore,
  memoryEventSink,
  newId,
  type OutsideInvocationContext,
  type ProviderSubscription,
  photoLinks,
  runHealthRetention,
  runHealthSweep,
  runOwingDue,
  runOwingHour,
  runPlanPriceSweep,
  sendHealthMail,
} from "../src/index.ts";
import { personMay } from "../src/person-stops/may.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { mailDouble } from "./agreement-mail-double.ts";
import { fixtureOperations } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, PUBLIC, refusal } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

const invoker = createInvoker(createRegistry([...coreRegistry.list(), ...fixtureOperations]));
// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const run = (name: string, input: unknown, ctx: InvocationContext | OutsideInvocationContext) =>
  invoker.invokeByName(name, input, ctx) as Promise<Any>;

const EXT = extId("health");
const KIND = `${EXT}.kind`;
const KLASS = `${EXT}.klass`;
const BOOKING = `${EXT}.booking`;
const PLAN = `${EXT}.plan`;
const PASS = `${EXT}.pass`;
const SHIRT = `${EXT}.shirt`;
const POINT = `${EXT}.joining`;
const RETURN = "https://gym.example.com/account";
const DAY = 86_400_000;
const NOW = "2026-03-05T00:00:00.000Z";
const later = (days: number, from = NOW) => new Date(Date.parse(from) + days * DAY).toISOString();

/** Said by a member: no surface but theirs and the health team's may ever hold one of these. */
const SECRET = "Fixture secret 9c41";
const ASKED = "Fixture ask 77d0";

const text = (label: string) => ({ type: "text" as const, label });
const forSale = (label: string, extra: Record<string, unknown> = {}) => ({
  label,
  plural: `${label}s`,
  titleField: "name",
  fields: {
    name: { type: "text", label: "Name", required: true },
    price: { type: "currency", label: "Price", currency: CURRENCY },
  },
  public: { read: ["name", "price"] },
  sellable: { price: "price", usedIn: "in_person" },
  ...extra,
});

const fixture = manifest(EXT, {
  permissions: { operations: ["order.startHeld"] },
  objects: {
    kind: {
      label: "Kind",
      plural: "Kinds",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
    plan: forSale("Plan", {
      sellable: {
        price: "price",
        usedIn: "in_person",
        recurring: {
          interval: "month",
          joiningFees: { object: "fee", plan: "plan", name: "name", amount: "amount" },
        },
      },
      agreements: { point: POINT, label: "Joining" },
    }),
    fee: {
      label: "Joining fee",
      plural: "Joining fees",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        plan: { type: "relation", label: "Plan", to: PLAN, required: true },
        amount: { type: "currency", label: "Amount", currency: CURRENCY, required: true },
      },
    },
    pass: forSale("Pass", { agreements: { point: POINT, label: "Joining" } }),
    shirt: forSale("Shirt"),
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        startsAt: { type: "datetime", label: "Starts at" },
        kind: { type: "relation", label: "Kind", to: KIND },
        places: { type: "number", label: "Places" },
        price: { type: "number", label: "Price" },
      },
      capacity: { places: "places" },
      public: { read: ["name", "startsAt"] },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      titleField: "name",
      fields: {
        name: text("Name"),
        klass: { type: "relation", label: "Class", to: KLASS },
        person: { type: "relation", label: "Person", to: "person" },
        madeBy: { type: "relation", label: "Made by", to: "person", readOnly: true },
        state: {
          type: "select",
          label: "State",
          options: ["booked", "pending", "expired", "cancelled"].map((value) => ({
            value,
            label: value,
          })),
        },
        paid: { type: "number", label: "Paid", readOnly: true },
        order: { type: "text", label: "Order", readOnly: true },
        ...anywayFields(),
      },
      states: {
        field: "state",
        initial: "booked",
        create: { in: { pending: ["host"] } },
        moves: [
          { from: "pending", to: "booked", by: ["host"] },
          { from: "pending", to: "expired", by: ["host"], final: true },
          { from: "booked", to: "cancelled", by: ["staff", "customer", "host"], final: true },
        ],
      },
      customer: {
        field: "person",
        read: ["person", "klass", "state"],
        write: ["klass", "state"],
        createOnly: ["klass"],
        guardians: { write: true, madeBy: "madeBy" },
      },
      claims: { on: "klass", held: ["pending"], confirmed: ["booked"] },
      sellable: {
        price: "paid",
        usedIn: "in_person",
        moves: {
          held: "pending",
          paid: "booked",
          expired: "expired",
          price: { field: "klass.price" },
          title: "klass.name",
          order: "order",
        },
      },
      personRules: {
        person: "person",
        enter: ["booked"],
        at: "klass.startsAt",
        what: ["klass.kind"],
        cancel: "cancelled",
        anyway: "anywayRules",
      },
    },
  },
} as never);

const QUESTIONS = [
  { key: "heart", text: "Fixture: your heart?", noteOnYes: true },
  { key: "sore", text: "Fixture: anything sore?", noteOnYes: true },
  { key: "expecting", text: "Fixture: are you pregnant?", noteOnYes: false },
  { key: "knock", text: "Fixture: a head knock?", noteOnYes: false },
  { key: "medicine", text: "Fixture: any medicine?", noteOnYes: true },
];
const HELD_KINDS: string[] = [];

const events = memoryEventSink();
const payments = paymentsDouble(() => events);
const mail = mailDouble(payments.runtime);
const kept = new Map<string, Uint8Array>();
const store: MediaStore = {
  put: async (key, bytes) => {
    kept.set(key, new Uint8Array(bytes as Uint8Array));
  },
  get: async (key) => {
    const bytes = kept.get(key);
    return bytes
      ? { body: new Response(bytes as BodyInit).body as never, size: bytes.length }
      : null;
  },
  delete: async (keys) => {
    for (const key of keys) kept.delete(key);
  },
};
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n",
);

let admin: ActingUser;
let coach: ActingUser;
let form: { id: string; versionId: string };
let boxing: string;
let yoga: string;
let plan: string;
let pass: string;
let shirt: string;

const extras = (now: string) => ({
  clock: () => new Date(now),
  integrations: mail.runtime,
  events,
  media: store,
  photoLinks: photoLinks({ secret: "a-test-secret-that-is-long-enough", client: "" }),
});
const staff = (now = NOW, extra: Record<string, unknown> = {}, who = admin) =>
  context(who, { ...extras(now), ...extra } as never);
const as = (who: Buyer, now = NOW, extra: Record<string, unknown> = {}) =>
  outside(who.principal, { ...extras(now), ...extra } as never);
const visitor = (now = NOW) => outside(PUBLIC, extras(now) as never);

const create = async (object: string, values: Record<string, unknown>) =>
  (await run("record.create", { object, values }, staff())).id as string;
const klass = (kind: string, at = later(2)) =>
  create(KLASS, { name: unique("Class"), startsAt: at, kind, places: 10, price: 24 });
const bookFor = (who: Buyer, k: string, ctx = staff()) =>
  run(
    "record.create",
    { object: BOOKING, values: { klass: k, person: who.principal.personId } },
    ctx,
  );
const bookOwn = (who: Buyer, k: string, now = NOW, forPersonId?: string) =>
  run(
    "fixture.myCreate",
    { object: BOOKING, values: { klass: k }, ...(forPersonId ? { forPersonId } : {}) },
    as(who, now),
  );
/** The health form, saying yes to `yes` and no to the rest. */
const answers = (yes: string[]) =>
  QUESTIONS.map((q) => ({
    key: q.key,
    yes: yes.includes(q.key),
    ...(yes.includes(q.key) && q.noteOnYes ? { note: SECRET } : {}),
  }));
const answer = (who: Buyer, yes: string[], now = NOW, extra: Record<string, unknown> = {}) =>
  run(
    "me.agreements.accept",
    { versionId: form.versionId, typedName: "Fixture Name", answers: answers(yes), ...extra },
    as(who, now),
  );
const checksOf = async (who: Buyer, now = NOW) =>
  (await run("health.check.list", { personId: who.principal.personId }, staff(now))).items as Any[];
const checkOf = async (who: Buyer, now = NOW) => {
  const [item] = await checksOf(who, now);
  return run("health.check.get", { id: item.id }, staff(now));
};
const decide = async (who: Buyer, input: Record<string, unknown>, now = NOW) => {
  const check = await checkOf(who, now);
  return run("health.decide", { id: check.id, rev: check.rev, ...input }, staff(now));
};
const mine = async (who: Buyer, now = NOW) => (await run("me.health", {}, as(who, now))) as Any;
const upload = async (who: Buyer, now = NOW, person?: string) =>
  (
    await run(
      "photo.upload",
      { use: "private", ...(person ? { person } : {}) },
      as(who, now, { upload: { bytes: PDF } }),
    )
  ).id as string;
const sendLetter = async (who: Buyer, now = NOW, person?: string) => {
  const me = (await mine(who, now)).people.find((p: Any) =>
    person ? p.personId === person : p.firstName === null,
  );
  const file = await upload(who, now, person);
  await run("me.health.send", { checkId: me.checks[0].id, file }, as(who, now));
  return file;
};
const may = (who: Buyer, now = NOW) => personMay(db.query, who.principal.personId, now);
const does = (key: string, what: string, extra: Record<string, unknown> = {}) =>
  run("health.questions.set", { documentId: form.id, key, does: what, ...extra }, staff());
const buyer = (label = "health") => createBuyer(admin, label);
/** What this sent them; their copy of the form itself is another email. */
const mailTo = (b: Buyer) =>
  mail.delivered.filter((m) => m.to.includes(b.email) && !m.subject.includes("your copy"));
const post = (now = NOW) =>
  sendHealthMail({ db: db.query, integrations: mail.runtime, clock: () => new Date(now) });

beforeAll(async () => {
  admin = await createUser("admin");
  coach = await createUser("member");
  await reconcile(fixture);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    EXT,
    JSON.stringify({
      ...fixture,
      // The pack's own tool holds a place for a member who pays by card in the app.
      tools: { book: { description: "Book", risk: "write", audiences: ["customer"] } },
    }),
    admin.id,
    NOW,
    NOW,
  );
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
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    staff(),
  );
  await payments.connect(admin.id);
  boxing = await create(KIND, { name: "Boxing" });
  yoga = await create(KIND, { name: "Yoga" });
  HELD_KINDS.push(boxing);
  plan = await create(PLAN, { name: "All in", price: 4500 });
  pass = await create(PASS, { name: "Ten classes", price: 15000 });
  shirt = await create(SHIRT, { name: "Shirt", price: 3000 });
  form = await publishAgreement((name, input) => run(name, input, staff(later(-1))), "health", {
    points: [POINT],
    questions: QUESTIONS,
  });
}, 60_000);

describe("switched off, as every business starts", () => {
  it("holds nobody, and only an admin turns it on", async () => {
    await does("heart", "letter");
    const who = await buyer();
    await answer(who, ["heart"]);
    await bookOwn(who, await klass(boxing));
    expect(await checksOf(who)).toEqual([]);
    expect((await mine(who)).on).toBe(false);

    const settings = await run("health.settings.get", {}, staff());
    expect(settings).toMatchObject({
      on: false,
      letterMonths: 12,
      keepYears: 7,
      childrenUntil: 25,
    });
    expect(
      (await refusal(run("health.settings.set", { on: true }, staff(NOW, {}, coach)))).code,
    ).toBe("forbidden");
    await run("health.settings.set", { on: true }, staff());

    // Turned on, and what a question does set: an answer given before holds nobody.
    await does("sore", "read");
    await does("expecting", "read", { only: [{ object: KIND, id: boxing }] });
    await does("knock", "days", { days: 14 });
    expect((await may(who)).book).toBe(true);
  });

  it("the settings are a person's to change, never an AI's or pack code's", async () => {
    for (const [name, input] of [
      ["health.settings.set", { letterMonths: 6 }],
      ["health.questions.set", { documentId: form.id, key: "heart", does: "tell" }],
      ["health.waiting", {}],
    ] as const) {
      for (const extra of [
        { actor: "assistant", origin: { surface: "assistant", sessionId: "ath_h" } },
        { actor: "automation", origin: { surface: "automation", automationId: "x.y" } },
        { actor: "extension", origin: { surface: "extension", extensionId: EXT } },
      ]) {
        const refused = await refusal(run(name, input, staff(NOW, extra)));
        expect(refused.code, `${name} by ${extra.actor}`).toBe("forbidden");
      }
    }
    for (const op of coreRegistry.list().filter((o) => /^(me\.)?health\./.test(o.name))) {
      expect(op.mcp?.expose === false || op.risk === "read", op.name).toBe(true);
    }
  });
});

it("each question to start from can go on a form as it is", () => {
  expect(questionsSchema.safeParse(READY_QUESTIONS.map(({ suggests: _, ...q }) => q)).success).toBe(
    true,
  );
});

describe("a yes that needs a doctor's letter", () => {
  it("stops booking and the door for whoever books, and says why only to the person", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const k = await klass(yoga);
    const own = await refusal(bookOwn(who, k));
    expect(own.message).toContain("We need a letter from your doctor.");
    expect(own.details).toMatchObject({ rule: "person_on_hold", anyway: false });

    // Someone at the desk without the health permission, an AI and a pack: on hold, and no more.
    for (const ctx of [
      staff(NOW, {}, coach),
      staff(NOW, { actor: "assistant", origin: { surface: "assistant", sessionId: "ath_x" } }),
    ]) {
      const refused = await refusal(bookFor(who, k, ctx));
      expect(refused.details.rule).toBe("person_on_hold");
      expect(JSON.stringify(refused)).not.toMatch(/doctor|letter|health/i);
    }
    // The health team hears it, and the audit log never does.
    expect((await refusal(bookFor(who, k))).message).toMatch(/letter/);
    const audit = JSON.stringify(
      await rawSql.all(
        "SELECT * FROM core_audit WHERE outcome <> 'ok' AND operation LIKE '%reate'",
      ),
    );
    expect(audit).not.toMatch(/doctor/i);
    expect(audit).not.toContain(SECRET);

    const now = await may(who);
    expect([now.book, now.comeIn]).toEqual([false, false]);
    expect(now.reasons).toHaveLength(1);
  });

  it("is lifted at once when staff press OK, and the letter opens for nobody else", async () => {
    const who = await buyer();
    const other = await buyer("other");
    await answer(who, ["heart"]);
    const waiting = await mine(who);
    expect(waiting.people[0].checks[0]).toMatchObject({
      wants: "letter",
      held: true,
      canSend: true,
    });
    expect((await run("health.waiting", {}, staff())).items).not.toContainEqual(
      expect.objectContaining({ personId: who.principal.personId }),
    );

    const file = await sendLetter(who);
    const { items } = await run("health.waiting", {}, staff());
    expect(items.at(-1)).toMatchObject({ personId: who.principal.personId, what: "letter" });
    expect((await mine(who)).people[0].checks[0]).toMatchObject({ wants: "staff" });

    // Whoever may open it, and whoever may not. A refused try by staff is recorded: who and which.
    // The member's own opening is not a reader's (the review of PR 1342).
    const readers = async () =>
      (await run("health.opened", {}, staff())).items.filter(
        (i: Any) => i.personId === who.principal.personId,
      );
    const [ownCopy] = (await run("photo.open", { ids: [file] }, as(who))).items;
    const at = new URL(ownCopy.url, "https://gym.example.com");
    await run(
      "photo.serve",
      {
        id: file,
        size: "large",
        until: Number(at.searchParams.get("until")),
        signature: at.searchParams.get("signature"),
      },
      as(who),
    );
    expect(await readers()).toEqual([]);
    expect((await run("photo.open", { ids: [file] }, staff())).items).toHaveLength(1);
    expect((await run("photo.open", { ids: [file] }, as(other))).items).toHaveLength(0);
    expect((await run("photo.open", { ids: [file] }, staff(NOW, {}, coach))).items).toHaveLength(0);
    const tries = await rawSql.all<{ user_id: string }>(
      "SELECT user_id FROM core_audit WHERE operation = 'photo.open' AND CAST(result AS text) LIKE ? AND CAST(result AS text) LIKE '%refused%'",
      `%${file}%`,
    );
    expect(tries.map((t) => t.user_id)).toEqual([coach.id]);
    expect(await readers()).toMatchObject([{ what: "tried" }]);
    for (const [name, input] of [
      ["health.waiting", {}],
      ["health.check.list", { personId: who.principal.personId }],
      ["health.check.get", { id: items.at(-1).id }],
      ["health.decide", { id: items.at(-1).id, rev: 0, what: "ok" }],
    ] as const) {
      expect((await refusal(run(name, input, staff(NOW, {}, coach)))).code, name).toBe("forbidden");
    }
    // The person can't take back what staff are reading.
    await expect(run("photo.delete", { id: file }, as(who))).rejects.toThrow();

    const said = await decide(who, { what: "limits", coachLine: "No jumping until 1 May" });
    expect(said).toMatchObject({ state: "ok", canBook: true });
    // Who opened what, and who tried: whose, and nothing of what it says.
    const opened = await run("health.opened", {}, staff());
    expect(opened.items.map((i: Any) => i.what)).toEqual(
      expect.arrayContaining(["answers", "tried"]),
    );
    expect(JSON.stringify(opened)).not.toMatch(/jumping|heart|Fixture secret/i);
    await bookOwn(who, await klass(boxing));
    expect((await may(who)).comeIn).toBe(true);
    expect((await mine(who)).people[0].checks[0]).toMatchObject({
      wants: null,
      held: false,
      coachLine: "No jumping until 1 May",
    });
    // Good for the setting's 12 months: a reminder two weeks before, then held again.
    const [check] = await checksOf(who);
    expect(check.goodUntil.slice(0, 10)).toBe("2027-03-05");
    expect((await runHealthSweep(db, { clock: () => new Date(later(340)) })).reminded).toBe(0);
    await runHealthSweep(db, { clock: () => new Date(later(352)) });
    await post(later(352));
    expect(mailTo(who).at(-1)?.subject).toBe("Look at your form again");
    expect((await may(who, later(364))).book).toBe(true);
    expect((await may(who, later(366))).book).toBe(false);
  });

  it("asked for more: the person reads what for, and nobody else", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    await sendLetter(who);
    await decide(who, { what: "more", ask: ASKED, wants: "letter" });
    expect((await mine(who)).people[0].checks[0]).toMatchObject({ wants: "letter", asked: ASKED });
    expect((await may(who)).book).toBe(false);
    // Somebody else changed it meanwhile: an old page's OK is refused.
    const old = await checkOf(who);
    await sendLetter(who);
    expect(
      await refusal(run("health.decide", { id: old.id, rev: old.rev, what: "ok" }, staff())),
    ).toMatchObject({ code: "conflict", details: { rule: "health_changed" } });
  });

  it("an email says a form was read, and nothing of what it said", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    await sendLetter(who);
    await decide(who, { what: "limits", coachLine: "No jumping" });
    await post();
    const [one] = mailTo(who);
    expect(one?.subject).toBe("We've read your form");
    expect(JSON.stringify(mailTo(who))).not.toMatch(/doctor|letter|heart|jumping|hold/i);
  });
});

describe("the other choices", () => {
  it("a no, and a yes that only tells the health team, change nothing", async () => {
    const who = await buyer();
    await answer(who, ["medicine"]);
    await bookOwn(who, await klass(boxing));
    expect((await may(who)).comeIn).toBe(true);
    expect(await checksOf(who)).toEqual([]);
  });

  it("hold until read: waits for staff, and a day later the owner is told, once", async () => {
    const who = await buyer();
    await answer(who, ["sore"]);
    expect((await refusal(bookOwn(who, await klass(yoga)))).message).toContain(
      "We're reading your health answers.",
    );
    const title = async () =>
      Number(
        (
          await rawSql.first<{ n: number }>(
            "SELECT count(*) AS n FROM core_notifications WHERE user_id = ? AND dedupe_key LIKE 'health%' AND created_at >= ?",
            admin.id,
            later(1),
          )
        )?.n,
      );
    await runHealthSweep(db, { clock: () => new Date(later(0.5)) });
    expect(await title()).toBe(0);
    await runHealthSweep(db, { clock: () => new Date(later(1.1)) });
    const once = await title();
    expect(once).toBeGreaterThan(0);
    await runHealthSweep(db, { clock: () => new Date(later(1.2)) });
    expect(await title()).toBe(once);
  });

  it("only the classes chosen: the rest, and the door, stay open", async () => {
    const who = await buyer();
    await answer(who, ["expecting"]);
    await bookOwn(who, await klass(yoga));
    expect((await refusal(bookOwn(who, await klass(boxing)))).details.rule).toBe("person_on_hold");
    const now = await may(who);
    expect([now.book, now.comeIn]).toEqual([true, true]);
  });

  it("days off are over by the clock, with nothing run", async () => {
    const who = await buyer();
    await answer(who, ["knock"]);
    const k = await klass(yoga, later(20));
    expect((await refusal(bookOwn(who, k, later(13.9)))).details).toMatchObject({
      rule: "person_on_hold",
      until: later(14),
    });
    await bookOwn(who, k, later(14));
  });

  it("answering again: an open check stays, and a second yes asks for the most", async () => {
    const who = await buyer();
    await answer(who, ["sore"]);
    await answer(who, []);
    expect((await may(who)).book).toBe(false);
    await answer(who, ["heart", "expecting"]);
    const checks = await checksOf(who);
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ wants: "staff", everything: true });
    expect((await checkOf(who)).need).toBe("letter");
  });
});

describe("a child", () => {
  it("a parent answers and sends; the child is told only that; the parent still books", async () => {
    const parent = await buyer("parent");
    const child = await buyer("child");
    await run(
      "person.link.add",
      { guardianId: parent.principal.personId, dependantId: child.principal.personId },
      staff(),
    );
    await run(
      "person.birthDate.set",
      { personId: child.principal.personId, birthDate: "2015-06-01" },
      staff(),
    );
    await answer(parent, ["heart"], NOW, { forPersonId: child.principal.personId });
    const k = await klass(yoga);
    expect((await refusal(bookOwn(parent, k, NOW, child.principal.personId))).message).toContain(
      "letter",
    );
    await bookOwn(parent, k);

    const childs = await mine(child);
    expect(childs.people[0]).toMatchObject({ parentAnswers: true, checks: [] });
    const kids = (await mine(parent)).people.find((p: Any) => p.firstName !== null);
    expect(
      await refusal(run("me.health.send", { checkId: kids.checks[0].id, words: "x" }, as(child))),
    ).toMatchObject({ details: { rule: "guardian" } });
    await sendLetter(parent, NOW, child.principal.personId);
    await decide(child, { what: "ok" });
    await post();
    expect(mailTo(child)).toEqual([]);
    expect(mailTo(parent)).toHaveLength(1);
    // Another person's check is not found by its id.
    const stranger = await buyer("stranger");
    expect(
      (await refusal(run("me.health.letterForm", { checkId: kids.checks[0].id }, as(stranger))))
        .code,
    ).toBe("not_found");
  });
});

describe("somebody hurt here", () => {
  it("staff start it, the person says they are better, and it opens when that is read", async () => {
    const who = await buyer();
    const personId = who.principal.personId;
    expect(
      (await refusal(run("health.hurt.start", { personId, wants: "words" }, staff(NOW, {}, coach))))
        .code,
    ).toBe("forbidden");
    await run("health.hurt.start", { personId, wants: "words", note: SECRET }, staff());
    expect((await may(who)).comeIn).toBe(false);
    const [check] = (await mine(who)).people[0].checks;
    expect(check).toMatchObject({ source: "hurt", wants: "words" });
    expect(JSON.stringify(await mine(who))).not.toContain(SECRET);
    await run("me.health.send", { checkId: check.id, words: "My ankle is fine now" }, as(who));
    await decide(who, { what: "ok" });
    expect((await may(who)).comeIn).toBe(true);
    await post();
    expect(mailTo(who).map((m) => m.subject)).toContain("We've read your form");
  });
});

/** The provider's side of one subscription. */
const providers = (id: string, over: Partial<ProviderSubscription>): ProviderSubscription => ({
  provider: "fake",
  ref: `fsub_${id}`,
  customerRef: `fcus_${id}`,
  subscriptionId: id,
  status: "trialing",
  amount: 4500,
  currency: CURRENCY,
  interval: "month",
  intervalCount: 1,
  cancelAtPeriodEnd: false,
  cancelAt: null,
  trialEnd: null,
  currentPeriodStart: NOW,
  currentPeriodEnd: null,
  canceledAt: null,
  endedAt: null,
  endReason: null,
  observedAt: NOW,
  ...over,
});
const deliver = (subscription: ProviderSubscription, trigger: "checkout_completed" | "updated") =>
  payments.deliver(
    {
      kind: "subscription",
      provider: "fake",
      eventId: unique("fevt"),
      trigger,
      subscription,
      occurredAt: subscription.observedAt,
    },
    () => new Date(subscription.observedAt),
  );

describe("paying", () => {
  it("joining finishes, and the first payment is taken the day they are cleared", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const started = await run(
      "subscription.start",
      { plan: { object: PLAN, id: plan }, returnUrl: RETURN },
      as(who),
    );
    expect(started.waits).toBe(true);
    const id = started.subscriptionId as string;
    const page = payments.gw.subscriptions.find((s) => s.subscriptionId === id) as Any;
    expect(Date.parse(page.trialEnd)).toBeGreaterThan(Date.parse(later(700)));
    expect(page.description).toContain("Your first payment starts when you can train.");
    const got = await deliver(
      providers(id, {
        amount: page.amount,
        trialEnd: page.trialEnd,
        currentPeriodEnd: page.trialEnd,
      }),
      "checkout_completed",
    );
    expect(got.result).toMatchObject({ outcome: "applied" });
    // Nobody is shown the far date.
    const before = await run("subscription.get", { id }, staff());
    expect(before).toMatchObject({ state: "trialing", trialEnd: null, currentPeriodEnd: null });
    await runPlanPriceSweep(db, extras(later(5)));
    expect(payments.gw.changes.filter((c) => c.request.subscriptionId === id)).toEqual([]);

    await sendLetter(who, later(9));
    const said = await decide(who, { what: "ok" }, later(10));
    expect(said).toMatchObject({ canBook: true, paymentStarted: true });
    const asks = payments.gw.changes.filter((c) => c.request.subscriptionId === id);
    expect(asks).toHaveLength(1);
    expect(asks[0]?.request).toMatchObject({ amount: page.amount });
    expect(String(asks[0]?.request.startsAt).slice(0, 10)).toBe(later(10).slice(0, 10));
    // Asked once: neither the cron nor a second read asks again.
    await runPlanPriceSweep(db, extras(later(11)));
    expect(payments.gw.changes.filter((c) => c.request.subscriptionId === id)).toHaveLength(1);
  });

  it("a joining fee is taken with that first payment, once, and nothing on the page", async () => {
    const who = await buyer();
    const withFee = await create(PLAN, { name: "With a fee", price: 6200 });
    await create(`${EXT}.fee`, { name: "Joining", plan: withFee, amount: 75 });
    await answer(who, ["heart"]);
    const started = await run(
      "subscription.start",
      { plan: { object: PLAN, id: withFee }, returnUrl: RETURN },
      as(who),
    );
    expect(started).toMatchObject({ waits: true, today: 0, fees: [] });
    const id = started.subscriptionId as string;
    const page = payments.gw.subscriptions.find((s) => s.subscriptionId === id) as Any;
    expect(page.fees).toBeUndefined();
    expect(page.description).toContain("when you can train, with $75.00 to join.");
    await deliver(
      providers(id, {
        amount: page.amount,
        trialEnd: page.trialEnd,
        currentPeriodEnd: page.trialEnd,
      }),
      "checkout_completed",
    );
    const charges = () =>
      rawSql.all("SELECT * FROM core_pending_charge WHERE subscription_id = ?", id) as Promise<
        Any[]
      >;
    expect(await charges()).toEqual([]);
    // Something else owed meanwhile is an order to pay, not left for a payment that may be far off.
    const other = await run(
      "charge.add",
      { personId: who.principal.personId, amount: 1000, title: "Late cancel" },
      staff(),
    );
    expect(other).toMatchObject({ state: "ordered" });

    await sendLetter(who, later(9));
    await decide(who, { what: "ok" }, later(10));
    await runPlanPriceSweep(db, extras(later(11)));
    expect(await charges()).toMatchObject([
      {
        title: "Joining",
        state: "waiting",
        person_id: who.principal.personId,
        rule: "joining_fee",
      },
    ]);
    await runOwingDue({ crm: db, integrations: mail.runtime, clock: () => new Date(later(10)) });
    expect((await charges())[0].provider_ref).toBeTruthy();
  });

  it("somebody not held joins and pays as today", async () => {
    const who = await buyer();
    await answer(who, ["medicine", "expecting"]);
    const started = await run(
      "subscription.start",
      { plan: { object: PLAN, id: plan }, returnUrl: RETURN },
      as(who),
    );
    expect(started.waits).toBe(false);
    const page = payments.gw.subscriptions.find(
      (s) => s.subscriptionId === started.subscriptionId,
    ) as Any;
    expect(page.trialEnd).toBeUndefined();
  });

  it("a pass is refused before paying to somebody held; a shirt is sold", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const buy = (object: string, id: string) =>
      run("order.start", { lines: [{ object, id }], returnUrl: RETURN }, as(who));
    const opened = payments.gw.checkouts.length;
    const refused = await refusal(buy(PASS, pass));
    expect(refused.details.rule).toBe("person_on_hold");
    expect(refused.message).toContain("letter");
    expect(payments.gw.checkouts).toHaveLength(opened);
    await buy(SHIRT, shirt);
  });

  it("a visitor who says yes is stopped before paying and told why, and nobody else is named", async () => {
    await does("expecting", "read");
    const email = `${unique("guest").toLowerCase()}@buyers.example`;
    const buy = (yes: string[], to = email) =>
      run(
        "order.start",
        {
          lines: [{ object: PASS, id: pass }],
          returnUrl: RETURN,
          email: to,
          agreements: [
            { versionId: form.versionId, typedName: "Fixture Visitor", answers: answers(yes) },
          ],
        },
        visitor(),
      );
    const opened = payments.gw.checkouts.length;
    const refused = await refusal(buy(["expecting"]));
    expect(refused.message).toContain("We need to talk to you before you train.");
    expect(refused.message).toContain("Nothing was charged.");
    expect(payments.gw.checkouts).toHaveLength(opened);
    // A held member's address typed by a stranger says nothing about them.
    const held = await buyer();
    await answer(held, ["heart"]);
    await buy([], held.email);
    await does("expecting", "read", { only: [{ object: KIND, id: boxing }] });
  });
});

describe("paying by card in the app", () => {
  /** Everything the host or the payment provider would have if a place were held or money asked. */
  const nothing = async () => ({
    records: await rawSql.all(`SELECT id FROM x_${EXT}_booking`),
    orders: await rawSql.all("SELECT id FROM core_order"),
    claims: await rawSql.all("SELECT held, taken FROM core_capacity WHERE held + taken > 0"),
    pages: payments.gw.checkouts.length,
    plans: payments.gw.subscriptions.length,
  });
  const holdPlace = (who: Buyer, id: string, forPersonId?: string) =>
    run(
      "order.startHeld",
      {
        object: BOOKING,
        values: { klass: id },
        inApp: true,
        ...(forPersonId ? { forPersonId } : {}),
      },
      as(who, NOW, { tool: { extension: EXT, tool: "book" } }),
    );

  it("a class: refused before a place is held or a page opens, and told why", async () => {
    const who = await buyer();
    const on = await klass(yoga);
    expect(await holdPlace(who, on)).toMatchObject({ total: 2400, state: "pending" });
    const held = await buyer();
    await answer(held, ["heart"]);
    const before = await nothing();
    const refused = await refusal(holdPlace(held, on));
    expect(refused.details.rule).toBe("person_on_hold");
    expect(refused.message).toContain("letter");
    expect(await nothing()).toEqual(before);
  });

  it("a class a yes holds by its kind is refused too, and another kind is sold", async () => {
    await does("expecting", "read", { only: [{ object: KIND, id: boxing }] });
    const who = await buyer();
    await answer(who, ["expecting"]);
    const before = await nothing();
    expect((await refusal(holdPlace(who, await klass(boxing)))).details.rule).toBe(
      "person_on_hold",
    );
    expect(await nothing()).toEqual(before);
    expect((await holdPlace(who, await klass(yoga))).state).toBe("pending");
  });

  it("for a child, it is the child's answers that hold, and a pass is refused the same way", async () => {
    const parent = await buyer("parent");
    const child = await buyer("child");
    await run(
      "person.link.add",
      { guardianId: parent.principal.personId, dependantId: child.principal.personId },
      staff(),
    );
    const forPersonId = child.principal.personId;
    await answer(parent, ["heart"], NOW, { forPersonId });
    await answer(parent, []);
    const on = await klass(yoga);
    const before = await nothing();
    expect((await refusal(holdPlace(parent, on, forPersonId))).details.rule).toBe("person_on_hold");
    const buy = (who?: string) =>
      run(
        "order.startInApp",
        { lines: [{ object: PASS, id: pass }], ...(who ? { forPersonId: who } : {}) },
        as(parent),
      );
    expect((await refusal(buy(forPersonId))).details.rule).toBe("person_on_hold");
    expect(await nothing()).toEqual(before);
    expect((await buy()).state).toBe("pending");
  });

  it("a plan: they join, nothing is charged, and the app is told that it waits", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const charged = payments.gw.checkouts.length;
    const { subscriptionId: id } = await run(
      "subscription.startInApp",
      { plan: { object: PLAN, id: plan } },
      as(who),
    );
    const state = () => run("subscription.inAppState", { id }, as(who));
    expect(await state()).toEqual({ state: "to_pay", waits: true });
    const page = payments.gw.subscriptions.find((s) => s.subscriptionId === id) as Any;
    expect(Date.parse(page.trialEnd)).toBeGreaterThan(Date.parse(later(700)));
    await deliver(
      providers(id, {
        amount: page.amount,
        trialEnd: page.trialEnd,
        currentPeriodEnd: page.trialEnd,
      }),
      "checkout_completed",
    );
    expect(await state()).toEqual({ state: "paid", waits: true });
    expect(payments.gw.checkouts).toHaveLength(charged);
    expect(payments.gw.changes.filter((c) => c.request.subscriptionId === id)).toEqual([]);
    await sendLetter(who, later(1));
    await decide(who, { what: "ok" }, later(2));
    expect(await state()).toEqual({ state: "paid", waits: false });
  });

  it("a plan for somebody not held says nothing of waiting", async () => {
    const who = await buyer();
    await answer(who, []);
    const { subscriptionId: id } = await run(
      "subscription.startInApp",
      { plan: { object: PLAN, id: plan } },
      as(who),
    );
    expect(await run("subscription.inAppState", { id }, as(who))).toEqual({
      state: "to_pay",
      waits: false,
    });
  });
});

describe("one that waits, and never starts", () => {
  /** `payer` joined for `holder` (themselves by default), who is held; the provider has confirmed. */
  const waitingFor = async (payer: Buyer, holder = payer, fee = false) => {
    const planId = fee ? await create(PLAN, { name: "With a fee", price: 6200 }) : plan;
    if (fee) await create(`${EXT}.fee`, { name: "Joining", plan: planId, amount: 75 });
    const started = await run(
      "subscription.start",
      {
        plan: { object: PLAN, id: planId },
        returnUrl: RETURN,
        personId: payer.principal.personId,
        email: payer.email,
        holderPersonId: holder.principal.personId,
      },
      staff(),
    );
    expect(started.waits).toBe(true);
    const id = started.subscriptionId as string;
    const page = payments.gw.subscriptions.find((s) => s.subscriptionId === id) as Any;
    const read = {
      amount: page.amount,
      trialEnd: page.trialEnd,
      currentPeriodEnd: page.trialEnd,
    };
    return { id, read, confirm: () => deliver(providers(id, read), "checkout_completed") };
  };
  const erase = async (who: Buyer) => {
    await run("person.delete", { id: who.principal.personId }, staff());
    await run("person.erase", { id: who.principal.personId }, staff());
  };
  const asked = (id: string) =>
    payments.gw.changes
      .filter((c) => c.request.subscriptionId === id)
      .map((c) => [c.method, c.request.when]);
  const waitState = async (id: string) =>
    (await rawSql.all<Any>("SELECT state FROM core_health_wait WHERE subscription_id = ?", id))[0]
      ?.state;
  const sweep = (days: number) => runPlanPriceSweep(db, extras(later(days)));

  it("somebody suspended meanwhile: cleared to train, and charged only once that is over", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const { id, confirm } = await waitingFor(who);
    await confirm();
    const given = await run(
      "warning.give",
      {
        personId: who.principal.personId,
        does: "suspend",
        about: "Fixture reason",
        until: later(10).slice(0, 10),
        message: "Told.",
      },
      staff(),
    );
    // Nothing is taken while it waits, so there is nothing to pause.
    expect(given.payments).toMatchObject([{ ok: true, why: null }]);
    await sendLetter(who, later(1));
    await decide(who, { what: "ok" }, later(2));
    await sweep(3);
    expect(asked(id)).toEqual([]);
    await run("warning.end", { id: given.id }, staff());
    await sweep(4);
    expect(asked(id)).toEqual([["changeSubscription", "next_period"]]);
  });

  it("erasing the holder ends it at once, and the payer is never charged", async () => {
    const [payer, holder] = [await buyer("payer"), await buyer("holder")];
    await answer(holder, ["heart"]);
    const { id, confirm } = await waitingFor(payer, holder);
    await confirm();
    await erase(holder);
    expect(asked(id)).toEqual([["cancelSubscription", "now"]]);
    await sweep(1);
    expect(asked(id).map(([method]) => method)).not.toContain("changeSubscription");
  });

  it("nor is somebody who was both, though the erase could not reach the provider", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const { id, confirm } = await waitingFor(who);
    await confirm();
    payments.gw.nextCancel = "throw";
    await erase(who);
    expect(await waitState(id)).toBe("waiting");
    // The host's own step asks again, to end it and never to start it.
    await sweep(1);
    expect(asked(id)).toEqual([
      ["cancelSubscription", "now"],
      ["cancelSubscription", "now"],
    ]);
    expect(await waitState(id)).toBe("over");
  });

  it("nor when the provider confirms the page after the erase", async () => {
    const [payer, holder] = [await buyer("payer"), await buyer("holder")];
    await answer(holder, ["heart"]);
    const { id, confirm } = await waitingFor(payer, holder);
    await erase(holder);
    await confirm();
    expect(asked(id)).toEqual([["cancelSubscription", "now"]]);
    await sweep(1);
    expect(asked(id)).toHaveLength(1);
  });

  it("fifty who stay held keep nobody behind them waiting", async () => {
    const [stuck, rested, gone] = [
      await buyer("stuck"),
      await buyer("rested"),
      await buyer("gone"),
    ];
    for (const who of [stuck, gone]) await answer(who, ["heart"]);
    await answer(rested, ["knock"]);
    const first = await waitingFor(stuck);
    const behind = await waitingFor(rested);
    const erased = await waitingFor(gone);
    for (const each of [first, behind, erased]) await each.confirm();
    // Fifty more like the first, all older than the two behind them.
    const cols = await rawSql.all<Any>(
      `SELECT column_name AS name FROM information_schema.columns
       WHERE table_name = 'core_subscription' AND table_schema = current_schema()
         AND column_name NOT IN ('id', 'provider_ref')`,
    );
    const rest = cols.map((c) => `"${c.name}"`).join(", ");
    await rawSql.run(
      `INSERT INTO core_subscription (id, provider_ref, ${rest})
       SELECT 'held_' || n, 'held_ref_' || n, ${rest}
       FROM core_subscription, generate_series(1, 50) AS n WHERE id = ?`,
      first.id,
    );
    await rawSql.run(
      `INSERT INTO core_health_wait (subscription_id, terms, state, created_at)
       SELECT 'held_' || n, terms, 'waiting', created_at - interval '1 day'
       FROM core_health_wait, generate_series(1, 50) AS n WHERE subscription_id = ?`,
      first.id,
    );
    payments.gw.nextCancel = "throw";
    await erase(gone);
    // Fourteen days off, over by the clock: nobody decides anything.
    await sweep(2);
    expect(asked(behind.id)).toEqual([]);
    await sweep(15);
    expect(asked(behind.id).map(([method]) => method)).toEqual(["changeSubscription"]);
    expect(await waitState(behind.id)).toBe("started");
    expect(await waitState(erased.id)).toBe("over");
    expect(asked(first.id)).toEqual([]);
    expect(await waitState("held_1")).toBe("waiting");
  });

  it("one set to end at the provider is not started when they are cleared", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const { id, read, confirm } = await waitingFor(who);
    await confirm();
    await deliver(
      providers(id, { ...read, cancelAtPeriodEnd: true, observedAt: later(1) }),
      "updated",
    );
    await sendLetter(who, later(2));
    await decide(who, { what: "ok" }, later(3));
    await sweep(4);
    expect(asked(id)).toEqual([]);
  });

  it("a joining fee whose start was refused is taken off when it ends, not owed", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const { id, read, confirm } = await waitingFor(who, who, true);
    await confirm();
    await sendLetter(who, later(1));
    payments.gw.nextChange = "refused";
    await decide(who, { what: "ok" }, later(2));
    expect(await waitState(id)).toBe("waiting");
    // Being given to the provider, with its answer lost, when the membership ends.
    payments.gw.nextCharge = "lost";
    const owing = (at: number) => ({
      crm: db,
      integrations: mail.runtime,
      events,
      clock: () => new Date(later(at)),
    });
    await runOwingDue(owing(2));
    await deliver(
      providers(id, {
        ...read,
        status: "canceled",
        endedAt: later(3),
        endReason: "canceled",
        observedAt: later(3),
      }),
      "updated",
    );
    await runOwingHour(owing(4));
    await sweep(4);
    const charges = await rawSql.all<Any>(
      "SELECT state, order_id FROM core_pending_charge WHERE person_id = ?",
      who.principal.personId,
    );
    expect(charges).toEqual([{ state: "removed", order_id: null }]);
    expect(await waitState(id)).toBe("over");
    const orders = await rawSql.all(
      "SELECT id FROM core_order WHERE person_id = ?",
      who.principal.personId,
    );
    expect(orders).toEqual([]);
  });

  it("a joining fee of one that did start is still owed when the next one ends too", async () => {
    const who = await buyer();
    await answer(who, ["heart"]);
    const { id, read, confirm } = await waitingFor(who, who, true);
    await confirm();
    // Moved there when the first one ended: that one never waited.
    await rawSql.run("DELETE FROM core_health_wait WHERE subscription_id = ?", id);
    await rawSql.run(
      `INSERT INTO core_pending_charge (id, person_id, amount, currency, title, source, rule,
         occasion, state, subscription_id, created_at)
       VALUES ('moved', ?, 7500, 'AUD', 'Joining', 'rule', 'joining_fee', 'joining_fee:first:x',
         'waiting', ?, ?)`,
      who.principal.personId,
      id,
      NOW,
    );
    await deliver(
      providers(id, {
        ...read,
        status: "canceled",
        endedAt: later(1),
        endReason: "canceled",
        observedAt: later(1),
      }),
      "updated",
    );
    await runOwingHour({
      crm: db,
      integrations: mail.runtime,
      events,
      clock: () => new Date(later(2)),
    });
    const [fee] = await rawSql.all<Any>(
      "SELECT state, order_id FROM core_pending_charge WHERE id = 'moved'",
    );
    expect(fee.state).not.toBe("removed");
    expect(fee.order_id).toBeTruthy();
  });
});

describe("erasing", () => {
  it("keeps what a decision was read from until its date, without the name, and says so", async () => {
    const who = await buyer();
    const personId = who.principal.personId;
    await answer(who, ["heart"]);
    const file = await sendLetter(who);
    await decide(who, { what: "ok" });
    const preview = await run("agreement.erasePreview", { personId }, staff());
    expect(preview.healthKept).toMatchObject({ answers: 1, letters: 1 });
    expect(preview.healthKept.until.slice(0, 4)).toBe("2033");
    await run("person.delete", { id: personId }, staff());
    await run("person.erase", { id: personId }, staff());
    const rows = await rawSql.all<Any>(
      "SELECT c.id, c.person_id, c.keep_until, s.sent_by FROM core_health_check c JOIN core_health_sent s ON s.check_id = c.id WHERE s.file_id = ?",
      file,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ person_id: null, sent_by: null });
    // Still the health team's alone, and the database refuses to lose it early.
    expect((await run("photo.open", { ids: [file] }, staff())).items).toHaveLength(1);
    expect((await run("photo.open", { ids: [file] }, staff(NOW, {}, coach))).items).toHaveLength(0);
    await expect(
      rawSql.run("DELETE FROM core_health_check WHERE id = ?", rows[0].id),
    ).rejects.toThrow(/core_health_check_kept/);
    expect((await runHealthRetention(db, { clock: () => new Date(later(365)) })).purged).toBe(0);
  });
});
