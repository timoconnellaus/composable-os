// Stage 98 step 4 (ADR 1320 decisions 14 and 15), against real Postgres. No text is sent.
//   - saved messages for texts: one is saved, reworded and removed; a product's starter is made
//     once under its key, can be reworded and put back, and is never removed; one more than two
//     texts long is refused; they are never among the inbox's saved replies, nor a saved reply
//     among them;
//   - text.people: who the business has texts with, the newest first, and who waits for an answer
//     (a STOP is not a reply to answer);
//   - text.preview: one text for many, as each person would get it, who is left out and why, what
//     was last said, those mid-conversation first; it sends nothing and stores nothing;
//   - a viewer, a pack role and an AI caller are refused by each; two organisations are apart.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  applyTextEvent,
  invoke,
  invokeByName,
  newId,
  recordSentText,
} from "../src/index.ts";
import { db, rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";
import { asOtherClient, otherClient, otherDb } from "./other-client.ts";

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;
let coach: ActingUser;

let next = 0;
const mobile = () => `+614${String(30_000_000 + next++).padStart(8, "0")}`;
const NOW = Date.now();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  coach = await createUser("member");
  await rawSql.run(
    "UPDATE core_user SET pack_role = 'bookings.staffmember' WHERE id = ?",
    coach.id,
  );
  await invokeByName(
    "routineMail.settings.update",
    {
      textCountries: ["AU"],
      textSegmentPriceMinor: 8,
      textLimitMinor: 100_000,
      senderName: "Example Gym",
    },
    context(admin),
  );
});

async function person(number: string | null, givenName: string) {
  return invoke(
    "person.create",
    {
      displayName: `${givenName} ${unique("T")}`,
      givenName,
      ...(number ? { phones: [{ number }] } : {}),
    },
    context(member),
  );
}

const reply = (from: string, body: string, at: string, keyword: "stop" | null = null) =>
  applyTextEvent(db.query, {
    kind: "reply",
    eventId: unique("evt"),
    provider: "fake",
    from,
    keyword,
    body,
    at,
  });

const sent = (personId: string, body: string, at: string) =>
  recordSentText(db.query, {
    id: newId("textMessage"),
    personId,
    body,
    source: "staff",
    authorUserId: member.id,
    status: "sent",
    segments: 1,
    numberHash: unique("hash"),
    externalKey: unique("staff"),
    occurredAt: at,
  });

/** Every caller that is not a staff member who sends texts. */
async function refusedForAll(name: string, input: Record<string, unknown>) {
  for (const user of [viewer, coach]) {
    expect((await refusal(invokeByName(name, input, context(user)))).code, name).toBe("forbidden");
  }
  for (const actor of ["assistant", "mcp", "automation"] as const) {
    const refused = await refusal(
      invokeByName(
        name,
        input,
        context(admin, {
          actor,
          origin:
            actor === "mcp"
              ? { surface: "mcp", sessionId: unique("s"), clientName: "Bot" }
              : actor === "assistant"
                ? { surface: "assistant" }
                : { surface: "automation", automationId: "aut_1", runId: newId("user") },
        }),
      ),
    );
    expect(refused.code, `${name} as ${actor}`).toBe("forbidden");
  }
}

