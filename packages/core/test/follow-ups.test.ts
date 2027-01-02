// Stage 103 step 2 (ADR 1370): a step's follow-ups, against real Postgres, with a stand-in for
// the integration host that records what it was handed. No text is sent.
//   - a step's words are a human admin's: a member, a viewer, an AI caller and a pack are refused;
//   - only a pack's own code says a card reached a step, and only for its own keys;
//   - a card that reaches a step gets the step's follow-ups once; another step stops the rest;
//   - a task is made for whoever looks after the card;
//   - a text is held until follow-ups send by themselves, then goes with the business's name
//     first and the stop line last, as a follow-up in the person's history;
//   - only the text that answers the enquiry goes without a yes; a no, a STOP and no number are
//     listed as not sent with why;
//   - quiet hours and the limit shared with campaigns make a text wait;
//   - a reply stops the rest where the step says so and gives the card's owner a task;
//   - a second business sees none of it.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  applyTextEvent,
  fillFollowUps,
  followUpsOnReply,
  type IntegrationRuntime,
  invoke,
  invokeByName,
  outreachRoom,
  recordFromTerms,
  recordSentText,
  runFollowUpsDue,
} from "../src/index.ts";
import { db, rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";
import { asOtherClient, otherClient, otherDb, otherRawSql } from "./other-client.ts";

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;

const handed: { method: string; args: unknown[]; purpose: string }[] = [];
const integrations = {
  callAsHost: async (input: { method: string; args: unknown[]; purpose: string }) => {
    handed.push({ method: input.method, args: input.args, purpose: input.purpose });
    return { value: { status: "sent", segments: 1 }, pending: [], applied: [], failed: [] };
  },
} as unknown as IntegrationRuntime;

const ZONE = "Australia/Sydney";
/** Midday in Sydney on 1 December 2026: outside quiet hours. */
const MIDDAY = "2026-12-01T01:00:00.000Z";
const later = (minutes: number, from = MIDDAY) =>
  new Date(Date.parse(from) + minutes * 60_000).toISOString();
/** 11 pm in Sydney the same day: quiet hours, which end at 7 am (20:00 UTC). */
const NIGHT = "2026-12-01T12:00:00.000Z";
const MORNING = "2026-12-01T20:00:00.000Z";

let next = 0;
const mobile = () => `+614${String(30_000_000 + next++).padStart(8, "0")}`;

/** A pack's own code: a tool's run of Pipelines, called by a person unless said otherwise. */
const asPack = (id = "pipelines", calledBy = "human") =>
  context(admin, {
    actor: "extension",
    origin: { surface: "extension", extensionId: id },
    extension: {
      id,
      tool: {
        name: "cardAdd",
        humanOnly: false,
        permission: null,
        calledBy: { account: admin.id, actor: calledBy },
      },
      permissions: {
        read: ["person"],
        write: [],
        operations: ["followUp.start", "followUp.stop"],
        modules: ["ops"],
      },
    },
  });

const TEXT_NOW = {
  id: "hello",
  after: 0,
  kind: "text" as const,
  words: "Hi {first name}, thanks for getting in touch.",
};
const TASK_DAY = {
  id: "call",
  after: 1440,
  kind: "task" as const,
  words: "Follow up with {first name}",
};
const TEXT_2D = {
  id: "nudge",
  after: 2880,
  kind: "text" as const,
  words: "Still keen to come in, {first name}?",
};

type Item = { id: string; after: number; kind: "text" | "task"; words: string };

async function plan(items: Item[] = [TEXT_NOW, TASK_DAY, TEXT_2D], stopOnReply = true) {
  const key = `pipelines.step:${unique("s")}`;
  await invoke("followUp.plan.save", { key, items, stopOnReply }, context(admin));
  return key;
}

async function person(number: string | null = mobile(), givenName = "Noah") {
  return invoke(
    "person.create",
    {
      displayName: `${givenName} ${unique("F")}`,
      givenName,
      ...(number ? { phones: [{ number }] } : {}),
    },
    context(member),
  );
}

/** A card that reached a step. `enquiry`: the person made the enquiry themselves (the default here). */
const start = (
  key: string,
  group: string,
  personId: string,
  at = MIDDAY,
  label = "New",
  enquiry = true,
) =>
  invoke(
    "followUp.start",
    { plan: key, group, personId, label, about: "Enquiries", ownerId: member.id, enquiry },
    { ...asPack(), clock: () => new Date(at) },
  );

const group = () => `pipelines.card:${unique("c")}:1`;

const run = (at: string) => runFollowUpsDue({ db, integrations }, at);

const rows = (g: string) =>
  rawSql.all<{ item_id: string; status: string; reason: string | null; answers: number }>(
    "SELECT item_id, status, reason, answers FROM core_follow_up WHERE group_key = ? ORDER BY due_at, seq",
    g,
  );

const sendOnOwn = (on: boolean) =>
  invoke("followUp.settings.update", { sendOnOwn: on }, context(admin));

const sayYes = (personId: string, value: "yes" | "no" = "yes") =>
  invoke(
    "person.contact.record",
    {
      personId,
      choices: [{ scope: "news_and_offers", channel: "text", value }],
      how: "staff_on_request",
      reason: "Asked at the desk",
      wording: "Want free trials and offers by text?",
    },
    context(member),
  );

const texts = (personId: string) =>
  rawSql.all<{ body: string; status: string; source: string; source_label: string | null }>(
    "SELECT body, status, source, source_label FROM core_text_message WHERE person_id = ? ORDER BY occurred_at, seq",
    personId,
  );

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  await invokeByName(
    "routineMail.settings.update",
    {
      textCountries: ["AU"],
      textSegmentPriceMinor: 8,
      textLimitMinor: 100_000,
      quietZone: ZONE,
      senderName: "Example Gym",
    },
    context(admin),
  );
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'text', 'org', ?, 'Texts', 'active', ?, ?, ?)",
    "con_text_test",
    admin.id,
    JSON.stringify([{ key: "text://sender", pattern: "text://sender" }]),
    now,
    now,
  );
});

