// A child asks a parent or guardian to agree (stage 44, ADR 1900): who may ask and who is asked,
// one email however often it is pressed, the child told once, the words a guardian reads, and who
// may read the answers a guardian gave.
import type { AgreementPdf } from "@composable-os/pdf";
import { beforeAll, describe, expect, it } from "vitest";
import { sendAgreementAskMail, settleAgreementAsks } from "../src/agreements/ask.ts";
import type { ActingUser, CustomerPrincipal, InvocationContext } from "../src/index.ts";
import { memoryEventSink, newId } from "../src/index.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { mailDouble, type Sent } from "./agreement-mail-double.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

const NOTE = "Fixture secret note 5c1d";
const EXT = extId("ask");
const EVENT = `${EXT}.event`;
const POINT = `pk${Date.now().toString(36)}`;
const HOUR = 3_600_000;

interface Asked {
  needsGuardian: boolean;
  guardians: { name: string; reachable: boolean; asked: boolean }[];
  ask: {
    documentIds: string[];
    about: { object: string; id: string } | null;
    askedAt: string;
    againAt: string | null;
    askAgainFrom: string;
  } | null;
  businessAskedAt: string | null;
  agreed: { about: { object: string; id: string }; at: string } | null;
}

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const mail = mailDouble(payments.runtime);
let admin: ActingUser;
let member: ActingUser;
let waiver: { id: string; versionId: string };
let health: { id: string; versionId: string };
let event: string;

const staff = (user: ActingUser = admin, extra: Partial<InvocationContext> = {}) =>
  context(user, { integrations: mail.runtime, events, ...extra });
const as = (principal: CustomerPrincipal) =>
  outside(principal, { integrations: mail.runtime, events });
const to = (buyer: Buyer): Sent[] => mail.delivered.filter((m) => m.to.includes(buyer.email));
const link = (guardian: Buyer, child: Buyer) =>
  run<{ id: string }>(
    "person.link.add",
    { guardianId: guardian.principal.personId, dependantId: child.principal.personId },
    staff(),
  );
const ask = (child: Buyer, input: Record<string, unknown> = {}) =>
  run<Asked>("me.agreements.ask", input, as(child.principal));
const asked = (child: Buyer) => run<Asked>("me.agreements.asked", {}, as(child.principal));
const agree = (guardian: Buyer, child: Buyer, doc: { versionId: string }) =>
  run<{ id: string; told: boolean }>(
    "me.agreements.accept",
    {
      versionId: doc.versionId,
      forPersonId: child.principal.personId,
      typedName: "Fixture Parent",
      ...(doc === health ? { answers: [{ key: "q1", yes: true, note: NOTE }] } : {}),
    },
    as(guardian.principal),
  );
const sweep = (at = new Date()) =>
  sendAgreementAskMail({ db: db.query, integrations: mail.runtime, clock: () => at });
/** Moves an open ask's times back, as if asked that long ago. */
const longAgo = (child: Buyer, ms: number) =>
  rawSql.run(
    "UPDATE core_agreement_ask SET asked_at = asked_at - make_interval(secs => ?), again_at = again_at - make_interval(secs => ?) WHERE person_id = ?",
    ms / 1000,
    ms / 1000,
    child.principal.personId,
  );

async function minor(label: string): Promise<Buyer> {
  const child = await createBuyer(admin, label);
  await run("agreement.setMinor", { personId: child.principal.personId, minor: true }, staff());
  return child;
}

async function family(label: string) {
  const [parent, child] = await Promise.all([
    createBuyer(admin, `${label}parent`),
    minor(`${label}child`),
  ]);
  const { id } = await link(parent, child);
  return { parent, child, linkId: id };
}

