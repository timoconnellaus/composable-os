// Stage 178 (ADRs 2380 to 2383): a waiver that ends, who signs it and where, a guest's link, a
// witness, photo answers, whom to call in an emergency and a child's care details, on a fixture gym
// with a plan and classes people book. The clock is each test's own; the email is a double. The
// shipped Bookings pack's class list: packs/bookings and apps/runner.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  createInvoker,
  createRegistry,
  newId,
  sendWaiverMail,
} from "../src/index.ts";
import { holdRoleToday } from "../src/pack-role-today.ts";
import { agreementBody, publishAgreement } from "./agreement-fixtures.ts";
import { connectMail, mailDouble } from "./agreement-mail-double.ts";
import { fixtureOperations } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, createBuyer, orderRegistry, outside, refusal } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const invoker = createInvoker(createRegistry([...orderRegistry.list(), ...fixtureOperations]));
const run = (name: string, input: unknown, ctx: Any): Promise<Any> =>
  invoker.invokeByName(name, input, ctx);

const GYM = extId("wv");
const CLASS = `${GYM}.class`;
const VISIT = `${GYM}.visit`;
const POINT = `wv${Date.now().toString(36)}`;
/** Wednesday 1 March 2028, noon. */
const NOON = "2028-03-01T12:00:00.000Z";
const DAY = 86_400_000;
const later = (at: string, days: number) => new Date(Date.parse(at) + days * DAY).toISOString();

const mail = mailDouble(paymentsDouble(() => ({ emit() {} }) as Any).runtime);
const integrations = { ...mail.runtime, appOrigin: async () => "https://gym.example.com" };
let admin: ActingUser;
let main: string;
let klass: string;

const at = (now = NOON) => ({ integrations, clock: () => new Date(now) });
const staff = (name: string, input: unknown, now = NOON, user = admin) =>
  run(name, input, context(user, at(now) as Any));
const own = (who: Buyer, name: string, input: unknown = {}, now = NOON) =>
  run(name, input, outside(who.principal, at(now) as Any));
const visitor = (name: string, input: unknown, now = NOON) =>
  run(name, input, outside({ kind: "public" }, at(now) as Any));
/** The pack's own code, in a tool this member of staff called. */
const packTool = (name: string, input: unknown, startedBy: string | undefined = admin.id) =>
  run(
    name,
    input,
    context(admin, {
      ...at(),
      actor: "extension",
      origin: { surface: "extension", extensionId: GYM },
      extension: {
        id: GYM,
        permissions: { operations: ["care.listMarks", "person.careOnList"], modules: [] },
        tool: { name: "list", humanOnly: false, permission: null, startedBy },
      },
    } as Any),
  );

const buyer = (label = "member") => createBuyer(admin, label);
const personOf = (who: Buyer) => who.principal.personId;
const waiver = (points = [POINT], kind = "waiver", title?: string) =>
  publishAgreement((name, input) => staff(name, input, "2027-01-01T00:00:00.000Z"), kind, {
    points,
    ...(title ? { title } : {}),
  });
const rules = (documentId: string, change: Record<string, unknown>) =>
  staff("agreement.rules.save", { documentId, ...change });
const retire = (id: string) => staff("agreement.retire", { documentId: id });
const sign = (who: Buyer, versionId: string, now = NOON, extra = {}) =>
  own(who, "me.agreements.accept", { versionId, typedName: "Fixture Name", ...extra }, now);
const due = async (who: Buyer, now = NOON, input = {}) =>
  (await own(who, "me.agreements.due", input, now)).people.find((p: Any) => p.self);
const book = (who: Buyer, now = NOON, values = {}) =>
  own(who, "fixture.myCreate", { object: VISIT, values: { class: klass, ...values } }, now);
const endsOn = async (id: string) =>
  (
    await rawSql.first<{ ends_on: string }>(
      "SELECT CAST(ends_on AS text) AS ends_on FROM core_agreement_acceptance WHERE id = ?",
      id,
    )
  )?.ends_on;
/** Staff put somebody on the class, whatever is due for them. */
const onClass = async (personId: string, on = klass) => {
  const id = newId("record");
  await rawSql.run(
    `INSERT INTO x_${GYM}_visit (id, title, class, person, state, created_at, updated_at)
     VALUES (?, 'Visit', ?, ?, 'booked', ?, ?)`,
    id,
    on,
    personId,
    NOON,
    NOON,
  );
};
async function parentAndChild(): Promise<{ mum: Buyer; leo: string }> {
  const mum = await buyer("mum");
  const leo = (await staff("person.create", { givenName: "Leo", familyName: unique("Fixture") }))
    .id as string;
  await staff("person.birthDate.set", { personId: leo, birthDate: "2018-05-04" });
  await staff("person.link.add", { guardianId: personOf(mum), dependantId: leo });
  return { mum, leo };
}

