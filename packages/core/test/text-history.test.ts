// Stage 98 step 1 (ADR 1320): a person's texts as one history, against real Postgres.
//   - a routine text that is settled is in the person's history with what sent it; one handed
//     back or turned down is not (criterion 1);
//   - a reply is stored on the person its number matches: the person last texted at it, else the
//     only person who holds it, else nobody, for an admin to assign (criterion 2);
//   - the texts read back in the order they happened, in and out together (criterion 3);
//   - a delivery applied twice stores one text (criterion 4);
//   - STOP is stored and stops the number, START lifts it (criterion 5);
//   - two organisations never see each other's texts, even for the same number (criterion 6);
//   - a viewer, a pack-role account, a customer and an AI caller are refused (criterion 7);
//   - erasing a person deletes their texts; merging two people moves them (criterion 11).
// No text is sent here: the events are handed to the host as the gatekeeper would deliver them.
import { toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { suppressed } from "../src/contact/suppression.ts";
import {
  type ActingUser,
  applyTextEvent,
  type CustomerPrincipal,
  invoke,
  invokeByName,
  loadStaffRights,
  numberHash,
  type OutsideInvocationContext,
  type RoutineTextRow,
  recordSentText,
  settleRoutineText,
} from "../src/index.ts";
import { purgeUnmatchedTexts, UNMATCHED_TEXT_KEEP_DAYS } from "../src/texts/history.ts";
import { db, rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";
import { asOtherClient, otherClient, otherDb, otherRawSql } from "./other-client.ts";
import { releasePackExtensions } from "./release-packs.ts";

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;

let next = 0;
/** A mobile nobody else in the file holds. */
const mobile = () => `+614${String(10_000_000 + next++).padStart(8, "0")}`;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  await invokeByName("routineMail.settings.update", { textCountries: ["AU"] }, context(admin));
});

async function person(number: string | null, name = unique("Person")) {
  return invoke(
    "person.create",
    { displayName: name, ...(number ? { phones: [{ number }] } : {}) },
    context(member),
  );
}

const thread = (personId: string, user: ActingUser = member, limit = 100, cursor?: string) =>
  invoke("text.thread", { personId, limit, ...(cursor ? { cursor } : {}) }, context(user));

/** A reply as the gatekeeper delivers one. */
const reply = (from: string, body: string, at: string, eventId = unique("evt")) => ({
  kind: "reply",
  eventId,
  provider: "fake",
  from,
  keyword: /^stop$/i.test(body) ? "stop" : /^start$/i.test(body) ? "start" : null,
  body,
  at,
});

/** A claimed routine text, as `claimRoutineText` hands it to the send. */
async function routineRow(
  personId: string,
  number: string,
  extra: Partial<RoutineTextRow> = {},
): Promise<RoutineTextRow> {
  return {
    id: unique("rml"),
    kind: "bookings.reminder",
    routine: true,
    heldReason: null,
    automationId: null,
    runId: null,
    extensionId: "bookings",
    to: number,
    text: "Example Gym: Strength is at 6:30 am tomorrow.",
    business: "Example Gym",
    spend: { month: "2026-12", segments: 1, cost: 8 },
    from: "ready",
    personId,
    label: "Class reminder",
    source: "program",
    numberHash: await numberHash(db.query, number),
    ...extra,
  };
}

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 1, 2, minutes)).toISOString();