describe("saved messages for texts", () => {
  it("one is saved for the whole team, reworded, and removed", async () => {
    const made = await invoke(
      "text.saved.save",
      { name: unique("Where to park"), words: "Hi {first name}, park on Foundry Lane." },
      context(member),
    );
    expect(made).toMatchObject({ starter: false, reworded: false, readyWhen: null, version: 0 });
    // Another staff member has it too.
    const list = await invoke("text.saved.list", {}, context(admin));
    expect(list.items.map((s) => s.id)).toContain(made.id);
    // The details come with the business's name and the caller's first name, for the sample.
    expect(list.details).toEqual([
      { key: "first name", value: null },
      { key: "business name", value: "Example Gym" },
      { key: "my first name", value: admin.name?.split(/\s+/)[0] ?? null },
    ]);
    const reworded = await invoke(
      "text.saved.save",
      {
        id: made.id,
        name: made.name,
        words: "Hi {first name}, parking is free on Foundry Lane after 5 pm.",
        readyWhen: "visit.directions",
        version: 0,
      },
      context(admin),
    );
    expect(reworded).toMatchObject({ version: 1, readyWhen: "visit.directions" });
    // A write on the version read before is refused.
    const stale = await refusal(
      invoke(
        "text.saved.save",
        { id: made.id, name: made.name, words: "Old", version: 0 },
        context(member),
      ),
    );
    expect(stale.code).toBe("conflict");
    await invoke("text.saved.remove", { id: made.id }, context(member));
    const after = await invoke("text.saved.list", {}, context(member));
    expect(after.items.map((s) => s.id)).not.toContain(made.id);
  });

  it("the name and the message are required", async () => {
    expect(
      (await refusal(invokeByName("text.saved.save", { name: " ", words: "Hi" }, context(member))))
        .code,
    ).toBe("invalid_input");
    expect(
      (await refusal(invokeByName("text.saved.save", { name: "Hi", words: "" }, context(member))))
        .code,
    ).toBe("invalid_input");
  });

  it("one more than two texts long is refused, counted with each name at its longest", async () => {
    const refused = await refusal(
      invoke("text.saved.save", { name: "Too long", words: "a".repeat(307) }, context(member)),
    );
    expect(refused.code).toBe("invalid_input");
    expect(refused.details).toMatchObject({ reason: "too_long", texts: 3, most: 2 });
    // 300 characters fit two texts by themselves; a name at its longest takes it past.
    const withName = await refusal(
      invoke(
        "text.saved.save",
        { name: "Too long with a name", words: `{first name} ${"a".repeat(299)}` },
        context(member),
      ),
    );
    expect(withName.details).toMatchObject({ reason: "too_long" });
  });

  it("a starter is made once, can be reworded and put back, and is never removed", async () => {
    const key = `test:${unique("late").toLowerCase()}`;
    const input = {
      key,
      name: "Running late",
      words: "Hi {first name}, I'm running about 20 minutes late. {my first name}",
      readyWhen: "visit.running_late",
    };
    const first = await invoke("text.saved.starter", input, context(admin));
    expect(first.made).toBe(true);
    // Setup running again changes nothing, even with other words.
    const again = await invoke(
      "text.saved.starter",
      { ...input, words: "Other words" },
      context(admin),
    );
    expect(again).toEqual({ id: first.id, made: false });
    const reworded = await invoke(
      "text.saved.save",
      { id: first.id, name: "Running late", words: "Sorry {first name}, I'm behind today." },
      context(member),
    );
    expect(reworded).toMatchObject({ starter: true, reworded: true });
    // Setup running after the business reworded it leaves the business's words.
    await invoke("text.saved.starter", input, context(admin));
    const list = await invoke("text.saved.list", {}, context(member));
    expect(list.items.find((s) => s.id === first.id)?.words).toBe(
      "Sorry {first name}, I'm behind today.",
    );
    const removed = await refusal(invoke("text.saved.remove", { id: first.id }, context(admin)));
    expect(removed.code).toBe("conflict");
    expect(removed.details).toMatchObject({ reason: "starter" });
    const back = await invoke("text.saved.restore", { id: first.id }, context(member));
    expect(back).toMatchObject({ words: input.words, reworded: false, starter: true });
    // A member is not setup: only an admin adds a starter.
    expect(
      (await refusal(invoke("text.saved.starter", { ...input, key: `${key}2` }, context(member))))
        .code,
    ).toBe("conflict");
  });

  it("only a starter has an original to put back", async () => {
    const own = await invoke(
      "text.saved.save",
      { name: unique("Own"), words: "Hello" },
      context(member),
    );
    const refused = await refusal(invoke("text.saved.restore", { id: own.id }, context(member)));
    expect(refused.details).toMatchObject({ reason: "not_a_starter" });
  });

  it("is never among the inbox's saved replies, nor a saved reply among them", async () => {
    const text = await invoke(
      "text.saved.save",
      { name: unique("Text one"), words: "Hi {first name}" },
      context(admin),
    );
    const replyOne = await invoke(
      "savedReply.create",
      { title: unique("Email one"), body: "Hi {{person.firstName}}", shared: true },
      context(admin),
    );
    const replies = await invoke("savedReply.list", { limit: 100 }, context(admin));
    expect(replies.items.map((r) => r.id)).toContain(replyOne.id);
    expect(replies.items.map((r) => r.id)).not.toContain(text.id);
    const texts = await invoke("text.saved.list", {}, context(admin));
    expect(texts.items.map((s) => s.id)).toContain(text.id);
    expect(texts.items.map((s) => s.id)).not.toContain(replyOne.id);
    // Neither set of operations reaches the other's.
    expect(
      (
        await refusal(
          invoke("savedReply.update", { id: text.id, title: "Taken over" }, context(admin)),
        )
      ).code,
    ).toBe("not_found");
    expect(
      (await refusal(invoke("text.saved.remove", { id: replyOne.id }, context(admin)))).code,
    ).toBe("not_found");
  });

  it("a viewer, a pack role and an AI caller read and write none", async () => {
    await refusedForAll("text.saved.list", {});
    await refusedForAll("text.saved.save", { name: "Hi", words: "Hi" });
    await refusedForAll("text.saved.remove", { id: "svr_none" });
    await refusedForAll("text.saved.restore", { id: "svr_none" });
    await refusedForAll("text.saved.starter", { key: "test:x", name: "Hi", words: "Hi" });
  });

  it("two organisations: each has its own saved messages", async () => {
    const ours = await invoke(
      "text.saved.save",
      { name: unique("Ours only"), words: "From the first business" },
      context(admin),
    );
    const otherAdmin = await otherClient();
    const theirs = await asOtherClient(() =>
      invoke(
        "text.saved.list",
        {},
        { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
      ),
    );
    expect(theirs.items.map((s) => s.id)).not.toContain(ours.id);
    expect(
      (
        await refusal(
          asOtherClient(() =>
            invoke(
              "text.saved.remove",
              { id: ours.id },
              { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
            ),
          ),
        )
      ).code,
    ).toBe("not_found");
  });
});

describe("text.people: who the business has texts with", () => {
  it("the newest text first, and who waits for an answer", async () => {
    const a = mobile();
    const b = mobile();
    const c = mobile();
    const waiting = await person(a, "Waiting");
    const answered = await person(b, "Answered");
    const stopped = await person(c, "Stopped");
    await sent(waiting.id, "See you at 6", ago(50));
    await sent(answered.id, "See you at 7", ago(49));
    await sent(stopped.id, "See you at 8", ago(48));
    await reply(b, "Is there parking?", ago(40));
    await sent(answered.id, "Yes, on Foundry Lane", ago(30));
    await reply(a, "Can my sister come?", ago(20));
    await reply(c, "STOP", ago(10), "stop");

    const all = await invoke("text.people", { limit: 200 }, context(member));
    const mine = all.items.filter((i) =>
      [waiting.id, answered.id, stopped.id].includes(i.person.id),
    );
    expect(mine.map((i) => i.person.id)).toEqual([stopped.id, waiting.id, answered.id]);
    expect(mine.map((i) => i.needsReply)).toEqual([false, true, false]);
    expect(mine[1]?.last).toMatchObject({ direction: "in", body: "Can my sister come?" });
    expect(mine[2]?.last).toMatchObject({
      direction: "out",
      body: "Yes, on Foundry Lane",
      source: "staff",
      authorName: member.name,
    });
    const only = await invoke("text.people", { needsReply: true, limit: 200 }, context(member));
    expect(only.items.every((i) => i.needsReply)).toBe(true);
    expect(only.items.map((i) => i.person.id)).toContain(waiting.id);
    expect(only.items.map((i) => i.person.id)).not.toContain(answered.id);
    expect(only.waiting).toBe(all.items.filter((i) => i.needsReply).length);
  });

  it("a person in the Trash is not listed", async () => {
    const number = mobile();
    const p = await person(number, "Gone");
    await reply(number, "Hello?", ago(5));
    await invokeByName("person.delete", { id: p.id }, context(admin));
    const all = await invoke("text.people", { limit: 200 }, context(member));
    expect(all.items.map((i) => i.person.id)).not.toContain(p.id);
  });

  it("a viewer, a pack role and an AI caller are refused", async () => {
    await refusedForAll("text.people", {});
  });

  it("two organisations: neither lists the other's people", async () => {
    const number = mobile();
    const ours = await person(number, "Ours");
    await reply(number, "For the first business", ago(3));
    const otherAdmin = await otherClient();
    const theirs = await asOtherClient(() =>
      invoke(
        "text.people",
        { limit: 200 },
        { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
      ),
    );
    expect(theirs.items.map((i) => i.person.id)).not.toContain(ours.id);
    expect(theirs.items.map((i) => i.last.body)).not.toContain("For the first business");
  });
});

describe("text.preview: one text for many, as each would get it", () => {
  const yes = (personId: string) =>
    invokeByName(
      "person.contact.record",
      {
        personId,
        choices: [{ scope: "news_and_offers", channel: "text", value: "yes" }],
        how: "staff_on_request",
        reason: "They asked at the desk",
        wording: "Yes, text me news and offers",
      },
      context(admin),
    );

  it("fills each person's details, says who is left out and why, and what was last said", async () => {
    const a = mobile();
    const b = mobile();
    const c = mobile();
    const quiet = await person(a, "Noah");
    const talking = await person(b, "Leila");
    const noYes = await person(c, "Ben");
    const noNumber = await person(null, "Hannah");
    await yes(quiet.id);
    await yes(talking.id);
    await yes(noNumber.id);
    await sent(talking.id, "You're booked for 8 am Saturday", ago(60));
    await reply(b, "Thanks, see you then", ago(30));
    const before = await rawSql.all<{ n: number }>("SELECT count(*) AS n FROM core_text_message");

    const check = await invoke(
      "text.preview",
      {
        words: "Hi {first name}, beginners start Monday 6 pm.",
        personIds: [quiet.id, talking.id, noYes.id, noNumber.id],
        campaign: true,
      },
      context(member),
    );
    // Mid-conversation first.
    expect(check.items[0]?.person.id).toBe(talking.id);
    const of = (id: string) => check.items.find((i) => i.person.id === id);
    expect(of(quiet.id)).toMatchObject({
      text: "Example Gym: Hi Noah, beginners start Monday 6 pm. Reply STOP to stop",
      texts: 1,
      leftOut: null,
      lastSaid: "none",
      last: null,
      inConversation: false,
    });
    expect(of(talking.id)).toMatchObject({
      leftOut: null,
      lastSaid: "replied_not_answered",
      inConversation: true,
      last: { direction: "in", body: "Thanks, see you then" },
    });
    // No recorded yes to news and offers: a campaign leaves them out.
    expect(of(noYes.id)?.leftOut).not.toBeNull();
    expect(of(noNumber.id)?.leftOut).toMatchObject({ code: "no_number" });
    expect(check).toMatchObject({ going: 2, each: 1, texts: 2, priceMinor: 8, costMinor: 16 });
    // Someone the sender leaves out stays listed and is not counted.
    const without = await invoke(
      "text.preview",
      {
        words: "Hi {first name}, beginners start Monday 6 pm.",
        personIds: [quiet.id, talking.id, noYes.id, noNumber.id],
        campaign: true,
        leaveOut: [talking.id],
      },
      context(member),
    );
    expect(without.items).toHaveLength(4);
    expect(without).toMatchObject({ going: 1, texts: 1, costMinor: 8 });
    // It sent nothing and stored nothing.
    const after = await rawSql.all<{ n: number }>("SELECT count(*) AS n FROM core_text_message");
    expect(Number(after[0]?.n)).toBe(Number(before[0]?.n));
  });

  it("a person who replied STOP is left out, as stopped", async () => {
    const number = mobile();
    const p = await person(number, "Grace");
    await yes(p.id);
    await reply(number, "STOP", ago(2), "stop");
    const check = await invoke(
      "text.preview",
      { words: "Hi {first name}", personIds: [p.id], campaign: true },
      context(member),
    );
    expect(check.items[0]).toMatchObject({ leftOut: { code: "stopped" }, lastSaid: "texted" });
    expect(check.going).toBe(0);
  });

  it("a text too long for one person leaves only them out", async () => {
    const short = await person(mobile(), "Al");
    const long = await person(mobile(), "Bartholomew-Maximilian");
    const words = `{first name} ${"a".repeat(301)}`;
    const check = await invoke(
      "text.preview",
      { words, personIds: [short.id, long.id], campaign: false },
      context(member),
    );
    const of = (id: string) => check.items.find((i) => i.person.id === id);
    expect(of(short.id)).toMatchObject({ texts: 2, leftOut: null });
    expect(of(long.id)).toMatchObject({ texts: 3, leftOut: { code: "too_long" } });
  });

  it("a one-to-one text carries no business name and no STOP line", async () => {
    const p = await person(mobile(), "Kirra");
    const check = await invoke(
      "text.preview",
      { words: "Hi {first name}", personIds: [p.id], campaign: false },
      context(member),
    );
    expect(check.items[0]?.text).toBe("Hi Kirra");
  });

  it("a viewer, a pack role and an AI caller are refused", async () => {
    await refusedForAll("text.preview", { words: "Hi", personIds: ["per_none"] });
  });

  it("two organisations: the other's people are not there to preview", async () => {
    const ours = await person(mobile(), "Ours");
    const otherAdmin = await otherClient();
    const theirs = await asOtherClient(() =>
      invoke(
        "text.preview",
        { words: "Hi {first name}", personIds: [ours.id], campaign: false },
        { actor: "human", user: otherAdmin, origin: { surface: "ui" }, db: otherDb },
      ),
    );
    expect(theirs.items).toEqual([]);
  });
});
