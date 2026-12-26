// Proof that someone is one of the people a price is for (stage 170, ADR 2301): who may check it,
// one answer each, how long a yes lasts, the emails, a child's parents, a merge and an erase. What a
// membership does when a proof ends is in offers-on-plans.test.ts.
import { foldPostcode } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  goodUntil,
  type InvocationContext,
  newId,
  photoLinks,
  sendOfferMail,
} from "../src/index.ts";
import { mailDouble } from "./agreement-mail-double.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

const NOW = "2027-02-01T00:00:00.000Z";
const mail = mailDouble(paymentsDouble(() => undefined as never).runtime);
const clock = () => new Date(NOW);
let admin: ActingUser;
let member: ActingUser;
let student: string;
let senior: string;

const staff = (user = admin) => context(user, { clock });
const as = (buyer: Buyer) => outside(buyer.principal, { clock });
const idOf = (buyer: Buyer) => buyer.principal.personId;
const send = (buyer: Buyer, more = {}, kindId = student) =>
  run<{ id: string }>("me.proof.send", { kindId, ...more }, as(buyer));
const decide = (id: string, more: Record<string, unknown>, ctx: InvocationContext = staff()) =>
  run<{ goodUntil: string | null }>("proof.decide", { id, ...more }, ctx);
const listOf = (buyer: Buyer, more = {}) =>
  run<{
    items: { kindId: string; state: string; goodUntil: string | null; words: string | null }[];
  }>("me.proof.list", more, as(buyer)).then((r) => r.items.find((i) => i.kindId === student));
const sweep = () => sendOfferMail({ db: db.query, integrations: mail.runtime, clock });
const mailTo = (buyer: Buyer) => mail.delivered.filter((m) => m.to.includes(buyer.email));

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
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
  const kind = async (values: Record<string, unknown>) =>
    (await run<{ id: string }>("proof.kind.save", values, staff())).id;
  student = await kind({ name: "Student", ask: "Your student card", months: 12 });
  senior = await kind({ name: "Senior", lasts: "until", untilMonth: 12, untilDay: 31 });
});

it("a yes lasts so many months, or until a day of the year, never one that has passed", () => {
  const months = (n: number) => ({ lasts: "months" as const, months: n });
  const row = (values: object) => values as Parameters<typeof goodUntil>[0];
  expect(goodUntil(row(months(12)), "2027-02-01")).toBe("2028-02-01");
  expect(goodUntil(row(months(1)), "2027-01-31")).toBe("2027-02-28");
  const until = { lasts: "until" as const, until_month: 12, until_day: 31 };
  expect(goodUntil(row(until), "2027-02-01")).toBe("2027-12-31");
  expect(goodUntil(row({ ...until, until_month: 2, until_day: 29 }), "2027-03-01")).toBe(
    "2028-02-29",
  );
  expect(foldPostcode("sw1a 1aa")).toBe("SW1A1AA");
});