describe("a routine text in the person's history", () => {
  it("is written when it is sent, with what sent it and its words", async () => {
    const number = mobile();
    const p = await person(number);
    const row = await routineRow(p.id, number);
    await settleRoutineText(db.query, row, { status: "sent" }, at(0));
    const { items, person: shown } = await thread(p.id);
    // The head of the chat: their number as it was typed, to show and to call.
    expect(shown).toMatchObject({ id: p.id, number });
    expect((await thread((await person(null)).id)).person.number).toBeNull();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      direction: "out",
      body: "Example Gym: Strength is at 6:30 am tomorrow.",
      source: "program",
      sourceLabel: "Class reminder",
      author: null,
      status: "sent",
      segments: 1,
    });
  });

  it("is a follow-up when its kind is one, and failed with the reason when it failed", async () => {
    const number = mobile();
    const p = await person(number);
    const row = await routineRow(p.id, number, { source: "follow_up", label: "Trial follow-up" });
    await settleRoutineText(
      db.query,
      row,
      { status: "failed", error: "the number is not in service" },
      at(0),
    );
    const { items } = await thread(p.id);
    expect(items[0]).toMatchObject({
      source: "follow_up",
      sourceLabel: "Trial follow-up",
      status: "failed",
      error: "the number is not in service",
    });
  });

  it("is not written when it was handed back or turned down: it went to nobody", async () => {
    const number = mobile();
    const p = await person(number);
    await settleRoutineText(
      db.query,
      await routineRow(p.id, number),
      { status: "back", error: "Too many pending" },
      at(0),
    );
    await settleRoutineText(db.query, await routineRow(p.id, number), { status: "denied" }, at(1));
    expect((await thread(p.id)).items).toHaveLength(0);
  });

  it("a receipt marks it delivered, and never moves a delivered text back", async () => {
    const number = mobile();
    const p = await person(number);
    const row = await routineRow(p.id, number);
    await settleRoutineText(db.query, row, { status: "sent" }, at(0));
    const receipt = (status: "delivered" | "failed") => ({
      kind: "receipt",
      ref: `routine:${row.id}`,
      providerRef: "prov_1",
      status,
      at: at(1),
    });
    await applyTextEvent(db.query, receipt("delivered"));
    expect((await thread(p.id)).items[0]).toMatchObject({ status: "delivered" });
    expect((await thread(p.id)).items[0]?.deliveredAt).toBe(at(1));
    await applyTextEvent(db.query, receipt("failed"));
    expect((await thread(p.id)).items[0]).toMatchObject({ status: "delivered", error: null });
  });
});

describe("replies", () => {
  it("a reply is stored with its words on the person texted, under the text it answers", async () => {
    const number = mobile();
    const p = await person(number);
    await settleRoutineText(db.query, await routineRow(p.id, number), { status: "sent" }, at(0));
    expect(await applyTextEvent(db.query, reply(number, "Can I bring a friend?", at(5)))).toBe(
      "received",
    );
    const { items } = await thread(p.id);
    expect(items.map((m) => [m.direction, m.source, m.body])).toEqual([
      ["out", "program", "Example Gym: Strength is at 6:30 am tomorrow."],
      ["in", "person", "Can I bring a friend?"],
    ]);
    expect(items[1]).toMatchObject({ status: "received", keyword: null, author: null });
  });

  it("a reply from someone never texted goes to the only person who holds the number", async () => {
    const number = mobile();
    // Written as a person would, not in international form.
    const p = await person(`0${number.slice(3, 6)} ${number.slice(6, 9)} ${number.slice(9)}`);
    await applyTextEvent(db.query, reply(number, "Are you open on Sunday?", at(0)));
    expect((await thread(p.id)).items.map((m) => m.body)).toEqual(["Are you open on Sunday?"]);
  });

  it("a number two people share: the reply goes to whoever was texted last", async () => {
    const number = mobile();
    const parent = await person(number);
    const child = await person(number);
    await settleRoutineText(
      db.query,
      await routineRow(parent.id, number),
      { status: "sent" },
      at(0),
    );
    await settleRoutineText(
      db.query,
      await routineRow(child.id, number),
      { status: "sent" },
      at(1),
    );
    await applyTextEvent(db.query, reply(number, "She will be there", at(2)));
    expect((await thread(child.id)).items.map((m) => m.direction)).toEqual(["out", "in"]);
    expect((await thread(parent.id)).items.map((m) => m.direction)).toEqual(["out"]);
  });

  it("a number two people share, neither texted: nobody's, until an admin assigns it", async () => {
    const number = mobile();
    const one = await person(number);
    const two = await person(number);
    await applyTextEvent(db.query, reply(number, "Who is this?", at(0)));
    await applyTextEvent(db.query, reply(number, "Hello?", at(1)));
    expect((await thread(one.id)).items).toHaveLength(0);
    expect((await thread(two.id)).items).toHaveLength(0);
    const waiting = await invoke("text.unmatched", { limit: 100 }, context(admin));
    const mine = waiting.items.filter((m) => m.from === number);
    expect(mine.map((m) => m.body)).toEqual(["Hello?", "Who is this?"]);
    // A member reads no unmatched reply and assigns none.
    expect((await refusal(invoke("text.unmatched", {}, context(member)))).code).toBe("forbidden");
    const first = mine[0] as { id: string };
    expect(
      (await refusal(invoke("text.assign", { id: first.id, personId: one.id }, context(member))))
        .code,
    ).toBe("forbidden");
    const moved = await invoke("text.assign", { id: first.id, personId: one.id }, context(admin));
    expect(moved.moved).toBe(2);
    expect((await thread(one.id)).items.map((m) => m.body)).toEqual(["Who is this?", "Hello?"]);
    const kept = await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_text_message WHERE from_number = ?",
      number,
    );
    expect(kept?.n).toBe(0);
  });

  it("a reply from a number nobody holds is kept, matched to nobody", async () => {
    const number = mobile();
    await applyTextEvent(db.query, reply(number, "Wrong number?", at(0)));
    const waiting = await invoke("text.unmatched", { limit: 100 }, context(admin));
    expect(waiting.items.some((m) => m.from === number && m.body === "Wrong number?")).toBe(true);
  });
});