beforeAll(async () => {
  events = memoryEventSink();
  admin = await createUser("admin");
  member = await createUser("member");
  await reconcile(
    manifest(EXT, {
      objects: {
        event: {
          label: "Event",
          plural: "Events",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            kind: { type: "relation", label: "Kind", to: `${EXT}.hidden` },
            coach: { type: "user", label: "Coach" },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "on", label: "On" },
                { value: "off", label: "Off" },
              ],
            },
            startsAt: { type: "datetime", label: "Starts", required: true },
            endsAt: { type: "datetime", label: "Ends", required: true },
            secret: { type: "text", label: "Secret" },
          },
          states: {
            field: "state",
            initial: "on",
            moves: [{ from: "on", to: "off", by: ["staff"], final: true }],
          },
          staffed: {
            who: { field: "coach" },
            starts: "startsAt",
            ends: "endsAt",
            kind: "kind",
            live: ["on"],
          },
          public: { read: ["name", "startsAt"] },
          agreements: { point: POINT, label: "Coming to an event" },
        },
        hidden: {
          label: "Hidden",
          plural: "Hidden",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
        },
      },
    }),
  );
  await run("order.settings.update", { currency: CURRENCY }, staff());
  const connection = newId("connection");
  const now = new Date().toISOString();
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
    now,
    now,
  );
  await run("notification.updateDeliverySettings", { email: connection }, staff());
  const call = (name: string, input: unknown) => run(name, input, staff());
  waiver = await publishAgreement(call, "waiver", {
    points: [POINT],
    title: "Fixture waiver of asks",
    childTickLabel: "I agree to it for {name}",
  });
  health = await publishAgreement(call, "health", {
    points: [POINT],
    title: "Fixture health of asks",
    questions: [
      {
        key: "q1",
        text: "Do you have a fixture?",
        childText: "Does {name} have a fixture?",
        noteOnYes: true,
      },
    ],
  });
  event = (
    await run<{ id: string }>(
      "record.create",
      {
        object: EVENT,
        values: {
          name: "Fixture event",
          startsAt: new Date(Date.now() + 48 * HOUR).toISOString(),
          endsAt: new Date(Date.now() + 49 * HOUR).toISOString(),
        },
      },
      staff(),
    )
  ).id;
}, 120_000);