beforeAll(async () => {
  admin = await createUser("admin");
  await connectMail(admin);
  const text = (label: string) => ({ type: "text" as const, label });
  await reconcile(
    manifest(GYM, {
      permissions: {
        read: [],
        write: [],
        operations: ["care.listMarks", "person.careOnList"],
        modules: [],
      },
      objects: {
        class: {
          label: "Class",
          plural: "Classes",
          titleField: "name",
          fields: {
            name: text("Name"),
            startsAt: { type: "datetime", label: "Starts" },
            location: { type: "relation", label: "Location", to: "location" },
          },
          located: { field: "location" },
          public: { read: ["name"] },
        },
        visit: {
          label: "Visit",
          plural: "Visits",
          titleField: "title",
          fields: {
            title: text("Title"),
            class: { type: "relation", label: "Class", to: CLASS },
            person: { type: "relation", label: "Person", to: "person" },
            madeBy: { type: "relation", label: "Made by", to: "person", readOnly: true },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "booked", label: "Booked" },
                { value: "cancelled", label: "Cancelled" },
              ],
            },
          },
          located: { path: "class.location" },
          states: {
            field: "state",
            initial: "booked",
            moves: [{ from: "booked", to: "cancelled", by: ["staff", "customer"], final: true }],
          },
          customer: {
            field: "person",
            read: ["person", "class", "state"],
            write: ["class", "state"],
            createOnly: ["class"],
            guardians: { write: true, madeBy: "madeBy" },
          },
          healthNotes: { list: "class", person: "person" },
          personRules: { person: "person", enter: ["booked"], at: "class.startsAt" },
          agreements: {
            point: POINT,
            label: "Before a visit",
            enter: ["booked"],
            person: "person",
          },
        },
      },
    } as Any),
  );
  main = (await staff("location.list", {})).items.find((l: Any) => l.main).id;
  klass = (
    await staff("record.create", {
      object: CLASS,
      values: { name: "Yoga", startsAt: later(NOON, 1) },
    })
  ).id;
  await staff("care.updateSettings", { photos: true, emergency: "asked" });
}, 120_000);