beforeEach(async () => {
  handed.length = 0;
  await sendOnOwn(false);
  await invoke("followUp.settings.update", { weekLimit: 3 }, context(admin));
});

describe("a step's words", () => {
  it("are saved by a human admin, in the order they are due", async () => {
    const key = `pipelines.step:${unique("s")}`;
    const saved = await invoke(
      "followUp.plan.save",
      { key, items: [TEXT_2D, TEXT_NOW, TASK_DAY], stopOnReply: false },
      context(admin),
    );
    expect(saved.items.map((item) => item.id)).toEqual(["hello", "call", "nudge"]);
    const read = await invoke("followUp.plan.get", { key }, context(viewer));
    expect(read).toMatchObject({ stopOnReply: false });
    expect(read.items).toHaveLength(3);
    // A step with none answers an empty plan.
    expect(
      await invoke("followUp.plan.get", { key: "pipelines.step:none" }, context(member)),
    ).toMatchObject({ items: [], stopOnReply: true });
  });

  it("are nobody else's: a member, a viewer, an AI caller and a pack are refused", async () => {
    const input = { key: `pipelines.step:${unique("s")}`, items: [TEXT_NOW] };
    for (const user of [member, viewer]) {
      expect((await refusal(invoke("followUp.plan.save", input, context(user)))).code).toBe(
        "forbidden",
      );
    }
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      expect(
        (await refusal(invoke("followUp.plan.save", input, context(admin, { actor })))).code,
      ).toBe("forbidden");
    }
    expect((await refusal(invoke("followUp.plan.save", input, asPack()))).code).toBe("forbidden");
    expect((await invoke("followUp.plan.get", { key: input.key }, context(admin))).items).toEqual(
      [],
    );
  });

  it("are refused when a time is not offered, a text is too long or two share an id", async () => {
    const key = `pipelines.step:${unique("s")}`;
    const save = (items: unknown[]) =>
      refusal(invokeByName("followUp.plan.save", { key, items }, context(admin)));
    expect((await save([{ ...TEXT_NOW, after: 45 }])).code).toBe("invalid_input");
    expect((await save([{ ...TEXT_NOW, words: "x".repeat(400) }])).code).toBe("invalid_input");
    expect((await save([TEXT_NOW, { ...TEXT_2D, id: "hello" }])).code).toBe("invalid_input");
    expect(
      (await save(Array.from({ length: 9 }, (_, i) => ({ ...TASK_DAY, id: `t${i}` })))).code,
    ).toBe("invalid_input");
  });
});

describe("a card that reaches a step", () => {
  it("is said only by a pack's own code, for its own keys", async () => {
    const key = await plan();
    const p = await person();
    const input = { plan: key, group: group(), personId: p.id };
    for (const ctx of [
      context(admin),
      context(member),
      context(admin, { actor: "assistant" }),
      context(admin, { actor: "mcp" }),
    ]) {
      expect((await refusal(invoke("followUp.start", input, ctx))).code).toBe("forbidden");
      expect((await refusal(invoke("followUp.stop", { group: input.group }, ctx))).code).toBe(
        "forbidden",
      );
    }
    // Another pack cannot start Pipelines' plans, or stop its cards.
    expect((await refusal(invoke("followUp.start", input, asPack("leads")))).code).toBe(
      "forbidden",
    );
    expect(
      (await refusal(invoke("followUp.stop", { group: input.group }, asPack("leads")))).code,
    ).toBe("forbidden");
    expect(await rows(input.group)).toEqual([]);
  });

  it("gets the step's follow-ups once, and another step stops what was left", async () => {
    const first = await plan();
    const second = await plan([TASK_DAY]);
    const p = await person();
    const g = group();
    expect(await start(first, g, p.id)).toEqual({ started: 3, stopped: 0 });
    // Said again (a retry, a card moved back): nothing more.
    expect(await start(first, g, p.id, later(5))).toEqual({ started: 0, stopped: 0 });
    expect(await rows(g)).toEqual([
      { item_id: "hello", status: "due", reason: null, answers: 1 },
      { item_id: "call", status: "due", reason: null, answers: 0 },
      { item_id: "nudge", status: "due", reason: null, answers: 0 },
    ]);
    // The card moves to Contacted.
    expect(await start(second, g, p.id, later(10), "Contacted")).toEqual({
      started: 1,
      stopped: 3,
    });
    const after = await rows(g);
    expect(after.filter((r) => r.reason === "moved")).toHaveLength(3);
    const notSent = await invoke("followUp.list", { tab: "not_sent", group: g }, context(member));
    expect(notSent.items[0]?.why).toBe("Moved to Contacted first");
    // The card ends.
    expect(await invoke("followUp.stop", { group: g, detail: "Not now" }, asPack())).toEqual({
      stopped: 1,
    });
    expect((await rows(g)).every((r) => r.status === "not_sent")).toBe(true);
  });

  it("a step with no follow-ups lines up nothing", async () => {
    const p = await person();
    const g = group();
    expect(await start(`pipelines.step:${unique("empty")}`, g, p.id)).toEqual({
      started: 0,
      stopped: 0,
    });
  });
});