describe("order", () => {
  it("in and out read back in the order they happened, whatever order they were stored in", async () => {
    const number = mobile();
    const p = await person(number);
    const hash = await numberHash(db.query, number);
    const sent = (body: string, minutes: number) =>
      recordSentText(db.query, {
        personId: p.id,
        body,
        source: "staff",
        authorUserId: member.id,
        status: "sent",
        segments: 1,
        numberHash: hash,
        externalKey: `staff:${unique("t")}`,
        occurredAt: at(minutes),
      });
    // Stored out of order: a late receipt, a delayed delivery.
    await sent("third", 3);
    await applyTextEvent(db.query, reply(number, "second", at(2)));
    await sent("first", 1);
    await applyTextEvent(db.query, reply(number, "fourth", at(4)));
    // Two replies in the same second keep the order the provider gave them.
    await applyTextEvent(db.query, reply(number, "fifth", at(5)));
    await applyTextEvent(db.query, reply(number, "sixth", at(5)));
    const { items } = await thread(p.id);
    expect(items.map((m) => m.body)).toEqual([
      "first",
      "second",
      "third",
      "fourth",
      "fifth",
      "sixth",
    ]);
    expect(items[0]?.author).toEqual({ id: member.id, name: member.name });
  });

  it("pages back from the latest texts, oldest first within a page", async () => {
    const number = mobile();
    const p = await person(number);
    for (let i = 0; i < 5; i++) await applyTextEvent(db.query, reply(number, `m${i}`, at(i)));
    const latest = await thread(p.id, member, 2);
    expect(latest.items.map((m) => m.body)).toEqual(["m3", "m4"]);
    const earlier = await thread(p.id, member, 2, latest.earlierCursor as string);
    expect(earlier.items.map((m) => m.body)).toEqual(["m1", "m2"]);
    const first = await thread(p.id, member, 2, earlier.earlierCursor as string);
    expect(first.items.map((m) => m.body)).toEqual(["m0"]);
    expect(first.earlierCursor).toBeNull();
  });
});

describe("duplicate deliveries", () => {
  it("the same reply delivered twice is one text", async () => {
    const number = mobile();
    const p = await person(number);
    const event = reply(number, "See you then", at(0), "evt_same");
    expect(await applyTextEvent(db.query, event)).toBe("received");
    expect(await applyTextEvent(db.query, event)).toBe("received");
    await Promise.all([applyTextEvent(db.query, event), applyTextEvent(db.query, event)]);
    expect((await thread(p.id)).items.map((m) => m.body)).toEqual(["See you then"]);
  });

  it("the same words in two deliveries are two texts", async () => {
    const number = mobile();
    const p = await person(number);
    await applyTextEvent(db.query, reply(number, "Yes", at(0)));
    await applyTextEvent(db.query, reply(number, "Yes", at(1)));
    expect((await thread(p.id)).items).toHaveLength(2);
  });

  it("a routine text settled twice is one text", async () => {
    const number = mobile();
    const p = await person(number);
    const row = await routineRow(p.id, number);
    await settleRoutineText(db.query, row, { status: "sent" }, at(0));
    await settleRoutineText(db.query, row, { status: "sent" }, at(1));
    expect((await thread(p.id)).items).toHaveLength(1);
  });
});