describe("asking", () => {
  it("emails every linked guardian what is due, and says whom without an address", async () => {
    const { parent, child } = await family("two");
    const second = await createBuyer(admin, "twosecond");
    await link(second, child);
    const stranger = await createBuyer(admin, "twostranger");

    expect(await asked(child)).toMatchObject({
      needsGuardian: true,
      ask: null,
      guardians: [
        { reachable: true, asked: false },
        { reachable: true, asked: false },
      ],
    });
    const state = await ask(child, { documentIds: [waiver.id, health.id] });
    expect(state.guardians.map((g) => g.asked)).toEqual([true, true]);
    expect(state.ask?.documentIds.sort()).toEqual([waiver.id, health.id].sort());
    expect(JSON.stringify(state)).not.toContain(parent.email);

    for (const guardian of [parent, second]) {
      expect(to(guardian)).toHaveLength(1);
      const sent = to(guardian)[0] as Sent;
      expect(sent.subject).toMatch(/^Given-twochild\S* needs you to agree$/i);
      expect(sent.text).toContain("Fixture waiver of asks");
      expect(sent.text).toContain("Fixture health of asks");
      // Never what the form asks.
      expect(sent.text).not.toContain("have a fixture");
    }
    expect(to(stranger)).toHaveLength(0);
    expect(to(child)).toHaveLength(0);
  });

  it("sends once for two presses, at once or later, and again only from askAgainFrom", async () => {
    const { parent, child } = await family("again");
    await Promise.all([ask(child), ask(child)]);
    await sweep();
    expect(to(parent)).toHaveLength(1);
    const first = await ask(child);
    expect(to(parent)).toHaveLength(1);
    expect(Date.parse(first.ask?.askAgainFrom ?? "")).toBe(
      Date.parse(first.ask?.askedAt ?? "") + 2 * HOUR,
    );

    await longAgo(child, 2 * HOUR + 60_000);
    const second = await ask(child);
    expect(to(parent)).toHaveLength(2);
    expect(second.ask?.againAt).not.toBeNull();
    // After that, once a day.
    await longAgo(child, 23 * HOUR);
    await ask(child);
    expect(to(parent)).toHaveLength(2);
    await longAgo(child, HOUR + 60_000);
    await ask(child);
    expect(to(parent)).toHaveLength(3);
  });

  it("many presses at once when it may be asked again send one more email, never none", async () => {
    const { parent, child } = await family("race");
    await ask(child);
    await longAgo(child, 2 * HOUR + 60_000);
    await Promise.all([ask(child), ask(child), ask(child), ask(child)]);
    await sweep();
    expect(to(parent)).toHaveLength(2);
  });

  it("an email staff turned down does not count as asked", async () => {
    const { parent, child } = await family("rejected");
    mail.modes.push("pending");
    expect((await ask(child)).guardians[0]?.asked).toBe(true);
    const row = await rawSql.first<{ pending_action_id: string; send_key: string }>(
      "SELECT pending_action_id, send_key FROM core_agreement_ask_mail WHERE person_id = ?",
      parent.principal.personId,
    );
    const now = new Date().toISOString();
    const set = newId("changeSet");
    await rawSql.run(
      "INSERT INTO core_change_set (id, user_id, actor, origin, created_at, updated_at) VALUES (?, ?, 'human', '{}', ?, ?)",
      set,
      admin.id,
      now,
      now,
    );
    await rawSql.run(
      `INSERT INTO core_pending_action (id, change_set_id, operation, risk, input, reason, actor,
        user_id, origin, preview, simulated, status, created_at, expires_at)
       VALUES (?, ?, 'outbound', 'outbound', '{}', '', 'human', ?, '{}', '[]', '{}', 'rejected', ?, ?)`,
      row?.pending_action_id ?? "",
      set,
      admin.id,
      now,
      now,
    );
    expect((await asked(child)).guardians[0]?.asked).toBe(false);
    mail.turnDown(row?.send_key ?? "");
    await sweep(new Date(Date.now() + 24 * HOUR));
    expect((await asked(child)).guardians[0]?.asked).toBe(false);
    expect((await ask(child)).guardians[0]?.asked).toBe(true);
    expect(to(parent)).toHaveLength(1);
  });

  it("a guardian linked since is asked, and nobody twice", async () => {
    const { parent, child } = await family("since");
    await ask(child);
    const second = await createBuyer(admin, "sincesecond");
    await link(second, child);
    expect((await asked(child)).guardians.filter((g) => !g.asked)).toHaveLength(1);
    await ask(child);
    expect(to(second)).toHaveLength(1);
    expect(to(parent)).toHaveLength(1);
  });

  it("many presses at once after a second guardian is linked send them one email", async () => {
    const { child } = await family("burst");
    await ask(child);
    const second = await createBuyer(admin, "burstsecond");
    await link(second, child);
    await Promise.all(Array.from({ length: 6 }, () => ask(child)));
    await sweep();
    expect(to(second)).toHaveLength(1);
  });

  it("an email that may have arrived counts as asked; one that never went is sent again", async () => {
    const maybe = await family("maybe");
    mail.modes.push("unknown");
    expect((await ask(maybe.child)).guardians[0]?.asked).toBe(true);
    const calls = mail.calls.length;
    await ask(maybe.child);
    await ask(maybe.child);
    expect(mail.calls).toHaveLength(calls);

    const never = await family("never");
    mail.modes.push("invalid");
    expect((await ask(never.child)).guardians[0]?.asked).toBe(false);
    expect((await ask(never.child)).guardians[0]?.asked).toBe(true);
    expect(to(never.parent)).toHaveLength(1);
  });

  it("something new due is asked for at once", async () => {
    const { parent, child } = await family("more");
    await ask(child, { documentIds: [waiver.id] });
    expect(to(parent)[0]?.text).not.toContain("Fixture health of asks");
    const state = await ask(child, { documentIds: [health.id] });
    expect(state.ask?.documentIds.sort()).toEqual([waiver.id, health.id].sort());
    expect(to(parent)).toHaveLength(2);
  });

  it("refuses an adult, nothing due, nobody to ask, and a record they cannot read", async () => {
    const adult = await createBuyer(admin, "adult");
    expect(await refusal(ask(adult))).toMatchObject({ details: { rule: "agreement_not_minor" } });
    expect(await asked(adult)).toMatchObject({ needsGuardian: false, guardians: [] });

    const alone = await minor("alone");
    expect(await refusal(ask(alone))).toMatchObject({
      details: { rule: "agreement_nobody_to_ask" },
    });

    const { child } = await family("refuse");
    expect(await refusal(ask(child, { documentIds: ["agr_none"] }))).toMatchObject({
      details: { rule: "agreement_nothing_due" },
    });
    for (const about of [
      { object: `${EXT}.hidden`, id: "x" },
      { object: "person", id: child.principal.personId },
    ]) {
      expect((await refusal(ask(child, { about }))).code).toBe("invalid_input");
    }
    // No input names whom to ask.
    expect((await refusal(ask(child, { guardianId: "per_x" }))).code).toBe("invalid_input");
  });

  it("a guardian whose link ended is not emailed, nor is a held email released", async () => {
    const { parent, child, linkId } = await family("ended");
    mail.modes.push("retryable");
    await ask(child);
    expect(to(parent)).toHaveLength(0);
    await run("person.link.end", { id: linkId }, staff());
    await sweep(new Date(Date.now() + 24 * HOUR));
    expect(to(parent)).toHaveLength(0);
    const row = await rawSql.first<{ state: string }>(
      "SELECT state FROM core_agreement_ask_mail WHERE person_id = ?",
      parent.principal.personId,
    );
    expect(row?.state).toBe("cancelled");
    expect(await asked(child)).toMatchObject({ guardians: [] });
  });
});