describe("what is due", () => {
  it("a task is made for whoever looks after the card, about the person", async () => {
    const key = await plan([TASK_DAY]);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    expect(await run(later(60))).toMatchObject({ tasks: 0 });
    expect(await run(later(1441))).toMatchObject({ tasks: 1 });
    const task = await rawSql.first<{ title: string; assignee_id: string }>(
      "SELECT t.title, t.assignee_id FROM core_task t JOIN core_task_links l ON l.task_id = t.id WHERE l.record_id = ?",
      p.id,
    );
    expect(task).toEqual({ title: "Follow up with Noah", assignee_id: member.id });
    expect(await rows(g)).toEqual([{ item_id: "call", status: "done", reason: null, answers: 0 }]);
    // Once: a second minute makes no second task.
    expect(await run(later(1442))).toMatchObject({ tasks: 0 });
  });

  it("a text is held until follow-ups send by themselves, and a person sends it", async () => {
    const key = await plan([TEXT_NOW]);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    expect(await run(later(1))).toMatchObject({ held: 1, sent: 0 });
    expect(handed).toEqual([]);
    const coming = await invoke("followUp.list", { tab: "coming", group: g }, context(member));
    expect(coming.items).toMatchObject([{ held: true, kind: "text", personId: p.id }]);
    const id = coming.items[0]?.id as string;
    // A viewer and an AI caller send nothing.
    expect((await refusal(invoke("followUp.send", { id }, context(viewer)))).code).toBe(
      "forbidden",
    );
    expect(
      (await refusal(invoke("followUp.send", { id }, context(admin, { actor: "assistant" })))).code,
    ).toBe("forbidden");
    expect(handed).toEqual([]);
    const sent = await invoke(
      "followUp.send",
      { id },
      context(member, { integrations, clock: () => new Date(later(2)) }),
    );
    expect(sent).toEqual({ status: "sent", why: null });
    expect(handed).toHaveLength(1);
    expect(handed[0]).toMatchObject({ method: "sendPerson", purpose: "person-text" });
    const [message] = (handed[0]?.args ?? []) as [{ text: string; idempotencyKey: string }];
    // The business's name first, the stop line last.
    expect(message.text).toBe(
      "Example Gym: Hi Noah, thanks for getting in touch. Reply STOP to stop",
    );
    expect(message.idempotencyKey).toMatch(/^follow_up:txm_/);
    expect(await texts(p.id)).toEqual([
      {
        body: message.text,
        status: "sent",
        source: "follow_up",
        source_label: "Enquiries: New",
      },
    ]);
    // It cannot go twice.
    expect(
      (await refusal(invoke("followUp.send", { id }, context(member, { integrations })))).code,
    ).toBe("conflict");
  });

  it("only the text that answers the enquiry goes without a yes", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW, TEXT_2D]);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    expect(await run(later(1))).toMatchObject({ sent: 1 });
    expect(await run(later(2881))).toMatchObject({ sent: 0, notSent: 1 });
    expect(handed).toHaveLength(1);
    const notSent = await invoke("followUp.list", { tab: "not_sent", group: g }, context(member));
    expect(notSent.items).toMatchObject([
      { reason: "no_consent", why: "Not asked about offers by text" },
    ]);
    const sent = await invoke("followUp.list", { tab: "sent", group: g }, context(member));
    expect(sent.items).toHaveLength(1);
  });

  it("with a yes the later text goes; a no is listed as said no", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_2D]);
    const yes = await person();
    const no = await person();
    await sayYes(yes.id);
    await sayYes(no.id, "no");
    const gYes = group();
    const gNo = group();
    await start(key, gYes, yes.id);
    await start(key, gNo, no.id);
    expect(await run(later(2881))).toMatchObject({ sent: 1, notSent: 1 });
    expect((await texts(yes.id)).map((t) => t.body)).toEqual([
      "Example Gym: Still keen to come in, Noah? Reply STOP to stop",
    ]);
    expect(await texts(no.id)).toEqual([]);
    const listed = await invoke("followUp.list", { tab: "not_sent", group: gNo }, context(member));
    expect(listed.items).toMatchObject([{ reason: "said_no", why: "Said no to offers by text" }]);
  });

  it("a no ends what is lined up at once, but for texts about their own matter, and says where from", async () => {
    await sendOnOwn(false);
    const offers = await plan([TEXT_NOW, TASK_DAY, TEXT_2D]);
    const theirs = `pipelines.step:${unique("s")}`;
    await invoke(
      "followUp.plan.save",
      { key: theirs, items: [TEXT_2D], stopOnReply: true, marketing: false },
      context(admin),
    );
    const p = await person();
    await sayYes(p.id);
    const gOffers = group();
    const gTheirs = group();
    await start(offers, gOffers, p.id, MIDDAY, "Service due", false);
    await start(theirs, gTheirs, p.id, MIDDAY, "Quote sent", true);
    await run(later(1));
    expect(await rows(gOffers)).toMatchObject([
      { item_id: "hello", status: "held" },
      { item_id: "call", status: "due" },
      { item_id: "nudge", status: "due" },
    ]);
    await sayYes(p.id, "no");
    // Nothing had to come round for it: the texts are out of the queue, the staff task is not.
    expect(await rows(gOffers)).toMatchObject([
      { item_id: "hello", status: "not_sent", reason: "said_no" },
      { item_id: "call", status: "due" },
      { item_id: "nudge", status: "not_sent", reason: "said_no" },
    ]);
    expect(await rows(gTheirs)).toMatchObject([{ status: "due" }]);
    const listed = await invoke(
      "followUp.list",
      { tab: "not_sent", group: gOffers },
      context(member),
    );
    expect(listed.items).toHaveLength(2);
    for (const item of listed.items) {
      expect(item).toMatchObject({ reason: "said_no", from: `Asked by ${member.name}` });
    }
  });

  it("what did not go because nobody had asked goes on a yes, one a card", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_2D, { ...TEXT_2D, id: "nudge2", after: 4320 }]);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    expect(await run(later(2881))).toMatchObject({ notSent: 1 });
    expect(await run(later(4321))).toMatchObject({ notSent: 1 });
    expect((await rows(g)).map((r) => r.reason)).toEqual(["no_consent", "no_consent"]);
    await sayYes(p.id);
    const now = new Date().toISOString();
    expect((await rows(g)).map((r) => r.status).sort()).toEqual(["due", "not_sent"]);
    // Midday, whatever the time is while the test runs.
    const noon = `${new Date(Date.parse(now) + 86_400_000).toISOString().slice(0, 10)}T02:00:00.000Z`;
    expect(await run(noon)).toMatchObject({ sent: 1 });
    expect(await texts(p.id)).toHaveLength(1);
    // Once: a second yes finds nothing left to send.
    await sayYes(p.id, "no");
    await sayYes(p.id);
    expect((await rows(g)).filter((r) => r.status === "due")).toHaveLength(0);
  });

  it("a yes sends nothing for a card that moved on, ended or stopped on a reply", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_2D]);
    const other = `pipelines.step:${unique("empty")}`;
    const left = [
      async (g: string, id: string) => {
        await start(other, g, id, later(2900), "Booked");
      },
      async (g: string) => {
        await invoke("followUp.stop", { group: g, detail: "Booked" }, asPack());
      },
      async (_g: string, id: string) => {
        await followUpsOnReply(db, id, null, later(2900));
      },
    ];
    for (const leave of left) {
      const p = await person();
      const g = group();
      await start(key, g, p.id);
      await run(later(2881));
      await leave(g, p.id);
      await sayYes(p.id);
      expect(await rows(g)).toMatchObject([{ status: "not_sent", reason: "no_consent" }]);
    }
  });

  it("a card's new round stops what its earlier round had lined up, and a yes sends one", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_2D]);
    for (const asked of [true, false]) {
      const p = await person();
      if (asked) await sayYes(p.id);
      const card = { object: "pipelines.card", id: unique("card") };
      const [first, second] = [`pipelines.card:${card.id}:1`, `pipelines.card:${card.id}:2`];
      const from = (group: string, at: string) =>
        invoke(
          "followUp.start",
          { plan: key, group, personId: p.id, label: "New", record: card },
          { ...asPack(), clock: () => new Date(at) },
        );
      await from(first, later(0));
      if (!asked) await run(later(2881));
      await from(second, later(2900));
      if (asked) {
        expect(await rows(first)).toMatchObject([{ status: "not_sent", reason: "moved" }]);
        expect(await run(later(2900 + 2881))).toMatchObject({ sent: 1 });
      } else {
        await run(later(2900 + 2881));
        await sayYes(p.id);
        expect(await rows(first)).toMatchObject([{ status: "not_sent" }]);
        expect(await rows(second)).toMatchObject([{ status: "due" }]);
      }
    }
  });

  it("a step a person marked as not marketing sends its later texts without a yes, never past a STOP", async () => {
    await sendOnOwn(true);
    const key = `pipelines.step:${unique("s")}`;
    // Marketing unless a person says otherwise, and the mark is kept when a save leaves it out.
    expect(
      await invoke("followUp.plan.save", { key, items: [TEXT_2D] }, context(admin)),
    ).toMatchObject({ marketing: true });
    await invoke("followUp.plan.save", { key, items: [TEXT_2D], marketing: false }, context(admin));
    expect(
      await invoke("followUp.plan.save", { key, items: [TEXT_2D] }, context(admin)),
    ).toMatchObject({ marketing: false });
    expect(await invoke("followUp.plan.get", { key }, context(member))).toMatchObject({
      marketing: false,
    });
    const asked = await person();
    const saidNo = await person();
    await sayYes(saidNo.id, "no");
    const number = mobile();
    const stopped = await person(number);
    await applyTextEvent(db.query, {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: "stop",
      body: "STOP",
      at: MIDDAY,
    });
    const groups = [group(), group(), group()];
    await start(key, groups[0] as string, asked.id);
    await start(key, groups[1] as string, saidNo.id);
    await start(key, groups[2] as string, stopped.id);
    await run(later(2881));
    // Not asked, and a no to offers: the text is about their own matter, so it goes.
    expect(await texts(asked.id)).toHaveLength(1);
    expect(await texts(saidNo.id)).toHaveLength(1);
    expect((await texts(stopped.id)).filter((t) => t.source === "follow_up")).toEqual([]);
    expect(
      (await invoke("followUp.list", { tab: "not_sent", group: groups[2] }, context(member)))
        .items[0]?.why,
    ).toBe("Asked for no texts");
  });

  it("a person with no mobile, and one who replied STOP, are listed with why", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const none = await person(null);
    const number = mobile();
    const stopped = await person(number);
    const gNone = group();
    const gStopped = group();
    await start(key, gNone, none.id);
    await applyTextEvent(db.query, {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: "stop",
      body: "STOP",
      at: MIDDAY,
    });
    await start(key, gStopped, stopped.id, later(1));
    expect(await run(later(2))).toMatchObject({ sent: 0, notSent: 2 });
    expect(handed).toEqual([]);
    const why = async (g: string) =>
      (await invoke("followUp.list", { tab: "not_sent", group: g }, context(member))).items[0]?.why;
    expect(await why(gNone)).toBe("No mobile number");
    expect(await why(gStopped)).toBe("Asked for no texts");
  });

  it("waits for quiet hours to end", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const p = await person();
    const g = group();
    await start(key, g, p.id, NIGHT);
    expect(await run(later(1, NIGHT))).toMatchObject({ waiting: 1, sent: 0 });
    expect(await run(later(60, NIGHT))).toMatchObject({ waiting: 0, sent: 0 });
    expect(await run(later(1, MORNING))).toMatchObject({ sent: 1 });
  });
});