describe("STOP and START", () => {
  it("STOP is stored on the person and stops the number; START is stored and lifts it", async () => {
    const number = mobile();
    const p = await person(number);
    const hash = await numberHash(db.query, number);
    await settleRoutineText(db.query, await routineRow(p.id, number), { status: "sent" }, at(0));
    expect(await applyTextEvent(db.query, reply(number, "STOP", at(1)))).toBe("stopped");
    expect(await suppressed(db.query, "text", hash)).toBe(true);
    let items = (await thread(p.id)).items;
    expect(items.at(-1)).toMatchObject({ direction: "in", body: "STOP", keyword: "stop" });
    expect(await applyTextEvent(db.query, reply(number, "Start", at(2)))).toBe("started");
    expect(await suppressed(db.query, "text", hash)).toBe(false);
    items = (await thread(p.id)).items;
    expect(items.map((m) => m.keyword)).toEqual([null, "stop", "start"]);
  });

  it("a STOP delivered twice stops once and is stored once", async () => {
    const number = mobile();
    const p = await person(number);
    const event = reply(number, "stop", at(0), "evt_stop_twice");
    await applyTextEvent(db.query, event);
    await applyTextEvent(db.query, event);
    expect((await thread(p.id)).items).toHaveLength(1);
    expect(await suppressed(db.query, "text", await numberHash(db.query, number))).toBe(true);
  });

  it("a keyword from a gatekeeper that sends no words is still applied", async () => {
    const number = mobile();
    expect(
      await applyTextEvent(db.query, { kind: "reply", from: number, keyword: "stop", at: at(0) }),
    ).toBe("stopped");
    expect(await suppressed(db.query, "text", await numberHash(db.query, number))).toBe(true);
  });
});