describe("done", () => {
  it("tells the child once, after the last of it, and only then", async () => {
    const { parent, child } = await family("done");
    await ask(child);
    expect(await agree(parent, child, waiver)).toMatchObject({ told: false });
    expect(to(child)).toHaveLength(0);
    expect(await agree(parent, child, health)).toMatchObject({ told: true });
    expect(to(child)).toHaveLength(1);
    expect(to(child)[0]?.subject).toBe("Your agreements are done");
    expect(JSON.stringify(to(child))).not.toContain(NOTE);
    expect((await asked(child)).ask).toBeNull();
    // Pressed twice, and swept: still one.
    expect(await agree(parent, child, health)).toMatchObject({ told: false });
    await sweep();
    expect(to(child)).toHaveLength(1);
  });

  it("two sweeps at once queue one email", async () => {
    const { parent, child } = await family("sweep");
    await ask(child, { documentIds: [waiver.id] });
    // Agreed without the ask closing with it.
    await rawSql.run(
      "UPDATE core_agreement_ask SET documents = '[]' WHERE person_id = ?",
      child.principal.personId,
    );
    const now = new Date().toISOString();
    const mails = await Promise.all([
      settleAgreementAsks(db.query, now, child.principal.personId),
      settleAgreementAsks(db.query, now, child.principal.personId),
    ]);
    expect(mails.flat()).toHaveLength(1);
    expect(to(parent)).toHaveLength(1);
  });

  it("a paper form counts too; nobody who did not ask is told", async () => {
    const { child } = await family("paper");
    const quiet = await family("quiet");
    await ask(child, { documentIds: [waiver.id] });
    await run(
      "agreement.recordPaper",
      {
        personId: child.principal.personId,
        versionId: waiver.versionId,
        signedOn: new Date().toISOString().slice(0, 10),
        typedName: "Fixture Paper",
        signedBy: "Fixture parent",
      },
      staff(),
    );
    expect(to(child).map((m) => m.subject)).toEqual(["There is still something to agree to"]);
    await agree(quiet.parent, quiet.child, waiver);
    expect(to(quiet.child).filter((m) => !m.agreement)).toHaveLength(0);
  });
});

it("a child with something else still due is told that, not that they can book", async () => {
  const { parent, child } = await family("still");
  await ask(child, { documentIds: [waiver.id], about: { object: EVENT, id: event } });
  await agree(parent, child, waiver);
  expect(to(child)).toHaveLength(1);
  expect(to(child)[0]?.subject).toBe("There is still something to agree to");
  expect(to(child)[0]?.text).toContain("- Fixture health of asks");
  expect(to(child)[0]?.text).not.toContain("- Fixture waiver of asks");
});