describe("checking a card", () => {
  it("is a person's with the permission: not other staff's, an assistant's or the member's own", async () => {
    const ana = await createBuyer(admin, unique("ana"));
    const { id } = await send(ana);
    expect((await listOf(ana))?.state).toBe("waiting");
    // Whoever checks them is told: the admin, and not staff who may not.
    const told = (user: ActingUser) =>
      rawSql.all<{ title: string }>(
        "SELECT title FROM core_notifications WHERE user_id = ? AND title = 'Student: a card to check'",
        user.id,
      );
    expect(await told(admin)).toHaveLength(1);
    expect(await told(member)).toHaveLength(0);
    const yes = { yes: true };
    expect((await refusal(decide(id, yes, staff(member)))).code).toBe("forbidden");
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      const outcome = await refusal(
        decide(
          id,
          yes,
          context(admin, {
            clock,
            actor,
            origin: { surface: "assistant", sessionId: "ath_proof" },
          } as Partial<InvocationContext>),
        ),
      );
      expect(outcome.code, actor).toBe("forbidden");
    }
    expect((await refusal(run("proof.decide", { id, ...yes }, as(ana) as never))).code).toBe(
      "unknown_operation",
    );
    expect(await run("proof.toCheck", {}, staff())).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ id, kind: "Student", suggestedUntil: "2028-02-01" }),
      ]),
    });
    expect((await decide(id, yes)).goodUntil).toBe("2028-02-01");
    expect((await refusal(decide(id, { yes: false }))).details.rule).toBe("proof_decided");
    expect(await listOf(ana)).toMatchObject({ state: "approved", goodUntil: "2028-02-01" });

    await sweep();
    const [message] = mailTo(ana);
    expect(message?.subject).toBe("Your card is approved");
    expect(message?.text).toContain("yours until 1 February 2028");
    await sweep();
    expect(mailTo(ana)).toHaveLength(1);
  });

  it("says why not, in words they read, and lets them send another", async () => {
    const ana = await createBuyer(admin, unique("ana"));
    const { id } = await send(ana);
    await decide(id, { yes: false, words: "The date on it has passed." });
    expect(await listOf(ana)).toMatchObject({
      state: "refused",
      words: "The date on it has passed.",
    });
    await sweep();
    expect(mailTo(ana)[0]?.text).toContain("The date on it has passed.");
    // Staff's words are the member's to read, and stay out of the audit log.
    const audited = await rawSql.first<{ input: unknown }>(
      "SELECT input FROM core_audit WHERE operation = 'proof.decide' ORDER BY id DESC LIMIT 1",
    );
    expect(JSON.stringify(audited)).not.toContain("has passed");
    await send(ana);
    expect((await listOf(ana))?.state).toBe("waiting");
  });

  it("refuses a day that has passed, and a kind no longer taken", async () => {
    const ana = await createBuyer(admin, unique("ana"));
    const give = { personId: idOf(ana), kindId: senior };
    expect(
      (await refusal(run("proof.give", { ...give, goodUntil: "2027-01-31" }, staff()))).details
        .rule,
    ).toBe("past");
    expect(await run("proof.give", give, staff())).toMatchObject({ goodUntil: "2027-12-31" });
    await run("proof.kind.setOpen", { id: senior, open: false }, staff());
    expect((await refusal(run("proof.give", give, staff()))).details.rule).toBe("proof_closed");
    expect((await refusal(send(ana, {}, senior))).details.rule).toBe("proof_closed");
    await run("proof.kind.setOpen", { id: senior, open: true }, staff());
  });
});

it("says a price stays, when the last email said it would change", async () => {
  const buyer = await createBuyer(admin, unique("stays"));
  const price = { amount: 3800, interval: "week", count: 2 };
  const id = newId("offerMail");
  await rawSql.run(
    `INSERT INTO core_offer_mail (id, person_id, what, about_id, detail, to_address, state, send_key, next_at, created_at)
     VALUES (?, ?, 'price_changing', 'sub_x', ?, ?, 'queued', ?, ?, ?)`,
    id,
    idOf(buyer),
    JSON.stringify({
      from: price,
      to: price,
      on: "2027-03-01T00:00:00.000Z",
      title: "Student",
      currency: "AUD",
      plan: "Unlimited",
      holderId: null,
    }),
    buyer.email,
    `offer:${id}`,
    NOW,
    NOW,
  );
  await sweep();
  expect(mailTo(buyer).at(-1)).toMatchObject({
    subject: "Your Unlimited price isn't changing",
    text: expect.stringContaining("It stays at $38.00 every 2 weeks, the Student price."),
  });
});

describe("a child", () => {
  it("has theirs sent by a parent, who gets the emails; nobody else's parent can", async () => {
    const [parent, other, kid] = [
      await createBuyer(admin, unique("priya")),
      await createBuyer(admin, unique("other")),
      await createBuyer(admin, unique("leo")),
    ];
    await run("person.birthDate.set", { personId: idOf(kid), birthDate: "2017-06-01" }, staff());
    await run("person.link.add", { guardianId: idOf(parent), dependantId: idOf(kid) }, staff());
    expect((await refusal(send(other, { personId: idOf(kid) }))).code).toBe("not_found");
    const { id } = await send(parent, { personId: idOf(kid) });
    await decide(id, { yes: true });
    await sweep();
    expect(mailTo(kid)).toHaveLength(0);
    expect(mailTo(parent)).toHaveLength(1);
    expect(await listOf(parent, { personId: idOf(kid) })).toMatchObject({ state: "approved" });
    expect((await listOf(parent))?.state).toBe("none");
  });
});