describe("two organisations", () => {
  it("the same number in both: each sees only its own texts", async () => {
    const number = mobile();
    const ours = await person(number, "Ours");
    const otherAdmin = await otherClient();
    const theirs = await asOtherClient(async () => {
      await invokeByName(
        "routineMail.settings.update",
        { textCountries: ["AU"] },
        { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
      );
      return invoke(
        "person.create",
        { displayName: "Theirs", phones: [{ number }] },
        { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
      );
    });
    await applyTextEvent(db.query, reply(number, "For the first business", at(0), "evt_shared"));
    // The same provider id at the other business is its own delivery, not a duplicate of ours.
    await asOtherClient(() =>
      applyTextEvent(otherDb.query, reply(number, "For the second business", at(0), "evt_shared")),
    );
    expect((await thread(ours.id)).items.map((m) => m.body)).toEqual(["For the first business"]);
    const read = await asOtherClient(() =>
      invoke(
        "text.thread",
        { personId: theirs.id, limit: 100 },
        { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
      ),
    );
    expect(read.items.map((m) => m.body)).toEqual(["For the second business"]);
    // Neither can ask for the other's person.
    expect((await refusal(thread(theirs.id, admin))).code).toBe("not_found");
    expect(
      (
        await refusal(
          asOtherClient(() =>
            invoke(
              "text.thread",
              { personId: ours.id, limit: 100 },
              { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
            ),
          ),
        )
      ).code,
    ).toBe("not_found");
    // A STOP at one business does not stop the number at the other.
    await applyTextEvent(db.query, reply(number, "STOP", at(1)));
    expect(await suppressed(db.query, "text", await numberHash(db.query, number))).toBe(true);
    expect(
      await asOtherClient(async () =>
        suppressed(otherDb.query, "text", await numberHash(otherDb.query, number)),
      ),
    ).toBe(false);
    const theirRows = await otherRawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_text_message",
    );
    expect(theirRows?.n).toBe(1);
  });
});

describe("who may read", () => {
  it("admins and members read; a viewer, a pack role, a customer and an AI caller do not", async () => {
    const number = mobile();
    const p = await person(number);
    await applyTextEvent(db.query, reply(number, "Private words", at(0)));
    expect((await thread(p.id, admin)).items).toHaveLength(1);
    expect((await thread(p.id, member)).items).toHaveLength(1);

    expect((await refusal(thread(p.id, viewer))).code).toBe("forbidden");

    // A pack role with no looks-after limit (no pack that declares one is installed here).
    const coach = await createUser("member");
    await rawSql.run(
      "UPDATE core_user SET pack_role = 'bookings.staffmember' WHERE id = ?",
      coach.id,
    );
    // Refused as the role, before the person is looked at.
    expect(await refusal(thread(p.id, coach))).toMatchObject({
      code: "forbidden",
      details: { packRole: "bookings.staffmember" },
    });
    // An extension's code, whoever it runs for.
    expect(
      (
        await refusal(
          invoke(
            "text.thread",
            { personId: p.id, limit: 100 },
            context(admin, {
              actor: "extension",
              origin: { surface: "extension", extensionId: "deals", runId: unique("run") },
            } as never),
          ),
        )
      ).code,
    ).toBe("forbidden");

    for (const actor of ["assistant", "mcp", "automation"] as const) {
      const refused = await refusal(
        invoke(
          "text.thread",
          { personId: p.id, limit: 100 },
          context(admin, {
            actor,
            origin:
              actor === "mcp"
                ? { surface: "mcp", sessionId: unique("s"), clientName: "Bot" }
                : actor === "assistant"
                  ? { surface: "assistant" }
                  : { surface: "automation", automationId: "aut_1", runId: unique("run") },
          }),
        ),
      );
      expect(refused.code, actor).toBe("forbidden");
    }

    const customerId = unique("cus");
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, true, ?, ?)",
      customerId,
      p.id,
      `${unique("c")}@example.com`,
      now,
      now,
    );
    const principal: CustomerPrincipal = { kind: "customer", customerId, personId: p.id };
    const outside: OutsideInvocationContext = { principal, db };
    // The person themselves, signed in: not theirs to read through the staff operation.
    const refused = await refusal(
      invokeByName("text.thread", { personId: p.id, limit: 100 }, outside),
    );
    // Not open to customers at all: to them the operation is not there.
    expect(refused.code).toBe("unknown_operation");
  });

  it("a granted permission does not open it: texts:read is not grantable", async () => {
    const p = await person(mobile());
    const granted = await createUser("viewer");
    await rawSql.run(
      "UPDATE core_user SET granted_permissions = ? WHERE id = ?",
      JSON.stringify(["texts:read"]),
      granted.id,
    );
    expect((await refusal(thread(p.id, granted))).code).toBe("forbidden");
  });
});

describe("erase and merge", () => {
  it("merging two people moves the merged one's texts to the survivor", async () => {
    const number = mobile();
    const survivor = await person(null);
    const merged = await person(number);
    await applyTextEvent(db.query, reply(number, "Before the merge", at(0)));
    await invoke("person.merge", { survivorId: survivor.id, mergedId: merged.id }, context(admin));
    expect((await thread(survivor.id)).items.map((m) => m.body)).toEqual(["Before the merge"]);
  });

  it("erasing a person deletes their texts", async () => {
    const number = mobile();
    const p = await person(number);
    await settleRoutineText(db.query, await routineRow(p.id, number), { status: "sent" }, at(0));
    await applyTextEvent(db.query, reply(number, "Please delete me", at(1)));
    await invokeByName("person.erase", { id: p.id }, context(admin));
    const left = await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_text_message WHERE person_id = ? OR body = 'Please delete me'",
      p.id,
    );
    expect(left?.n).toBe(0);
  });
});