describe("how long a signature lasts", () => {
  it("ends on the last day of February when signed on the 29th for 12 months, and is asked again after", async () => {
    const doc = await waiver();
    const who = await buyer();
    expect(await refusal(book(who))).toMatchObject({ details: { rule: "agreements_due" } });
    const { id } = await sign(who, doc.versionId, "2028-02-29T09:00:00.000Z");
    expect(await endsOn(id)).toBe("2029-02-28");
    // Its last day counts, to the end.
    await book(who, "2029-02-28T23:30:00.000Z");
    const after = "2029-03-01T00:30:00.000Z";
    expect(await refusal(book(who, after))).toMatchObject({
      details: { rule: "agreements_due", documents: [{ documentId: doc.id }] },
    });
    // Signed again, for another year.
    expect(await endsOn((await sign(who, doc.versionId, after)).id)).toBe("2030-03-01");
    await book(who, after);
    await retire(doc.id);
  });

  it("is shown and can be signed again in its last two weeks, and never before", async () => {
    const doc = await waiver();
    const who = await buyer();
    const first = await sign(who, doc.versionId);
    // Again too early records nothing.
    expect((await sign(who, doc.versionId, later(NOON, 30))).id).toBe(first.id);
    expect((await due(who, "2029-02-14T12:00:00.000Z")).soon).toEqual([]);
    const soon = await due(who, "2029-02-16T12:00:00.000Z");
    expect(soon.due).toEqual([]);
    expect(soon.soon).toMatchObject([{ documentId: doc.id, endsOn: "2029-03-01" }]);
    const again = await sign(who, doc.versionId, "2029-02-16T12:00:00.000Z");
    expect(again.id).not.toBe(first.id);
    expect((await due(who, "2029-02-16T12:00:00.000Z")).soon).toEqual([]);
    await retire(doc.id);
  });

  it("says it is running out in what needs attention, and nothing before or once it is signed again", async () => {
    const doc = await waiver();
    await rules(doc.id, { lastsMonths: 12 });
    const who = await buyer("attention");
    await sign(who, doc.versionId);
    const kinds = async (now: string) =>
      (await own(who, "me.attention", {}, now)).items
        .filter((i: Any) => i.record.id === doc.id)
        .map((i: Any) => [i.kind, i.at]);
    const last = String(await endsOn((await own(who, "me.agreements.list", {})).items[0].id));
    const daysTo = (days: number) =>
      new Date(Date.parse(`${last}T03:00:00Z`) - days * 86_400_000).toISOString();
    expect(await kinds(daysTo(16))).toEqual([]);
    expect(await kinds(daysTo(10))).toEqual([["agree_soon", last]]);
    await sign(who, doc.versionId, daysTo(10));
    expect(await kinds(daysTo(10))).toEqual([]);
    await retire(doc.id);
  });

  it("holds a changed length for signatures from then on, and keeps the day of one made before", async () => {
    const doc = await waiver();
    const [before, after] = [await buyer(), await buyer()];
    const one = await sign(before, doc.versionId);
    await rules(doc.id, { lastsMonths: null });
    const two = await sign(after, doc.versionId);
    expect([await endsOn(one.id), await endsOn(two.id)]).toEqual(["2029-03-01", null]);
    await expect(
      rawSql.run("UPDATE core_agreement_acceptance SET ends_on = NULL WHERE id = ?", one.id),
    ).rejects.toThrow("core_agreement_acceptance_immutable");
    await retire(doc.id);
  });

  it("starts a new waiver at 12 months for members, visitors and guests, and leaves any other kind and an old document as they were", async () => {
    const doc = await waiver();
    const terms = await waiver([POINT], "terms");
    await rawSql.run("DELETE FROM core_agreement_rule WHERE document_id = ?", terms.id);
    const items = (await staff("agreement.rules", {})).items as Any[];
    const of = (id: string) => items.find((i) => i.documentId === id);
    expect(of(doc.id)).toMatchObject({
      lastsMonths: 12,
      asks: ["members", "visitors", "guests"],
      witness: false,
    });
    expect(of(terms.id)).toMatchObject({
      lastsMonths: null,
      asks: ["members", "visitors", "guests", "watchers"],
    });
    await retire(doc.id);
    await retire(terms.id);
  });

  it("asks everyone again on new words only when the business says so", async () => {
    const doc = await waiver();
    const who = await buyer();
    await sign(who, doc.versionId);
    const publish = async (number: number, change: string) => {
      const saved = await staff("agreement.draft.save", {
        id: doc.id,
        body: agreementBody(unique("New words")),
      });
      await staff("agreement.publish", {
        documentId: doc.id,
        draftHash: saved.hash,
        draftRev: saved.rev,
        number,
        change,
      });
    };
    await publish(2, "small");
    expect((await due(who)).due).toEqual([]);
    await publish(3, "agree_again");
    expect((await due(who)).due).toMatchObject([{ documentId: doc.id, reason: "agree_again" }]);
    await retire(doc.id);
  });

  it("emails the person two weeks before, once, from eight in the morning, and nobody who signed again", async () => {
    const doc = await waiver();
    const [who, again] = [await buyer(), await buyer()];
    await sign(who, doc.versionId);
    await sign(again, doc.versionId);
    await sign(again, doc.versionId, "2029-02-15T12:00:00.000Z");
    const sweep = (now: string) =>
      sendWaiverMail({ db: db.query, integrations, clock: () => new Date(now) });
    const sent = (to: Buyer) => mail.delivered.filter((m) => m.to.includes(to.email));
    const about = (to: Buyer) => sent(to).filter((m) => m.subject.includes("runs out"));
    await sweep("2029-02-15T07:59:00.000Z");
    expect(about(who)).toEqual([]);
    await sweep("2029-02-15T08:01:00.000Z");
    await sweep("2029-02-16T12:00:00.000Z");
    expect(about(who)).toMatchObject([{ subject: "Your waiver runs out on 1 Mar 2029" }]);
    expect(about(who)[0]?.text).toContain("runs out on 1 Mar 2029. Sign it now.");
    expect(about(again)).toEqual([]);
    await retire(doc.id);
  });

  it("emails a child's parent, not the child", async () => {
    const doc = await waiver();
    const { mum, leo } = await parentAndChild();
    await sign(mum, doc.versionId, NOON, { forPersonId: leo });
    await sendWaiverMail({
      db: db.query,
      integrations,
      clock: () => new Date("2029-02-16T12:00:00.000Z"),
    });
    expect(mail.delivered.filter((m) => m.to.includes(mum.email)).map((m) => m.subject)).toContain(
      "Leo's waiver runs out on 1 Mar 2029",
    );
    await retire(doc.id);
  });
});