describe("the limit shared with campaigns", () => {
  const went = (personId: string, source: "follow_up" | "campaign" | "staff", at: string) =>
    recordSentText(db.query, {
      personId,
      body: "Earlier",
      source,
      ...(source === "staff" ? { authorUserId: member.id } : {}),
      status: "sent",
      segments: 1,
      numberHash: "hash",
      externalKey: unique("k"),
      occurredAt: at,
    });

  it("is one a day and three a week across both; a staff member's text is not counted", async () => {
    const p = await person();
    expect(await outreachRoom(db.query, p.id, MIDDAY, 3)).toEqual({ ok: true });
    await went(p.id, "staff", later(-60));
    expect(await outreachRoom(db.query, p.id, MIDDAY, 3)).toEqual({ ok: true });
    await went(p.id, "campaign", later(-60));
    // One today: the next may go a day after it.
    expect(await outreachRoom(db.query, p.id, MIDDAY, 3)).toEqual({
      ok: false,
      until: later(-60 + 1440),
      why: "day",
    });
    await went(p.id, "follow_up", later(-3 * 1440));
    await went(p.id, "follow_up", later(-5 * 1440));
    // Three in the week: room when the oldest is a week old.
    expect(await outreachRoom(db.query, p.id, later(1440), 3)).toEqual({
      ok: false,
      until: later(2 * 1440),
      why: "week",
    });
    expect(await outreachRoom(db.query, p.id, later(2 * 1440 + 1), 3)).toEqual({ ok: true });
    // A business that lowered it to one a week.
    expect(await outreachRoom(db.query, p.id, later(2 * 1440 + 1), 1)).toMatchObject({
      ok: false,
      why: "week",
    });
  });

  it("makes a follow-up wait for the next free day, never drops it", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const p = await person();
    await went(p.id, "campaign", later(-30));
    const g = group();
    await start(key, g, p.id);
    expect(await run(later(1))).toMatchObject({ waiting: 1, sent: 0 });
    expect(handed).toEqual([]);
    const coming = await invoke("followUp.list", { tab: "coming", group: g }, context(member));
    expect(coming.items[0]?.waitUntil).toBe(later(-30 + 1440));
    expect(await run(later(-29 + 1440))).toMatchObject({ sent: 1 });
  });

  it("can be lowered by a human admin and never raised past three", async () => {
    expect(
      await invoke("followUp.settings.update", { weekLimit: 1 }, context(admin)),
    ).toMatchObject({ weekLimit: 1, sendOnOwn: false, termsCount: false });
    expect(
      (await refusal(invokeByName("followUp.settings.update", { weekLimit: 4 }, context(admin))))
        .code,
    ).toBe("invalid_input");
    for (const ctx of [context(member), context(admin, { actor: "assistant" }), asPack()]) {
      expect(
        (await refusal(invoke("followUp.settings.update", { sendOnOwn: true }, ctx))).code,
      ).toBe("forbidden");
    }
    expect(await invoke("followUp.settings.get", {}, context(viewer))).toMatchObject({
      sendOnOwn: false,
    });
  });
});