// The review of 2026-12-22: what an erase leaves, who a reply is for after a number changes
// hands, and replies the database or the clock would trip on.
describe("erasing a person: the replies that matched no one", () => {
  it("a reply from a person in the Trash is stored unmatched, and goes when they are erased", async () => {
    const number = mobile();
    const p = await person(number);
    await invokeByName("person.delete", { id: p.id }, context(admin));
    const words = `From the Trash ${unique("w")}`;
    await applyTextEvent(db.query, reply(number, words, at(0)));
    const stored = await rawSql.all<{ person_id: string | null; from_number: string | null }>(
      "SELECT person_id, from_number FROM core_text_message WHERE body = ?",
      words,
    );
    expect(stored).toEqual([{ person_id: null, from_number: number }]);
    // Someone else's unmatched reply stays.
    const other = mobile();
    await applyTextEvent(db.query, reply(other, `Nobody's ${words}`, at(0)));

    await invokeByName("person.erase", { id: p.id }, context(admin));
    const left = await rawSql.all<{ body: string }>(
      "SELECT body FROM core_text_message WHERE body LIKE ?",
      `%${words}`,
    );
    expect(left.map((r) => r.body)).toEqual([`Nobody's ${words}`]);
  });

  it("an unmatched reply is kept for its days and then deleted; a person's replies are not", async () => {
    const number = mobile();
    const p = await person(number);
    await applyTextEvent(db.query, reply(number, "Kept: theirs", at(0)));
    const stray = mobile();
    const old = `Old stray ${unique("w")}`;
    const fresh = `Fresh stray ${unique("w")}`;
    await applyTextEvent(db.query, reply(stray, old, at(0)));
    await applyTextEvent(db.query, reply(stray, fresh, at(0)));
    const longAgo = new Date(Date.now() - (UNMATCHED_TEXT_KEEP_DAYS + 1) * 86_400_000);
    await rawSql.run(
      "UPDATE core_text_message SET created_at = ? WHERE body = ? OR person_id = ?",
      longAgo.toISOString(),
      old,
      p.id,
    );
    expect(await purgeUnmatchedTexts(db.query)).toBeGreaterThanOrEqual(1);
    const left = await rawSql.all<{ body: string }>(
      "SELECT body FROM core_text_message WHERE body IN (?, ?) OR person_id = ? ORDER BY body",
      old,
      fresh,
      p.id,
    );
    expect(left.map((r) => r.body)).toEqual([fresh, "Kept: theirs"].sort());
  });
});

describe("a number that changed hands", () => {
  const sentTo = (personId: string, number: string, status: "sent" | "failed" = "sent") =>
    recordSentText(db.query, {
      personId,
      body: "From the business",
      source: "staff",
      authorUserId: member.id,
      status,
      segments: 1,
      numberHash: "",
      externalKey: `staff:${unique("k")}`,
      occurredAt: at(0),
    }).then(async (id) => {
      const hash = await numberHash(db.query, number);
      await rawSql.run("UPDATE core_text_message SET number_hash = ? WHERE id = ?", hash, id);
    });

  it("the new holder's reply is theirs, not the person last texted at it", async () => {
    const number = mobile();
    const before = await person(number, "Had the number");
    await sentTo(before.id, number);
    // The number moves: the first person has another, and someone new holds this one.
    await invokeByName(
      "person.update",
      { id: before.id, phones: [{ number: mobile(), primary: true }] },
      context(member),
    );
    const now = await person(number, "Has the number");
    await applyTextEvent(db.query, reply(number, "From the new holder", at(1)));
    expect((await thread(now.id)).items.map((m) => m.body)).toEqual(["From the new holder"]);
    expect((await thread(before.id)).items.map((m) => m.body)).toEqual(["From the business"]);
  });

  it("nobody holds it any more: the reply matches no one", async () => {
    const number = mobile();
    const before = await person(number);
    await sentTo(before.id, number);
    await invokeByName(
      "person.update",
      { id: before.id, phones: [{ number: mobile(), primary: true }] },
      context(member),
    );
    const words = `To nobody ${unique("w")}`;
    await applyTextEvent(db.query, reply(number, words, at(1)));
    expect((await thread(before.id)).items.map((m) => m.body)).toEqual(["From the business"]);
    const row = await rawSql.first<{ person_id: string | null }>(
      "SELECT person_id FROM core_text_message WHERE body = ?",
      words,
    );
    expect(row?.person_id).toBeNull();
  });

  it("two hold it, and a text that never went is not texting them: the reply matches no one", async () => {
    const number = mobile();
    const one = await person(number);
    await person(number);
    await sentTo(one.id, number, "failed");
    const words = `Shared ${unique("w")}`;
    await applyTextEvent(db.query, reply(number, words, at(1)));
    const row = await rawSql.first<{ person_id: string | null }>(
      "SELECT person_id FROM core_text_message WHERE body = ?",
      words,
    );
    expect(row?.person_id).toBeNull();
  });
});