describe("what it was about", () => {
  const about = () => ({ object: EVENT, id: event });

  it("both emails name it, and the child is told they can book it", async () => {
    const { parent, child } = await family("about");
    const state = await ask(child, { documentIds: [waiver.id], about: about() });
    expect(state.ask?.about).toEqual(about());
    expect(to(parent)[0]?.text).toMatch(/They want to book Fixture event, \S/);
    await agree(parent, child, health);
    await agree(parent, child, waiver);
    expect(to(child)[0]?.subject).toBe("You can book now");
    expect(to(child)[0]?.text).toMatch(/You can book Fixture event, \S/);
  });

  it("the child reads what it was about once nothing is due for them", async () => {
    const { parent, child } = await family("after");
    expect((await ask(child, { documentIds: [waiver.id], about: about() })).agreed).toBeNull();
    await agree(parent, child, waiver);
    // The health form still stops them.
    expect(await asked(child)).toMatchObject({ ask: null, agreed: null });
    await agree(parent, child, health);
    expect(await asked(child)).toMatchObject({ ask: null, agreed: { about: about() } });
  });

  it("called off by then: only that the agreements are done", async () => {
    const { parent, child } = await family("off");
    await ask(child, { documentIds: [waiver.id], about: about() });
    await run("record.update", { object: EVENT, id: event, values: { state: "off" } }, staff());
    await agree(parent, child, health);
    await agree(parent, child, waiver);
    expect(to(child)[0]?.subject).toBe("Your agreements are done");
    expect(to(child)[0]?.text).not.toContain("Fixture event");
  });
});

describe("nobody linked", () => {
  it("a guardian under 18 cannot agree, so is not asked, and the business can be", async () => {
    const { parent, child } = await family("young");
    await run("agreement.setMinor", { personId: parent.principal.personId, minor: true }, staff());
    expect((await asked(child)).guardians).toEqual([]);
    expect(await refusal(ask(child))).toMatchObject({
      details: { rule: "agreement_nobody_to_ask" },
    });
    expect(to(parent)).toHaveLength(0);
    await run("me.agreements.askBusiness", {}, as(child.principal));
    // Not closed by a link that lets nobody agree.
    await sweep();
    expect((await asked(child)).businessAskedAt).not.toBeNull();
  });

  it("tells the staff who may link one, once a day, and closes when one is linked", async () => {
    const child = await minor("nolink");
    const notices = () =>
      rawSql.all<{ user_id: string }>(
        "SELECT user_id FROM core_notifications WHERE dedupe_key LIKE ?",
        `agreement-link:${child.principal.personId}:%`,
      );
    const business = () => run<Asked>("me.agreements.askBusiness", {}, as(child.principal));
    expect((await business()).businessAskedAt).not.toBeNull();
    await business();
    const told = (await notices()).map((n) => n.user_id);
    expect(told.filter((id) => id === admin.id)).toHaveLength(1);
    expect(told).not.toContain(member.id);

    const parent = await createBuyer(admin, "nolinkparent");
    await link(parent, child);
    expect(await asked(child)).toMatchObject({
      businessAskedAt: null,
      guardians: [{ asked: false }],
    });
    expect(await refusal(business())).toMatchObject({
      details: { rule: "agreement_guardian_linked" },
    });
  });
});

describe("a merge and an erase", () => {
  it("a merge keeps one open ask; an erase leaves nothing of it", async () => {
    const one = await family("mergeone");
    const two = await family("mergetwo");
    await ask(one.child);
    await ask(two.child);
    const survivor = one.child.principal.personId;
    // One account to a Person: the merged one's leaves first.
    await rawSql.run("DELETE FROM core_customer WHERE person_id = ?", two.child.principal.personId);
    await run(
      "person.merge",
      { survivorId: survivor, mergedId: two.child.principal.personId },
      staff(),
    );
    const open = await rawSql.all(
      "SELECT id FROM core_agreement_ask WHERE person_id = ? AND done_at IS NULL",
      survivor,
    );
    expect(open).toHaveLength(1);

    await run("person.delete", { id: survivor }, staff());
    await run("person.erase", { id: survivor }, staff());
    expect(
      await rawSql.all("SELECT id FROM core_agreement_ask WHERE person_id = ?", survivor),
    ).toEqual([]);
  });
});