describe("a reply", () => {
  it("stops the rest where the step says so, and gives the card's owner a task", async () => {
    const stops = await plan([TEXT_NOW, TASK_DAY, TEXT_2D], true);
    const keeps = await plan([TASK_DAY], false);
    const p = await person();
    const gStops = group();
    const gKeeps = group();
    await start(stops, gStops, p.id);
    await start(keeps, gKeeps, p.id);
    expect(await followUpsOnReply(db, p.id, null, later(30))).toEqual({ stopped: 3, tasks: 1 });
    expect((await rows(gStops)).map((r) => r.reason)).toEqual(["replied", "replied", "replied"]);
    expect((await rows(gKeeps)).map((r) => r.status)).toEqual(["due"]);
    const listed = await invoke(
      "followUp.list",
      { tab: "not_sent", group: gStops },
      context(member),
    );
    expect(listed.items[0]?.why).toBe("Noah replied first");
    const task = await rawSql.first<{ title: string; assignee_id: string }>(
      "SELECT t.title, t.assignee_id FROM core_task t JOIN core_task_links l ON l.task_id = t.id WHERE l.record_id = ? AND t.title LIKE '%replied%'",
      p.id,
    );
    expect(task).toEqual({ title: "Noah replied: answer them", assignee_id: member.id });
    const board = await invoke(
      "followUp.forGroups",
      { groups: [gStops, gKeeps], people: [p.id] },
      context(member),
    );
    expect(board.groups.find((x) => x.group === gStops)).toMatchObject({
      replied: true,
      next: null,
      coming: 0,
    });
    expect(board.groups.find((x) => x.group === gKeeps)).toMatchObject({
      replied: false,
      coming: 1,
      next: { kind: "task", held: false },
    });
  });

  it("is told to follow-ups when the gatekeeper's event is applied, once", async () => {
    const key = await plan([TEXT_2D]);
    const number = mobile();
    const p = await person(number);
    const g = group();
    await start(key, g, p.id);
    const event = {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: null,
      body: "Yes please, Thursday?",
      at: later(5),
    };
    const told: string[] = [];
    const onReply = async (personId: string, keyword: "stop" | "start" | "help" | null) => {
      told.push(personId);
      await followUpsOnReply(db, personId, keyword, later(5));
    };
    await applyTextEvent(db.query, event, later(5), onReply);
    await applyTextEvent(db.query, event, later(6), onReply);
    expect(told).toEqual([p.id]);
    expect((await rows(g)).map((r) => r.reason)).toEqual(["replied"]);
    const board = await invoke(
      "followUp.forGroups",
      { groups: [g], people: [p.id] },
      context(member),
    );
    expect(board.people).toMatchObject([{ personId: p.id, lastStaffTextAt: null }]);
    expect(board.people[0]?.lastReplyAt).toBeTruthy();
  });

  it("a STOP stops every text still lined up, whatever the step says", async () => {
    const key = await plan([TASK_DAY, TEXT_2D], false);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    expect(await followUpsOnReply(db, p.id, "stop", later(5))).toEqual({ stopped: 1, tasks: 0 });
    expect(await rows(g)).toEqual([
      { item_id: "call", status: "due", reason: null, answers: 0 },
      { item_id: "nudge", status: "not_sent", reason: "stopped_texts", answers: 0 },
    ]);
  });
});