describe("who signs, and where", () => {
  it("asks members only when the waiver is for members, and a visitor who buys a plan", async () => {
    const doc = await waiver();
    await rules(doc.id, { asks: ["members"] });
    const who = await buyer();
    await book(who);
    expect((await due(who)).due).toEqual([]);
    // What a refusal named can be read and signed before they are a member.
    expect((await due(who, NOON, { documentIds: [doc.id] })).due).toMatchObject([
      { documentId: doc.id },
    ]);
    await sign(who, doc.versionId);
    await retire(doc.id);
  });

  it("signs a part with its document, in one step, each with its own version", async () => {
    const base = await waiver();
    const part = await waiver([], "other", "Extra words for the river");
    const plain = await buyer("elsewhere");
    expect(await refusal(rules(part.id, { partOf: base.id }))).toMatchObject({
      details: { rule: "agreement_places_off" },
    });
    await staff("care.updateSettings", { places: true });
    const river = (await staff("location.create", { name: unique("River ") })).id as string;
    await rules(part.id, { partOf: base.id, places: [river] });
    expect(await refusal(rules(base.id, { partOf: part.id }))).toMatchObject({
      details: { rule: "agreement_part" },
    });
    const who = await buyer("river");
    await rawSql.run(
      `INSERT INTO core_person_location (person_id, location_id, set_at, set_by)
       VALUES (?, ?, ?, 'staff')`,
      personOf(who),
      river,
      NOON,
    );
    expect((await due(who)).due.map((d: Any) => [d.documentId, d.partOf])).toEqual([
      [base.id, null],
      [part.id, base.id],
    ]);
    // Asked of its own location's members and of nobody else.
    expect((await due(plain)).due.map((d: Any) => d.documentId)).toEqual([base.id]);
    await sign(who, base.versionId, NOON, { alsoVersionIds: [part.versionId] });
    expect((await due(who)).due).toEqual([]);
    const held = await rawSql.all<{ version_id: string; ends_on: string }>(
      `SELECT version_id, CAST(ends_on AS text) AS ends_on FROM core_agreement_acceptance
       WHERE person_id = ?`,
      personOf(who),
    );
    expect(held.map((h) => h.version_id).sort()).toEqual([base.versionId, part.versionId].sort());
    // A part lasts as long as the document it is signed with.
    expect(new Set(held.map((h) => h.ends_on))).toEqual(new Set(["2029-03-01"]));
    // Another document is not signed along with it.
    const other = await waiver([POINT], "terms");
    expect(
      await refusal(sign(plain, base.versionId, NOON, { alsoVersionIds: [other.versionId] })),
    ).toMatchObject({ details: { rule: "agreement_not_asked" } });
    for (const doc of [part, base, other]) await retire(doc.id);
    await staff("care.updateSettings", { places: false });
  });

  it("asks for a class's own location, whoever's home it is", async () => {
    const doc = await waiver();
    await staff("care.updateSettings", { places: true });
    const river = (await staff("location.create", { name: unique("River ") })).id as string;
    await rules(doc.id, { places: [river] });
    const there = (
      await staff("record.create", {
        object: CLASS,
        values: { name: "Kayak", startsAt: later(NOON, 1), location: river },
      })
    ).id;
    const who = await buyer();
    await book(who);
    expect(await refusal(book(who, NOON, { class: there }))).toMatchObject({
      details: { rule: "agreements_due", documents: [{ documentId: doc.id }] },
    });
    await sign(who, doc.versionId);
    await book(who, NOON, { class: there });
    // Signed there, so it is said to run out though that is not their home.
    const near = "2029-02-20T12:00:00.000Z";
    expect((await due(who, near)).soon).toMatchObject([{ documentId: doc.id }]);
    const items = (await own(who, "me.attention", {}, near)).items as Any[];
    expect(items.find((i) => i.record.id === doc.id)?.kind).toBe("agree_soon");
    await sendWaiverMail({ db: db.query, integrations, clock: () => new Date(near) });
    expect(mail.delivered.filter((m) => m.to.includes(who.email)).map((m) => m.subject)).toContain(
      "Your waiver runs out on 1 Mar 2029",
    );
    // Not asked of them once it has: their home is elsewhere.
    expect((await due(who, "2029-03-02T12:00:00.000Z")).due).toEqual([]);
    await retire(doc.id);
    await staff("care.updateSettings", { places: false });
    expect(main).toBeTruthy();
  });

  it("gives a witness once, by staff who may, and only where one is asked for", async () => {
    const doc = await waiver();
    const who = await buyer();
    const early = await buyer("early");
    const witnessed = (acceptanceId: string, user = admin) =>
      staff("agreement.witness", { acceptanceId, typedName: "Priya Nair" }, NOON, user);
    const before = await sign(early, doc.versionId, later(NOON, -1));
    expect(await refusal(witnessed(before.id))).toMatchObject({
      details: { rule: "agreement_no_witness" },
    });
    await staff("agreement.rules.save", { documentId: doc.id, witness: true });
    const { id } = await sign(who, doc.versionId);
    const witness = (user = admin) => witnessed(id, user);
    expect((await refusal(witness(await createUser("member")))).code).toBe("forbidden");
    await onClass(personOf(who));
    await onClass(personOf(early));
    const mark = async (of = who) =>
      (await packTool("care.listMarks", { records: VISIT, value: klass })).marks.find(
        (m: Any) => m.personId === personOf(of),
      ).sign;
    expect(await mark()).toBe("witness");
    // Whoever signed before it was turned on is as they were, whatever else is changed since.
    await rules(doc.id, { witness: true, lastsMonths: 6 });
    expect([await mark(early), await mark()]).toEqual([null, "witness"]);
    expect(await refusal(witnessed(before.id))).toMatchObject({
      details: { rule: "agreement_no_witness" },
    });
    await witness();
    expect(await mark()).toBe(null);
    expect(await refusal(witness())).toMatchObject({ details: { rule: "agreement_witnessed" } });
    const seen = await staff("agreement.person", { personId: personOf(who) });
    expect(seen.acceptances[0].witness).toEqual({ name: "Priya Nair", at: NOON });
    await retire(doc.id);
  });
});