describe("replies the database or the clock would trip on", () => {
  it("a NUL character is dropped, and the reply is stored", async () => {
    const number = mobile();
    const p = await person(number);
    expect(await applyTextEvent(db.query, reply(number, "Yes\u0000 please", at(0)))).toBe(
      "received",
    );
    expect((await thread(p.id)).items.map((m) => m.body)).toEqual(["Yes please"]);
  });

  it("half of an emoji is replaced, and the reply is stored", async () => {
    const number = mobile();
    const p = await person(number);
    expect(
      await applyTextEvent(db.query, reply(number, "Yes \ud83d please \ud83d\udc4b", at(0))),
    ).toBe("received");
    expect((await thread(p.id)).items.map((m) => m.body)).toEqual([
      "Yes \ufffd please \ud83d\udc4b",
    ]);
  });

  it("a reply the provider stamps in the future arrived now", async () => {
    const number = mobile();
    const p = await person(number);
    const future = new Date(Date.now() + 6 * 3_600_000).toISOString();
    await applyTextEvent(db.query, reply(number, "From tomorrow", future));
    const row = await rawSql.first<{ occurred_at: string | Date }>(
      "SELECT occurred_at FROM core_text_message WHERE person_id = ?",
      p.id,
    );
    expect(new Date(row?.occurred_at as string).getTime()).toBeLessThanOrEqual(Date.now());
  });
});

// The owner's answer of 2026-12-22 (ADR 1320 as amended): a coach reads the texts of the people
// they look after. The coach's own person, another person and the closed operations are tested in
// the real host with the Programs pack (apps/runner/test/programs-coach.test.ts). Here: two gyms.
describe("a coach and two organisations", () => {
  it("a coach at one gym is never given a person of the other, nor one they do not look after", async () => {
    const now = new Date().toISOString();
    for (const id of ["bookings", "programs"]) {
      const manifest = releasePackExtensions.map((e) => toManifest(e)).find((m) => m.id === id);
      if (!manifest) throw new Error(`no pack ${id}`);
      await rawSql.run("DELETE FROM core_extensions WHERE id = ?", id);
      await db.query
        .insertInto("core_extensions")
        .values({
          id,
          source: "shipped",
          status: "active",
          version: manifest.version,
          commit_oid: "test",
          manifest: JSON.stringify(manifest),
          user_id: admin.id,
          installed_at: now,
          updated_at: now,
          // biome-ignore lint/suspicious/noExplicitAny: a row written whole, as the installer writes it.
        } as any)
        .execute();
    }
    try {
      const coach = await createUser("viewer");
      await rawSql.run(
        "UPDATE core_user SET pack_role = 'programs.staffmember' WHERE id = ?",
        coach.id,
      );
      // The role reaches the read: it reads people's basics and holds a looks-after limit.
      const rights = await loadStaffRights(db.query, coach.id);
      expect(rights.packRole?.people).toBe("basics");
      expect(rights.packRole?.looksAfter).toBeDefined();

      const number = mobile();
      const ours = await person(number, "Ours, not the coach's");
      const otherAdmin = await otherClient();
      const theirs = await asOtherClient(() =>
        invoke(
          "person.create",
          { displayName: "Theirs", phones: [{ number }] },
          { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
        ),
      );
      await applyTextEvent(db.query, reply(number, "At the first gym", at(0)));
      await asOtherClient(() =>
        applyTextEvent(otherDb.query, reply(number, "At the second gym", at(0))),
      );
      // The other gym's person is not there to find, and a person of its own gym it does not
      // look after is not found either: the same answer, so neither says who exists.
      expect((await refusal(thread(theirs.id, coach))).code).toBe("not_found");
      expect((await refusal(thread(ours.id, coach))).code).toBe("not_found");
      // The second gym still reads its own.
      const read = await asOtherClient(() =>
        invoke(
          "text.thread",
          { personId: theirs.id, limit: 100 },
          { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
        ),
      );
      expect(read.items.map((m) => m.body)).toEqual(["At the second gym"]);
    } finally {
      await rawSql.run("DELETE FROM core_extensions WHERE id IN ('bookings', 'programs')");
    }
  });
});