describe("a photo of the card", () => {
  const links = photoLinks({ secret: "the-photo-links-secret-of-this-test", client: "" });
  const store = { put: async () => {}, get: async () => null, delete: async () => {} };
  const more = { clock, photoLinks: links, media: store } as unknown as Partial<InvocationContext>;
  const bytes = new TextEncoder().encode(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n",
  );
  const add = async (buyer: Buyer, input: Record<string, unknown> = {}) =>
    (
      await run<{ id: string }>("photo.upload", { use: "private", ...input }, {
        ...as(buyer),
        ...more,
        upload: { bytes },
      } as never)
    ).id;
  const sees = async (who: InvocationContext | ReturnType<typeof as>, photo: string) =>
    (await run<{ items: unknown[] }>("photo.open", { ids: [photo] }, { ...who, ...more } as never))
      .items.length === 1;
  const kept = async (photo: string) =>
    Boolean(await rawSql.first("SELECT 1 FROM core_member_file WHERE id = ?", photo));
  const cardOf = async (proof: string) =>
    (
      await run<{ items: { id: string; cardId: string | null }[] }>("proof.toCheck", {}, staff())
    ).items.find((item) => item.id === proof)?.cardId;

  it("is seen by who sent it and by staff who check cards, and deleted with the answer", async () => {
    const [ana, other] = [
      await createBuyer(admin, unique("ana")),
      await createBuyer(admin, unique("other")),
    ];
    for (const answer of [{ yes: true }, { yes: false }]) {
      const photoId = await add(ana);
      // Not yet on a proof: nobody opens it, staff included.
      expect(await sees(staff(), photoId)).toBe(false);
      const { id } = await send(ana, { photoId });
      expect(await cardOf(id)).toBe(photoId);
      expect(await sees(as(ana), photoId)).toBe(true);
      expect(await sees(staff(), photoId)).toBe(true);
      expect(await sees(as(other), photoId)).toBe(false);
      expect(await sees(staff(member), photoId)).toBe(false);
      await decide(id, answer);
      expect(await kept(photoId)).toBe(false);
    }
  });

  it("is only the sender's own, of whoever the proof is for, and used once", async () => {
    const [parent, kid, other] = [
      await createBuyer(admin, unique("priya")),
      await createBuyer(admin, unique("leo")),
      await createBuyer(admin, unique("other")),
    ];
    await run("person.birthDate.set", { personId: idOf(kid), birthDate: "2017-06-01" }, staff());
    await run("person.link.add", { guardianId: idOf(parent), dependantId: idOf(kid) }, staff());
    const photoId = await add(parent, { person: idOf(kid) });
    const rule = async (sending: Promise<unknown>) => (await refusal(sending)).details.rule;
    expect(await rule(send(other, { photoId }))).toBe("file_not_found");
    expect(await rule(send(parent, { photoId }))).toBe("file_not_found");
    const { id } = await send(parent, { photoId, personId: idOf(kid) });
    expect(await rule(send(parent, { photoId, personId: idOf(kid) }, senior))).toBe(
      "file_not_found",
    );
    // Shown at the desk before anyone looked: the one waiting is over, and its photo goes.
    await run("proof.give", { personId: idOf(kid), kindId: student }, staff());
    expect(await cardOf(id)).toBeUndefined();
    expect(await kept(photoId)).toBe(false);
  });

  it("goes with a merge's second one, and with an erase", async () => {
    const [stays, goes] = [
      await createBuyer(admin, unique("stays")),
      await createBuyer(admin, unique("goes")),
    ];
    const [first, second] = [await add(stays), await add(goes)];
    await send(stays, { photoId: first });
    await send(goes, { photoId: second });
    await run(
      "customer.disable",
      { id: goes.principal.customerId, reason: "Two accounts" },
      staff(),
    );
    await run("person.merge", { survivorId: idOf(stays), mergedId: idOf(goes) }, staff());
    expect([await kept(first), await kept(second)]).toEqual([true, false]);
    await run("person.erase", { id: idOf(stays) }, staff());
    expect(await kept(first)).toBe(false);
  });
});

describe("one person's records", () => {
  it("a merge keeps the proof and postcode, and an erase removes them", async () => {
    const [stays, goes] = [
      await createBuyer(admin, unique("stays")),
      await createBuyer(admin, unique("goes")),
    ];
    await decide((await send(goes)).id, { yes: true });
    await run("me.postcode.set", { postcode: "2261" }, as(goes));
    await run(
      "customer.disable",
      { id: goes.principal.customerId, reason: "Two accounts" },
      staff(),
    );
    await run("person.merge", { survivorId: idOf(stays), mergedId: idOf(goes) }, staff());
    const held = () =>
      rawSql.first<{ proofs: number; postcodes: number; mails: number }>(
        `SELECT (SELECT count(*)::int FROM core_person_proof WHERE person_id = ?) AS proofs,
           (SELECT count(*)::int FROM core_person_postcode WHERE person_id = ?) AS postcodes,
           (SELECT count(*)::int FROM core_offer_mail WHERE person_id = ?) AS mails`,
        idOf(stays),
        idOf(stays),
        idOf(stays),
      );
    expect(await held()).toEqual({ proofs: 1, postcodes: 1, mails: 1 });
    await run("person.erase", { id: idOf(stays) }, staff());
    expect(await held()).toEqual({ proofs: 0, postcodes: 0, mails: 0 });
  });
});