describe("staff", () => {
  it("skip one and stop a card's, each listed with who did it", async () => {
    const key = await plan();
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    const coming = await invoke("followUp.list", { tab: "coming", group: g }, context(member));
    expect(coming.items.map((item) => item.kind)).toEqual(["text", "task", "text"]);
    await invoke("followUp.skip", { id: coming.items[0]?.id as string }, context(member));
    expect(
      (
        await refusal(
          invoke("followUp.skip", { id: coming.items[0]?.id as string }, context(member)),
        )
      ).code,
    ).toBe("conflict");
    expect(await invoke("followUp.stopGroup", { group: g }, context(member))).toEqual({
      stopped: 2,
    });
    const listed = await invoke("followUp.list", { tab: "not_sent", group: g }, context(member));
    expect(listed.items.map((item) => item.why).sort()).toEqual([
      "Skipped by member",
      "Stopped by member",
      "Stopped by member",
    ]);
    // A viewer and an AI caller change nothing.
    expect((await refusal(invoke("followUp.stopGroup", { group: g }, context(viewer)))).code).toBe(
      "forbidden",
    );
    expect(
      (await refusal(invoke("followUp.stopGroup", { group: g }, context(admin, { actor: "mcp" }))))
        .code,
    ).toBe("forbidden");
  });

  it("read what the person will get, in a text and a task, with what is missing by name", async () => {
    const ask = { ...TEXT_2D, words: "{first name}, it's {my first name}: {booking link}" };
    const key = await plan([TEXT_NOW, TASK_DAY, ask]);
    const g = group();
    await start(key, g, (await person(mobile(), "Ella")).id);
    const words = async () =>
      (await invoke("followUp.list", { group: g }, context(viewer))).items.map((i) => i.words);
    expect(await words()).toEqual([
      "Hi Ella, thanks for getting in touch.",
      "Follow up with Ella",
      "Ella, it's member: [missing: booking link]",
    ]);
    await invoke("followUp.stopGroup", { group: g }, context(member));
  });

  it("read what went once it has gone, never today's details in its place", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW, TASK_DAY]);
    const p = await person(mobile(), "Ella");
    const g = group();
    await start(key, g, p.id);
    await run(later(1));
    await run(later(1441));
    await invoke("person.update", { id: p.id, givenName: "Nell" }, context(member));
    const words = async (who: ActingUser) =>
      (await invoke("followUp.list", { tab: "sent", group: g }, context(who))).items
        .map((i) => i.words)
        .sort();
    expect(await words(member)).toEqual([
      "Example Gym: Hi Ella, thanks for getting in touch. Reply STOP to stop",
      "Follow up with Ella",
    ]);
    // A viewer reads no texts: the words as written, each detail by its name.
    expect(await words(viewer)).toEqual([
      "Follow up with Ella",
      "Hi [first name], thanks for getting in touch.",
    ]);
  });

  it("fills nothing from a person the reader may not read", async () => {
    const [own, other] = [await person(null, "Ella"), await person(null, "Noah")];
    const reader = {
      db: db.query,
      principal: { kind: "customer" as const, customerId: "cus_ella", personId: own.id },
    };
    const ask = (personId: string) => ({ personId, words: "Hi {first name}", ownerId: null });
    expect((await fillFollowUps(reader, [ask(own.id), ask(other.id)])).map((f) => f.text)).toEqual([
      "Hi Ella",
      "Hi [missing: first name]",
    ]);
  });

  it("see a text as a person would get it before saving it", async () => {
    const p = await person();
    expect(
      await invoke(
        "followUp.preview",
        { words: "Hi {first name}, it's {my first name}.", personId: p.id },
        context(member),
      ),
    ).toEqual({
      text: "Example Gym: Hi Noah, it's member. Reply STOP to stop",
      segments: 1,
      tooLong: false,
      missing: [],
    });
  });

  it("give the page where a customer books once the business has set one", async () => {
    const p = await person();
    const words = "Hi {first name}, book a time here: {booking link}";
    const preview = () => invoke("followUp.preview", { words, personId: p.id }, context(member));
    const offered = async () =>
      (await invoke("text.saved.list", {}, context(member))).details.map((d) => d.key);
    expect((await preview()).missing).toEqual(["booking link"]);
    expect(await offered()).not.toContain("booking link");
    await invoke(
      "routineMail.settings.update",
      { siteOrigin: "https://www.example.com", bookingPage: "/book" },
      context(admin),
    );
    try {
      expect(await preview()).toMatchObject({
        text: "Example Gym: Hi Noah, book a time here: www.example.com/book Reply STOP to stop",
        missing: [],
      });
      expect(await offered()).toContain("booking link");
    } finally {
      await invoke(
        "routineMail.settings.update",
        { siteOrigin: null, bookingPage: null },
        context(admin),
      );
    }
  });
});