describe("what a guardian answered", () => {
  it("is read by them and by staff who read health forms, not by the child or another guardian", async () => {
    const { parent, child, linkId } = await family("answers");
    const second = await createBuyer(admin, "answerssecond");
    await link(second, child);
    const { id } = await agree(parent, child, health);
    const pdf = (principal: CustomerPrincipal) =>
      run<{ document: AgreementPdf }>("me.agreements.pdf", { acceptanceId: id }, as(principal));
    const get = (principal: CustomerPrincipal) =>
      run<{ answers?: unknown; answersWithheld?: boolean }>(
        "me.agreements.get",
        { id },
        as(principal),
      );

    const own = await pdf(parent.principal);
    expect(JSON.stringify(own.document)).toContain(NOTE);
    expect(JSON.stringify(own.document)).toMatch(/Does Given-answerschild\S* have a fixture\?/i);
    expect(JSON.stringify(await get(parent.principal))).toContain(NOTE);

    for (const other of [child, second]) {
      expect(JSON.stringify(await pdf(other.principal))).not.toContain(NOTE);
      const seen = await get(other.principal);
      expect(JSON.stringify(seen)).not.toContain(NOTE);
      expect(seen.answersWithheld).toBe(true);
    }
    // Staff: only with agreements:health.
    expect(
      JSON.stringify(await run("agreement.answers.get", { acceptanceId: id }, staff())),
    ).toMatch(/Does Given-answerschild\S* have a fixture\?/i);
    expect(
      await refusal(run("agreement.answers.get", { acceptanceId: id }, staff(member))),
    ).toMatchObject({ code: "forbidden" });

    // Once the link ends, the guardian no longer reads them either.
    await run("person.link.end", { id: linkId }, staff());
    const after = await pdf(parent.principal).catch(() => null);
    expect(JSON.stringify(after)).not.toContain(NOTE);
  });

  const paperToday = (person: Buyer) =>
    run<{ id: string }>(
      "agreement.recordPaper",
      {
        personId: person.principal.personId,
        versionId: health.versionId,
        typedName: "Fixture Name",
        signedOn: new Date().toISOString().slice(0, 10),
        answers: [{ key: "q1", yes: true, note: NOTE }],
      },
      staff(),
    );
  const readBy = async (person: Buyer, id: string) =>
    JSON.stringify([
      await run("me.agreements.get", { id }, as(person.principal)),
      await run("me.agreements.pdf", { acceptanceId: id }, as(person.principal)),
    ]);

  it("a paper form's answers stay closed once the mark is cleared", async () => {
    const child = await minor("papermark");
    const { id } = await paperToday(child);
    // Typed in first, marked after.
    const late = await createBuyer(admin, "paperlate");
    const { id: lateId } = await paperToday(late);
    await run("agreement.setMinor", { personId: late.principal.personId, minor: true }, staff());
    for (const p of [child, late]) {
      await run("agreement.setMinor", { personId: p.principal.personId, minor: false }, staff());
    }
    expect(await readBy(child, id)).not.toContain(NOTE);
    expect(await readBy(late, lateId)).not.toContain(NOTE);
  });

  it("a paper form's answers stay closed once the guardian is erased", async () => {
    const parent = await createBuyer(admin, "papergone");
    const child = await createBuyer(admin, "paperleft");
    // Recorded before the link, so only the link says it was for a child.
    const { id } = await paperToday(child);
    await link(parent, child);
    await run("person.delete", { id: parent.principal.personId }, staff());
    await run("person.erase", { id: parent.principal.personId }, staff());
    expect(await readBy(child, id)).not.toContain(NOTE);
  });

  it("a paper form's answers stay closed to the child once the link ends", async () => {
    const parent = await createBuyer(admin, "paperparent");
    // A child by the family link alone.
    const child = await createBuyer(admin, "paperchild");
    const { id: linkId } = await link(parent, child);
    const { id } = await paperToday(child);
    expect(await readBy(parent, id)).toContain(NOTE);
    expect(await readBy(child, id)).not.toContain(NOTE);
    await run("person.link.end", { id: linkId }, staff());
    expect(await readBy(child, id)).not.toContain(NOTE);

    // An adult's own paper form is theirs.
    const adult = await createBuyer(admin, "paperadult");
    expect(await readBy(adult, (await paperToday(adult)).id)).toContain(NOTE);
  });
});