describe("a witness to your own signature", () => {
  it("is somebody else, for your own and for a child you signed for", async () => {
    const doc = await waiver();
    await rules(doc.id, { witness: true });
    const { mum, leo } = await parentAndChild();
    // The parent works here too, with the same address.
    const coach = await createUser("admin");
    await rawSql.run("UPDATE core_user SET email = ? WHERE id = ?", mum.email, coach.id);
    const self = { ...coach, email: mum.email };
    const ids = [
      (await sign(mum, doc.versionId)).id,
      (await sign(mum, doc.versionId, NOON, { forPersonId: leo })).id,
    ];
    for (const acceptanceId of ids) {
      const witness = (user: ActingUser) =>
        staff("agreement.witness", { acceptanceId, typedName: "A Name" }, NOON, user);
      expect(await refusal(witness(self))).toMatchObject({
        details: { rule: "agreement_own_witness" },
      });
      await witness(admin);
    }
    await retire(doc.id);
  });
});

describe("a guest's link", () => {
  const linkOf = (to: string) => {
    const text = mail.delivered.filter((m) => m.to.includes(to)).at(-1)?.text ?? "";
    const [, id = "", token = ""] = /\/waiver\/([^?]+)\?token=([0-9a-f]{64})/.exec(text) ?? [];
    return { id, token };
  };
  const guest = async () => {
    const email = `${unique("guest").toLowerCase()}@guests.example`;
    const { id } = await staff("person.create", { givenName: "Ava", emails: [{ email }] });
    return { id: id as string, email };
  };

  it("lets a guest sign before they come, with no account, and staff see it", async () => {
    const doc = await waiver();
    const ava = await guest();
    await staff("agreement.link.send", { personId: ava.id });
    const link = linkOf(ava.email);
    const page = await visitor("agreement.link.view", link);
    expect(page).toMatchObject({ state: "waiting", firstName: "Ava", watching: false });
    expect(page.documents.map((d: Any) => d.id)).toEqual([doc.versionId]);
    expect(
      await refusal(
        visitor("agreement.link.sign", {
          ...link,
          typedName: "Ava Fixture",
          agreements: [{ versionId: "agv_other" }],
        }),
      ),
    ).toMatchObject({ details: { rule: "agreements_due" } });
    const signed = {
      ...link,
      typedName: "Ava Fixture",
      agreements: [{ versionId: doc.versionId }],
    };
    await visitor("agreement.link.sign", signed);
    expect(await visitor("agreement.link.view", link)).toMatchObject({
      state: "signed",
      documents: [],
    });
    expect(await refusal(visitor("agreement.link.sign", signed))).toMatchObject({
      details: { rule: "signing_signed" },
    });
    const seen = await staff("agreement.person", { personId: ava.id });
    expect(seen.link).toMatchObject({ as: "guest", state: "signed" });
    expect(seen.documents).toMatchObject([{ status: "current", endsOn: "2029-03-01" }]);
    expect(seen.acceptances).toMatchObject([{ by: "self", channel: "link", byLink: true }]);
    await retire(doc.id);
  });

  it("is one answer for a wrong id, a wrong token, an old link and a replaced one, and keeps no token", async () => {
    const doc = await waiver();
    const ava = await guest();
    await staff("agreement.link.send", { personId: ava.id, as: "guest" });
    const first = linkOf(ava.email);
    await staff("agreement.link.send", { personId: ava.id, as: "guest" });
    const link = linkOf(ava.email);
    expect(link.id).not.toBe(first.id);
    const answers = await Promise.all([
      refusal(visitor("agreement.link.view", first)),
      refusal(visitor("agreement.link.view", { ...link, id: "agl_nothing" })),
      refusal(visitor("agreement.link.view", { ...link, token: "0".repeat(64) })),
      refusal(visitor("agreement.link.view", link, later(NOON, 15))),
    ]);
    expect(new Set(answers.map((a) => a.code))).toEqual(new Set(["not_found"]));
    for (const table of ["core_agreement_link", "core_waiver_mail", "core_audit"]) {
      const { found } = (await rawSql.first<{ found: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM ${table} t WHERE to_jsonb(t)::text LIKE ?) AS found`,
        `%${link.token}%`,
      )) as { found: boolean };
      expect([table, Boolean(found)]).toEqual([table, false]);
    }
    // The third in a day goes; the fourth does not.
    await staff("agreement.link.send", { personId: ava.id });
    expect((await refusal(staff("agreement.link.send", { personId: ava.id }))).code).toBe(
      "rate_limited",
    );
    await retire(doc.id);
  });

  it("asks somebody who only watches what watchers are asked", async () => {
    const doc = await waiver();
    const ava = await guest();
    const send = () => staff("agreement.link.send", { personId: ava.id, as: "watching" });
    expect(await refusal(send())).toMatchObject({ details: { rule: "signing_not_needed" } });
    await rules(doc.id, { asks: ["watchers"] });
    await send();
    expect(await visitor("agreement.link.view", linkOf(ava.email))).toMatchObject({
      watching: true,
      documents: [{ id: doc.versionId }],
    });
    await retire(doc.id);
  });

  it("asks somebody who was sent a link to watch for the waiver once they book, that day and later", async () => {
    const doc = await waiver();
    const other = await waiver([POINT], "terms");
    await rules(other.id, { asks: ["watchers"] });
    const who = await buyer("watcher");
    await staff("agreement.link.send", { personId: personOf(who), as: "watching" });
    // While they only watch, what watchers sign is all there is.
    expect((await due(who)).due.map((d: Any) => d.documentId)).toEqual([other.id]);
    for (const now of [NOON, later(NOON, 400)]) {
      expect(await refusal(book(who, now))).toMatchObject({
        details: { rule: "agreements_due", documents: [{ documentId: doc.id }] },
      });
    }
    // The link says what they are only while it is good.
    expect((await due(who, later(NOON, 15))).due.map((d: Any) => d.documentId)).toEqual([doc.id]);
    await onClass(personOf(who));
    const { marks } = await packTool("care.listMarks", { records: VISIT, value: klass });
    expect(marks.find((m: Any) => m.personId === personOf(who)).sign).toBe("due");
    await sign(who, doc.versionId);
    await book(who);
    await retire(doc.id);
    await retire(other.id);
  });

  it("is never for a child, nor for somebody with no address", async () => {
    const doc = await waiver();
    const { leo } = await parentAndChild();
    expect(await refusal(staff("agreement.link.send", { personId: leo }))).toMatchObject({
      details: { rule: "agreement_minor" },
    });
    const { id } = await staff("person.create", { givenName: "Nobody" });
    expect(await refusal(staff("agreement.link.send", { personId: id }))).toMatchObject({
      details: { rule: "signing_no_address" },
    });
    // Nor once a date of birth says so, after it was sent.
    const ava = await guest();
    await staff("agreement.link.send", { personId: ava.id });
    await staff("person.birthDate.set", { personId: ava.id, birthDate: "2015-01-01" });
    const link = linkOf(ava.email);
    expect(await refusal(visitor("agreement.link.view", link))).toMatchObject({
      details: { rule: "agreement_minor" },
    });
    await retire(doc.id);
  });
});

describe("photos", () => {
  const mine = async (who: Buyer, id = personOf(who)) =>
    (await own(who, "me.care.view")).people.find((p: Any) => p.personId === id);
  const mark = async (id: string) =>
    (await packTool("care.listMarks", { records: VISIT, value: klass })).marks.find(
      (m: Any) => m.personId === id,
    )?.photos;

  it("shows a no on the class list at once, keeps every answer with its day, and tells staff to look", async () => {
    const who = await buyer("photo");
    const id = personOf(who);
    await onClass(id);
    expect(await mark(id)).toEqual({ app: null, ads: null });
    await own(who, "me.care.update", { photos: { app: true, ads: false } });
    expect(await mark(id)).toEqual({ app: true, ads: false });
    await own(who, "me.care.update", { photos: { app: false } }, later(NOON, 2));
    expect(await mark(id)).toEqual({ app: false, ads: false });
    const seen = await staff("person.care", { personId: id });
    expect(seen.history.map((h: Any) => [h.use, h.answer, h.by, h.at])).toEqual([
      ["app", false, "self", later(NOON, 2)],
      expect.arrayContaining([expect.anything()]),
      expect.arrayContaining([expect.anything()]),
    ]);
    const notes = await staff("notification.list", { limit: 50 });
    expect(notes.items.map((n: Any) => n.title).join("\n")).toMatch(/said no to photos in the app/);
    // The same answer again is no new answer, and none is ever changed.
    await own(who, "me.care.update", { photos: { app: false } }, later(NOON, 3));
    expect((await staff("person.care", { personId: id })).history).toHaveLength(3);
    await expect(
      rawSql.run("UPDATE core_photo_consent SET answer = true WHERE person_id = ?", id),
    ).rejects.toThrow("core_photo_consent_immutable");
  });

  it("is a parent's to answer for a child, any time, and never the child's", async () => {
    const { mum, leo } = await parentAndChild();
    await own(mum, "me.care.update", { personId: leo, photos: { app: true, ads: true } });
    await own(mum, "me.care.update", { personId: leo, photos: { ads: false } }, later(NOON, 1));
    expect((await mine(mum, leo)).photos).toEqual({ app: true, ads: false });
    expect((await staff("person.care", { personId: leo })).history[0]).toMatchObject({
      use: "ads",
      answer: false,
      by: "guardian",
      at: later(NOON, 1),
    });
    const child = await buyer("teen");
    await staff("person.birthDate.set", { personId: personOf(child), birthDate: "2013-01-01" });
    expect((await mine(child)).mayChange).toBe(false);
    expect(await refusal(own(child, "me.care.update", { photos: { app: true } }))).toMatchObject({
      details: { rule: "care_guardian" },
    });
    // Somebody else's child is not there.
    const other = await buyer("other");
    expect(
      (await refusal(own(other, "me.care.update", { personId: leo, photos: { app: true } }))).code,
    ).toBe("not_found");
  });

  it("asks a child again for themselves once they are grown up, whatever their parent said yes to", async () => {
    const { mum, leo } = await parentAndChild();
    await own(mum, "me.care.update", { personId: leo, photos: { app: true, ads: false } });
    const seen = async (now: string) => (await staff("person.care", { personId: leo }, now)).photos;
    expect(await seen("2036-05-03T12:00:00.000Z")).toEqual({ app: true, ads: false });
    const grown = "2036-05-05T12:00:00.000Z";
    expect(await seen(grown)).toEqual({ app: null, ads: false });
    // Their no still sends staff to look: photos may be up on the yes their parent gave.
    await staff("person.care.update", { personId: leo, photos: { app: false } }, grown);
    expect(await seen(grown)).toEqual({ app: false, ads: false });
    const notes = (await staff("notification.list", { limit: 50 })).items as Any[];
    expect(notes.filter((n) => n.link?.id === leo).map((n) => n.title)).toEqual([
      "Leo said no to photos in the app",
    ]);
  });

  it("asks nothing and marks nobody while it is off, and keeps what was answered", async () => {
    const who = await buyer();
    await onClass(personOf(who));
    await own(who, "me.care.update", { photos: { app: false } });
    await staff("care.updateSettings", { photos: false });
    expect(await mark(personOf(who))).toBe(null);
    expect(await refusal(own(who, "me.care.update", { photos: { app: true } }))).toMatchObject({
      details: { rule: "photos_off" },
    });
    await staff("care.updateSettings", { photos: true });
    expect(await mark(personOf(who))).toEqual({ app: false, ads: null });
  });
});

describe("the account's section", () => {
  it("is there only where the business asks, in words for what it asks", async () => {
    const who = await buyer("section");
    const label = async () =>
      (await own(who, "me.portal", {})).sections.find((s: Any) => s.key === "care")?.label;
    const ask = (photos: boolean, emergency: string) =>
      staff("care.updateSettings", { photos, emergency });
    await ask(false, "off");
    expect(await label()).toBeUndefined();
    await ask(true, "off");
    expect(await label()).toBe("Photos");
    await ask(false, "needed");
    expect(await label()).toBe("In an emergency");
    await ask(true, "asked");
    expect(await label()).toBe("Photos and emergencies");
    // As the suites after it expect.
    await ask(true, "asked");
  });
});

describe("whom to call, and a child's care details", () => {
  const contact = {
    firstName: "Priya",
    lastName: "Nair",
    relation: "Mother",
    phone: "0400 000 000",
  };
  const details = { allergies: "Peanuts", medicine: "", collect: "Priya or Sam" };

  it("refuses a member's own booking until there is somebody to call, where that is needed", async () => {
    const who = await buyer();
    await staff("care.updateSettings", { emergency: "needed" });
    expect(await refusal(book(who))).toMatchObject({
      details: { rule: "emergency_contact_needed", self: true },
    });
    await own(who, "me.care.update", { contact });
    await book(who);
    expect(await refusal(own(who, "me.care.update", { contact: null }))).toMatchObject({
      details: { rule: "emergency_contact_needed" },
    });
    // Staff book somebody without one.
    await staff("record.create", {
      object: VISIT,
      values: { title: "Desk", class: klass, person: personOf(await buyer()) },
    });
    await staff("care.updateSettings", { emergency: "asked" });
    await own(who, "me.care.update", { contact: null });
  });

  it("gives a child's details to the parent, staff who see them and the class they are on, each read recorded and none of the words", async () => {
    const { mum, leo } = await parentAndChild();
    await own(mum, "me.care.update", { personId: leo, contact, details });
    const told = { allergies: "Peanuts", medicine: null, collect: "Priya or Sam" };
    expect((await staff("person.care", { personId: leo })).details).toEqual(told);
    const ask = { records: VISIT, value: klass, personId: leo };
    // Not on this class.
    expect((await refusal(packTool("person.careOnList", ask))).code).toBe("not_found");
    await onClass(leo);
    expect(await packTool("person.careOnList", ask)).toMatchObject({ contact, details: told });
    const { marks } = await packTool("care.listMarks", { records: VISIT, value: klass });
    const mark = marks.find((m: Any) => m.personId === leo);
    expect(mark).toMatchObject({ contact: true, details: true });
    expect(JSON.stringify(marks)).not.toContain("Peanuts");
    // No tool a person called, no answer.
    expect((await refusal(packTool("person.careOnList", ask, ""))).code).toBe("forbidden");
    const audit = await rawSql.all<{ operation: string; row: string }>(
      `SELECT operation, to_jsonb(a)::text AS row FROM core_audit a
       WHERE operation IN ('person.care', 'person.careOnList', 'me.care.update')`,
    );
    expect(new Set(audit.map((a) => a.operation)).size).toBe(3);
    expect(audit.some((a) => a.operation === "person.careOnList" && a.row.includes(leo))).toBe(
      true,
    );
    for (const secret of ["Peanuts", "0400 000 000", "Priya"]) {
      expect(audit.some((a) => a.row.includes(secret))).toBe(false);
    }
  });

  it("keeps a child's allergies and medicine from staff who may not read health answers", async () => {
    const { mum, leo } = await parentAndChild();
    await own(mum, "me.care.update", { personId: leo, contact, details });
    const front = await createUser("member");
    const as = (name: string, input: object) =>
      staff(name, { personId: leo, ...input }, NOON, front);
    expect(await as("person.care", {})).toMatchObject({
      contact,
      details: null,
      seesDetails: false,
    });
    expect(await as("person.care.update", { photos: { ads: false } })).toMatchObject({
      details: null,
    });
    // Nor written over by somebody who cannot see what is there.
    expect(await refusal(as("person.care.update", { details }))).toMatchObject({
      details: { rule: "care_details_health" },
    });
    expect(await staff("person.care", { personId: leo })).toMatchObject({
      details: { allergies: "Peanuts" },
      seesDetails: true,
    });
  });

  it("opens nobody who cancelled their place on the list", async () => {
    const who = await buyer("cancels");
    await own(who, "me.care.update", { contact });
    const visit = await book(who);
    const ask = { records: VISIT, value: klass, personId: personOf(who) };
    expect(await packTool("person.careOnList", ask)).toMatchObject({ contact });
    await staff("record.update", { object: VISIT, id: visit.id, values: { state: "cancelled" } });
    expect((await refusal(packTool("person.careOnList", ask))).code).toBe("not_found");
  });

  it("is refused to an AI, an MCP client and an automation", async () => {
    const who = await buyer();
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      for (const [name, input] of [
        ["person.care", { personId: personOf(who) }],
        ["person.care.update", { personId: personOf(who), contact }],
        ["agreement.link.send", { personId: personOf(who) }],
      ] as const) {
        const ctx = context(admin, { ...at(), actor, origin: { surface: actor } } as Any);
        expect((await refusal(run(name, input, ctx))).code).toBe("forbidden");
      }
    }
  });

  it("keeps care details for children only", async () => {
    const who = await buyer();
    expect(await refusal(own(who, "me.care.update", { details }))).toMatchObject({
      details: { rule: "care_child_only" },
    });
  });

  it("holds a coach to their own day's classes", async () => {
    const old = (
      await staff("record.create", {
        object: CLASS,
        values: { name: "Old", startsAt: later(NOON, -10) },
      })
    ).id;
    const limit = { [CLASS]: "startsAt" };
    for (const operation of ["care.listMarks", "person.careOnList"]) {
      const call = (value: string, now: string) =>
        holdRoleToday(db.query, limit, operation, { records: VISIT, value }, Date.parse(now));
      await call(old, later(NOON, -10));
      expect((await refusal(call(old, NOON))).code).toBe("not_found");
    }
    // A coach who reads any day's list still opens a contact on the day only.
    const changes = { [CLASS]: { at: "startsAt", only: "changes" as const } };
    const read = (operation: string) =>
      holdRoleToday(db.query, changes, operation, { records: VISIT, value: old }, Date.parse(NOON));
    await read("care.listMarks");
    expect((await refusal(read("person.careOnList"))).code).toBe("not_found");
  });

  it("goes to the survivor of a merge and away with an erase", async () => {
    const doc = await waiver();
    const { mum, leo } = await parentAndChild();
    await own(mum, "me.care.update", { personId: leo, contact, details, photos: { app: true } });
    const twin = (await staff("person.create", { givenName: "Leo" })).id as string;
    await staff("person.care.update", { personId: twin, photos: { ads: false } });
    await staff("person.merge", { survivorId: twin, mergedId: leo });
    const held = await staff("person.care", { personId: twin });
    expect(held).toMatchObject({ photos: { app: true, ads: false }, contact });
    await staff("person.erase", { id: twin });
    const rows = await rawSql.first<{ n: number }>(
      `SELECT (SELECT count(*) FROM core_photo_consent WHERE person_id = ?)
        + (SELECT count(*) FROM core_emergency_contact WHERE person_id = ?)
        + (SELECT count(*) FROM core_care_detail WHERE person_id = ?) AS n`,
      twin,
      twin,
      twin,
    );
    expect(Number(rows?.n)).toBe(0);
    await retire(doc.id);
  });
});