describe("offers by text", () => {
  const LINE = "By joining you agree to get offers by text.";
  const terms = (on: boolean) =>
    invoke(
      "followUp.settings.update",
      on ? { termsCount: true, termsLine: LINE } : { termsCount: false },
      context(admin),
    );
  const accept = async (personId: string) => {
    const settings = await invoke("followUp.settings.get", {}, context(admin));
    const statement = await recordFromTerms(db.query, {
      personId,
      at: MIDDAY,
      termsCount: settings.termsCount,
      line: settings.termsLine,
    });
    if (statement) await statement.execute();
    return Boolean(statement);
  };
  const offers = async (personId: string) =>
    (await invoke("contact.offers", { personIds: [personId], stops: true }, context(member)))
      .items[0];

  it("accepted terms count only when the business says so, with its line", async () => {
    expect(
      await refusal(invoke("followUp.settings.update", { termsCount: true }, context(admin))),
    ).toMatchObject({ code: "invalid_input" });
    const p = await person();
    expect(await accept(p.id)).toBe(false);
    expect(await offers(p.id)).toMatchObject({ answer: null, from: null, stopped: false });
    await terms(true);
    expect(await accept(p.id)).toBe(true);
    expect(await offers(p.id)).toMatchObject({
      answer: "yes",
      how: "terms",
      from: "Accepted terms",
      wording: LINE,
    });
    await terms(false);
  });

  it("a no always beats the terms, and a yes the person gave stands", async () => {
    await terms(true);
    const no = await person();
    const yes = await person();
    await sayYes(no.id, "no");
    await sayYes(yes.id);
    expect(await accept(no.id)).toBe(false);
    expect(await accept(yes.id)).toBe(false);
    expect(await offers(no.id)).toMatchObject({ answer: "no", how: "staff_on_request" });
    expect(await offers(yes.id)).toMatchObject({ answer: "yes", how: "staff_on_request" });
    expect((await offers(yes.id))?.from).toMatch(/^Asked by /);
    await terms(false);
  });

  it("a yes from terms sends a later text only while the setting is on", async () => {
    await sendOnOwn(true);
    await terms(true);
    const key = await plan([TEXT_2D]);
    const p = await person();
    expect(await accept(p.id)).toBe(true);
    await terms(false);
    const off = group();
    await start(key, off, p.id);
    expect(await run(later(2881))).toMatchObject({ sent: 0, notSent: 1 });
    expect(
      (await invoke("followUp.list", { tab: "not_sent", group: off }, context(member))).items,
    ).toMatchObject([{ reason: "no_consent" }]);
    await terms(true);
    const on = group();
    await start(key, on, p.id, later(3000));
    expect(await run(later(3000 + 2881))).toMatchObject({ sent: 1 });
    await terms(false);
  });

  it("a no ends the wait for a yes, and a yes given stands over one from terms", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_2D]);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    await run(later(2881));
    await sayYes(p.id, "no");
    await sayYes(p.id);
    expect(await rows(g)).toMatchObject([{ status: "not_sent", reason: "no_consent" }]);

    await terms(true);
    const t = await person();
    expect(await accept(t.id)).toBe(true);
    await terms(false);
    const waiting = group();
    await start(key, waiting, t.id);
    await run(later(2881));
    expect(await rows(waiting)).toMatchObject([{ reason: "no_consent" }]);
    await sayYes(t.id);
    expect(await offers(t.id)).toMatchObject({ answer: "yes", how: "staff_on_request" });
    expect(await rows(waiting)).toMatchObject([{ status: "due" }]);
  });

  it("is read by people only, and never across two businesses", async () => {
    const p = await person();
    await sayYes(p.id);
    expect(
      await refusal(
        invoke(
          "contact.offers",
          { personIds: [p.id] },
          context(member, { actor: "assistant", origin: { surface: "assistant" } }),
        ),
      ),
    ).toBeTruthy();
    const otherAdmin = await otherClient();
    await asOtherClient(async () => {
      const theirs = await invoke(
        "contact.offers",
        { personIds: [p.id] },
        {
          actor: "human" as const,
          user: otherAdmin,
          origin: { surface: "ui" as const },
          db: otherDb,
        },
      );
      expect(theirs.items).toEqual([]);
    });
  });
});

describe("the text that needs no yes", () => {
  it("goes only for an enquiry the person made: a card made any other way needs a yes", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const asked = await person();
    const onFile = await person();
    const gAsked = group();
    const gOnFile = group();
    await start(key, gAsked, asked.id);
    await start(key, gOnFile, onFile.id, MIDDAY, "New", false);
    expect(await run(later(1))).toMatchObject({ sent: 1, notSent: 1 });
    expect(await texts(asked.id)).toHaveLength(1);
    expect(await texts(onFile.id)).toEqual([]);
    expect(await rows(gOnFile)).toMatchObject([{ status: "not_sent", reason: "no_consent" }]);
  });

  it("is a person's word: a tool an AI or an MCP client called lines up no such text", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    for (const actor of ["assistant", "mcp"]) {
      const p = await person();
      const g = group();
      await invoke(
        "followUp.start",
        { plan: key, group: g, personId: p.id, label: "New", enquiry: true },
        { ...asPack("pipelines", actor), clock: () => new Date(MIDDAY) },
      );
      expect(await rows(g)).toMatchObject([{ answers: 0 }]);
    }
    // With no yes, neither goes.
    expect(await run(later(1))).toMatchObject({ sent: 0, notSent: 2 });
    expect(handed).toEqual([]);
  });

  it("never goes to a person who said no, whoever made the card", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const no = await person();
    await sayYes(no.id, "no");
    const gEnquiry = group();
    const gSignal = group();
    await start(key, gEnquiry, no.id);
    await start(key, gSignal, no.id, MIDDAY, "Membership ended", false);
    expect(await run(later(1))).toMatchObject({ sent: 0, notSent: 2 });
    expect(await texts(no.id)).toEqual([]);
    expect(handed).toEqual([]);
    expect(await rows(gEnquiry)).toMatchObject([{ status: "not_sent", reason: "said_no" }]);
    expect(await rows(gSignal)).toMatchObject([{ status: "not_sent", reason: "said_no" }]);
  });

  it("never goes to a child", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const parent = await person();
    const child = await person(mobile(), "Kirra");
    await invoke(
      "person.link.add",
      { guardianId: parent.id, dependantId: child.id },
      context(admin),
    );
    const g = group();
    await start(key, g, child.id);
    expect(await run(later(1))).toMatchObject({ sent: 0, notSent: 1 });
    expect(await rows(g)).toMatchObject([{ status: "not_sent", reason: "child" }]);
  });

  it("a yes sends the first text of a card made by something else", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const p = await person();
    await sayYes(p.id);
    const g = group();
    await start(key, g, p.id, MIDDAY, "New", false);
    expect(await run(later(1))).toMatchObject({ sent: 1 });
  });
});

describe("a step switched back to offers", () => {
  it("makes the texts already lined up need a yes again", async () => {
    await sendOnOwn(true);
    const key = `pipelines.step:${unique("s")}`;
    await invoke("followUp.plan.save", { key, items: [TEXT_2D], marketing: false }, context(admin));
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    expect(await rows(g)).toMatchObject([{ answers: 1 }]);
    await invoke("followUp.plan.save", { key, items: [TEXT_2D], marketing: true }, context(admin));
    expect(await rows(g)).toMatchObject([{ answers: 0 }]);
    expect(await run(later(2881))).toMatchObject({ sent: 0, notSent: 1 });
    expect(await texts(p.id)).toEqual([]);
    expect(await rows(g)).toMatchObject([{ status: "not_sent", reason: "no_consent" }]);
  });
});

describe("a card that was deleted", () => {
  it("has everything lined up for it stopped, every round, by its pack only", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_2D]);
    const p = await person();
    await sayYes(p.id);
    const card = unique("crd");
    const record = { object: "pipelines.card", id: card };
    const first = `pipelines.card:${card}:1`;
    const second = `pipelines.card:${card}:2`;
    for (const g of [first, second]) {
      await invoke(
        "followUp.start",
        { plan: key, group: g, personId: p.id, label: "New", record },
        { ...asPack(), clock: () => new Date(MIDDAY) },
      );
    }
    expect(
      (await refusal(invoke("followUp.stop", { record, detail: "Card deleted" }, asPack("deals"))))
        .code,
    ).toBe("forbidden");
    expect(await invoke("followUp.stop", { record, detail: "Card deleted" }, asPack())).toEqual({
      stopped: 1,
    });
    expect(await run(later(2881))).toMatchObject({ sent: 0 });
    expect(await texts(p.id)).toEqual([]);
    // The first round's stopped when the second began.
    expect(await rows(first)).toMatchObject([{ status: "not_sent", reason: "moved" }]);
    expect(await rows(second)).toMatchObject([{ status: "not_sent", reason: "ended" }]);
  });
});

describe("a person in the Trash", () => {
  it("gets no follow-up text, even one that needs no yes", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW, TEXT_2D]);
    const p = await person();
    await sayYes(p.id);
    const g = group();
    await start(key, g, p.id);
    expect(await run(later(1))).toMatchObject({ sent: 1 });
    await invoke("person.delete", { id: p.id }, context(admin));
    expect(await run(later(2881))).toMatchObject({ sent: 0, notSent: 1 });
    expect(await texts(p.id)).toHaveLength(1);
    expect(handed).toHaveLength(1);
    const after = await rows(g);
    expect(after[1]).toMatchObject({ status: "not_sent", reason: "failed" });
  });
});

describe("a host that stopped mid-send", () => {
  it("leaves nothing sending for ever: the follow-up and its text are settled as not confirmed", async () => {
    await sendOnOwn(true);
    const key = await plan([TEXT_NOW]);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    // As a host that stopped after claiming the row and writing the text left them.
    await rawSql.run(
      "UPDATE core_follow_up SET status = 'sending', updated_at = ? WHERE group_key = ?",
      MIDDAY,
      g,
    );
    await rawSql.run(
      "INSERT INTO core_text_message (id, person_id, direction, body, source, status, segments, number_hash, external_key, occurred_at, created_at, updated_at) VALUES (?, ?, 'out', 'Hi', 'follow_up', 'sending', 1, 'h', ?, ?, ?, ?)",
      unique("txt"),
      p.id,
      unique("follow_up:"),
      MIDDAY,
      MIDDAY,
      MIDDAY,
    );
    await run(later(5));
    expect(await rows(g)).toMatchObject([{ status: "sending" }]);
    await run(later(15));
    expect(await rows(g)).toMatchObject([{ status: "not_sent", reason: "failed" }]);
    expect(await texts(p.id)).toMatchObject([{ status: "failed" }]);
    expect(handed).toEqual([]);
    // It no longer counts against the person's limit.
    expect(await outreachRoom(db.query, p.id, later(12), 3)).toEqual({ ok: true });
  });
});

describe("what a person answered", () => {
  it("is not read through follow-ups by an AI caller or MCP", async () => {
    const key = await plan([TEXT_NOW]);
    for (const actor of ["assistant", "mcp"] as const) {
      expect(
        (await refusal(invoke("followUp.list", { tab: "not_sent" }, context(admin, { actor }))))
          .code,
      ).toBe("forbidden");
      expect(
        (
          await refusal(
            invoke("followUp.preview", { words: TEXT_NOW.words }, context(admin, { actor })),
          )
        ).code,
      ).toBe("forbidden");
    }
    expect(key).toBeTruthy();
  });
});

describe("two businesses", () => {
  it("keep their steps' words, their follow-ups and their switch apart", async () => {
    const key = await plan([TEXT_NOW]);
    const p = await person();
    const g = group();
    await start(key, g, p.id);
    await sendOnOwn(true);
    const otherAdmin = await otherClient();
    const theirs = {
      actor: "human" as const,
      user: otherAdmin,
      origin: { surface: "ui" as const },
      db: otherDb,
    };
    await asOtherClient(async () => {
      expect((await invoke("followUp.plan.get", { key }, theirs)).items).toEqual([]);
      expect((await invoke("followUp.list", { tab: "coming" }, theirs)).items).toEqual([]);
      expect(await invoke("followUp.settings.get", {}, theirs)).toMatchObject({ sendOnOwn: false });
      expect(
        (await invoke("followUp.forGroups", { groups: [g], people: [p.id] }, theirs)).groups,
      ).toEqual([]);
      // Their minute settles nothing of ours.
      expect(await runFollowUpsDue({ db: otherDb, integrations }, later(5))).toMatchObject({
        sent: 0,
        held: 0,
      });
    });
    expect(handed).toEqual([]);
    expect(
      await otherRawSql.first<{ n: number }>("SELECT count(*)::int AS n FROM core_follow_up"),
    ).toEqual({ n: 0 });
    expect(await rows(g)).toMatchObject([{ status: "due" }]);
  });
});
