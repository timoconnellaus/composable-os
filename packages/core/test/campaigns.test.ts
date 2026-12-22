// Stage 103 step 7 (ADR 1370 decision 13): a campaign, against real Postgres, with a stand-in for
// the integration host that records what it was handed. No text is sent.
//   - the check says who a campaign's text would go to and why each other person is left out;
//   - only a person sends one: a viewer, an AI caller, an automation and a pack are refused;
//   - it goes only to people who said yes to offers by text, with the business's name first and
//     the stop line last, as a campaign in the person's history;
//   - a person who has had this week's texts is left out, and a campaign counts towards the limit
//     a follow-up asks;
//   - it is refused in quiet hours and nothing is written;
//   - a first batch goes at once and the minute's step sends the rest;
//   - a sent campaign lists who replied and who asked for no texts after it;
//   - a second business sees none of it.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  applyTextEvent,
  CAMPAIGN_FIRST_BATCH,
  type IntegrationRuntime,
  invoke,
  invokeByName,
  outreachRoom,
  recordSentText,
  runCampaignsDue,
} from "../src/index.ts";
import { db, rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";
import { asOtherClient, otherClient, otherDb } from "./other-client.ts";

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
/** 11 pm in Sydney the same day: quiet hours. */
const NIGHT = "2026-12-01T12:00:00.000Z";

let next = 0;
const mobile = () => `+614${String(40_000_000 + next++).padStart(8, "0")}`;

const WORDS = "Hi {first name}, free intro class this Saturday at 9 am. Reply YES for a place.";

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

const answer = (personId: string, value: "yes" | "no" = "yes") =>
  invoke(
    "person.contact.record",
    {
      personId,
      choices: [{ scope: "news_and_offers", channel: "text", value }],
      how: "staff_on_request",
      reason: "Asked at the desk",
      wording: "Want offers by text?",
    },
    context(member),
  );

/** A person who said yes to offers by text. */
async function keen(givenName = "Noah") {
  const p = await person(mobile(), givenName);
  await answer(p.id);
  return p;
}

const at = (time: string, user = member) =>
  context(user, { integrations, clock: () => new Date(time) });

const send = (people: string[], time = MIDDAY, leaveOut: string[] = []) =>
  invoke("campaign.send", { name: "Free intro class", words: WORDS, people, leaveOut }, at(time));

const texts = (personId: string) =>
  rawSql.all<{ body: string; source: string; source_label: string | null; source_ref: string }>(
    "SELECT body, source, source_label, source_ref FROM core_text_message WHERE person_id = ? ORDER BY occurred_at, seq",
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
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'text', 'org', ?, 'Texts', 'active', ?, ?, ?) ON CONFLICT DO NOTHING",
    "con_text_test",
    admin.id,
    JSON.stringify([{ key: "text://sender", pattern: "text://sender" }]),
    now,
    now,
  );
});

beforeEach(async () => {
  handed.length = 0;
  await invoke("followUp.settings.update", { weekLimit: 3 }, context(admin));
});

describe("the check before a campaign is sent", () => {
  it("says who it goes to, as what words, and why each other person is left out", async () => {
    const yes = await keen("Aroha");
    const notAsked = await person(mobile(), "Ben");
    const saidNo = await person(mobile(), "Grace");
    await answer(saidNo.id, "no");
    const noNumber = await person(null, "Dani");
    await answer(noNumber.id);
    const number = mobile();
    const stopped = await person(number, "Hannah");
    await answer(stopped.id);
    await applyTextEvent(db.query, {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: "stop",
      body: "STOP",
      at: MIDDAY,
    });
    const chosenOut = await keen("Kirra");
    const checked = await invoke(
      "campaign.check",
      {
        words: WORDS,
        people: [yes.id, notAsked.id, saidNo.id, noNumber.id, stopped.id, chosenOut.id],
        leaveOut: [chosenOut.id],
      },
      at(later(5)),
    );
    const by = new Map(checked.people.map((p) => [p.personId, p]));
    expect(by.get(yes.id)).toMatchObject({
      goes: true,
      why: null,
      text: "Example Gym: Hi Aroha, free intro class this Saturday at 9 am. Reply YES for a place. Reply STOP to stop",
    });
    expect(by.get(notAsked.id)).toMatchObject({
      goes: false,
      why: "Not asked about offers by text",
    });
    expect(by.get(saidNo.id)).toMatchObject({ goes: false, why: "Said no to offers by text" });
    expect(by.get(noNumber.id)).toMatchObject({ goes: false, why: "No mobile number" });
    expect(by.get(stopped.id)).toMatchObject({ goes: false, why: "Asked for no texts" });
    // Hannah's STOP a few minutes ago is the latest text with her.
    expect(by.get(stopped.id)?.recent).toBe("replied");
    expect(by.get(chosenOut.id)).toMatchObject({ goes: false, why: "You left them out" });
    expect(checked.goesTo).toBe(1);
    expect(checked.quietUntil).toBeNull();
    // Nothing was sent or kept.
    expect(handed).toEqual([]);
    expect((await invoke("campaign.list", {}, context(member))).items).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ name: "Free intro class" })]),
    );
  });

  it("leaves out a person who has had this week's texts, and says so", async () => {
    const p = await keen();
    for (const days of [1, 2, 3]) {
      await recordSentText(db.query, {
        personId: p.id,
        body: "Earlier",
        source: "follow_up",
        status: "sent",
        segments: 1,
        numberHash: "hash",
        externalKey: unique("k"),
        occurredAt: later(-days * 1440),
      });
    }
    const checked = await invoke("campaign.check", { words: WORDS, people: [p.id] }, at(MIDDAY));
    expect(checked.people[0]).toMatchObject({
      goes: false,
      reason: "over_limit",
      why: "Had this week's texts already",
      recent: "texted",
    });
  });
});

describe("sending a campaign", () => {
  it("is a person's: a viewer, an AI caller, an automation and a pack are refused", async () => {
    const p = await keen();
    const input = { name: "Free intro class", words: WORDS, people: [p.id] };
    expect(
      (await refusal(invoke("campaign.send", input, context(viewer, { integrations })))).code,
    ).toBe("forbidden");
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      expect(
        (await refusal(invoke("campaign.send", input, context(admin, { actor, integrations }))))
          .code,
      ).toBe("forbidden");
    }
    const asPack = context(admin, {
      actor: "extension",
      origin: { surface: "extension", extensionId: "pipelines" },
      extension: {
        id: "pipelines",
        permissions: {
          read: ["person"],
          write: [],
          operations: ["campaign.send"],
          modules: ["ops"],
        },
      },
      integrations,
    });
    expect((await refusal(invoke("campaign.send", input, asPack))).code).toBe("forbidden");
    expect(handed).toEqual([]);
    expect(await texts(p.id)).toEqual([]);
  });

  it("goes only to people who said yes, and is kept with who was left out and why", async () => {
    const yes = await keen("Aroha");
    const notAsked = await person(mobile(), "Ben");
    const chosenOut = await keen("Kirra");
    const sent = await send([yes.id, notAsked.id, chosenOut.id], MIDDAY, [chosenOut.id]);
    expect(sent).toMatchObject({ sent: 1, pending: 0, leftOut: 2, failed: 0 });
    expect(handed).toHaveLength(1);
    expect(await texts(yes.id)).toEqual([
      {
        body: "Example Gym: Hi Aroha, free intro class this Saturday at 9 am. Reply YES for a place. Reply STOP to stop",
        source: "campaign",
        source_label: "Free intro class",
        source_ref: sent.id,
      },
    ]);
    expect(await texts(notAsked.id)).toEqual([]);
    expect(await texts(chosenOut.id)).toEqual([]);
    const kept = await invoke("campaign.get", { id: sent.id }, context(viewer));
    expect(kept).toMatchObject({
      name: "Free intro class",
      words: WORDS,
      sentBy: member.name,
      sent: 1,
      leftOut: 2,
      replied: 0,
      stopped: 0,
    });
    const by = new Map(kept.people.map((p) => [p.personId, p]));
    expect(by.get(yes.id)).toMatchObject({ outcome: "sent", why: null });
    expect(by.get(notAsked.id)).toMatchObject({
      outcome: "left_out",
      why: "Not asked about offers by text",
    });
    expect(by.get(chosenOut.id)).toMatchObject({ outcome: "left_out", why: "You left them out" });
    // It counts towards the limit a follow-up asks: no second text from either today.
    expect(await outreachRoom(db.query, yes.id, later(60), 3)).toMatchObject({
      ok: false,
      why: "day",
    });
    // And a second campaign the same day leaves them out.
    const again = await send([yes.id], later(60));
    expect(again).toMatchObject({ sent: 0, leftOut: 1 });
    expect(handed).toHaveLength(1);
  });

  it("is refused in quiet hours, and nothing is written", async () => {
    const p = await keen();
    const before = (await invoke("campaign.list", {}, context(member))).items.length;
    const checked = await invoke("campaign.check", { words: WORDS, people: [p.id] }, at(NIGHT));
    expect(checked.quietUntil).toBeTruthy();
    const refused = await refusal(send([p.id], NIGHT));
    expect(refused.code).toBe("conflict");
    expect(refused.message).toBe("It is quiet hours for texts");
    expect(handed).toEqual([]);
    expect((await invoke("campaign.list", {}, context(member))).items).toHaveLength(before);
  });

  it("sends a first batch at once and the rest by the minute's step", async () => {
    const people: string[] = [];
    for (let i = 0; i < CAMPAIGN_FIRST_BATCH + 3; i += 1) people.push((await keen()).id);
    const sent = await send(people, later(3000));
    expect(sent).toMatchObject({ sent: CAMPAIGN_FIRST_BATCH, pending: 3, leftOut: 0 });
    expect(handed).toHaveLength(CAMPAIGN_FIRST_BATCH);
    expect(await runCampaignsDue({ db: db.query, integrations }, later(3001))).toEqual({
      sent: 3,
      leftOut: 0,
      failed: 0,
    });
    expect(handed).toHaveLength(CAMPAIGN_FIRST_BATCH + 3);
    // A quiet minute sends nothing more.
    expect(await runCampaignsDue({ db: db.query, integrations }, later(3002))).toEqual({
      sent: 0,
      leftOut: 0,
      failed: 0,
    });
    const listed = (await invoke("campaign.list", {}, context(member))).items.find(
      (c) => c.id === sent.id,
    );
    expect(listed).toMatchObject({ sent: CAMPAIGN_FIRST_BATCH + 3, pending: 0 });
  });

  it("lists who replied and who asked for no texts after it", async () => {
    const replier = mobile();
    const stopper = mobile();
    const a = await person(replier, "Aroha");
    const b = await person(stopper, "Ben");
    const c = await keen("Kirra");
    await answer(a.id);
    await answer(b.id);
    const sent = await send([a.id, b.id, c.id], later(6000));
    expect(sent.sent).toBe(3);
    for (const [from, keyword, body] of [
      [replier, null, "YES please"],
      [stopper, "stop", "STOP"],
    ] as const) {
      await applyTextEvent(db.query, {
        kind: "reply",
        eventId: unique("evt"),
        provider: "fake",
        from,
        ...(keyword ? { keyword } : {}),
        body,
        at: later(6010),
      });
    }
    const kept = await invoke("campaign.get", { id: sent.id }, context(member));
    expect(kept).toMatchObject({ sent: 3, replied: 1, stopped: 1 });
    expect(kept.people.find((p) => p.personId === a.id)?.replied).toBe(true);
    expect(kept.people.find((p) => p.personId === c.id)?.replied).toBe(false);
  });
});

describe("a person in the Trash", () => {
  it("is not named by the check and gets no campaign text", async () => {
    const stays = await keen("Aroha");
    const gone = await keen("Ben");
    await invoke("person.delete", { id: gone.id }, context(admin));
    const checked = await invoke(
      "campaign.check",
      { words: WORDS, people: [stays.id, gone.id] },
      at(MIDDAY),
    );
    expect(checked.people.map((p) => p.personId)).toEqual([stays.id]);
    const sent = await send([stays.id, gone.id]);
    expect(await texts(gone.id)).toEqual([]);
    expect(await texts(stays.id)).toHaveLength(1);
    const kept = await invoke("campaign.get", { id: sent.id }, at(MIDDAY));
    expect(kept.people.map((p) => p.personId)).toEqual([stays.id]);
  });

  it("is left out when they are moved there before their turn", async () => {
    const people = [];
    for (let i = 0; i < 27; i++) people.push(await keen(`P${i}`));
    const sent = await send(people.map((p) => p.id));
    const pending = await rawSql.all<{ person_id: string }>(
      "SELECT person_id FROM core_campaign_recipient WHERE campaign_id = ? AND outcome = 'pending'",
      sent.id,
    );
    expect(pending).toHaveLength(2);
    const gone = pending[0]?.person_id as string;
    await invoke("person.delete", { id: gone }, context(admin));
    await runCampaignsDue({ db: db.query, integrations }, later(1));
    expect(await texts(gone)).toEqual([]);
    const row = await rawSql.all<{ outcome: string; reason: string | null }>(
      "SELECT outcome, reason FROM core_campaign_recipient WHERE campaign_id = ? AND person_id = ?",
      sent.id,
      gone,
    );
    expect(row).toMatchObject([{ outcome: "failed", reason: "failed" }]);
  });
});

describe("the limit shared with follow-ups", () => {
  it("holds when two campaigns reach one person at the same moment", async () => {
    const p = await keen();
    const both = await Promise.all([send([p.id]), send([p.id])]);
    expect(both).toHaveLength(2);
    expect(await texts(p.id)).toHaveLength(1);
    expect(handed).toHaveLength(1);
  });
});

describe("a host that stopped mid-send", () => {
  it("settles a recipient left sending, so the campaign is not still going for ever", async () => {
    const p = await keen();
    const sent = await send([p.id]);
    // As a host that stopped after claiming the person and writing the text left them.
    await rawSql.run(
      "UPDATE core_campaign_recipient SET outcome = 'sending', text_id = NULL, settled_at = ? WHERE campaign_id = ?",
      MIDDAY,
      sent.id,
    );
    await rawSql.run(
      "UPDATE core_text_message SET status = 'sending', updated_at = ? WHERE person_id = ?",
      MIDDAY,
      p.id,
    );
    await runCampaignsDue({ db: db.query, integrations }, later(5));
    expect(
      await rawSql.all(
        "SELECT outcome FROM core_campaign_recipient WHERE campaign_id = ?",
        sent.id,
      ),
    ).toMatchObject([{ outcome: "sending" }]);
    await runCampaignsDue({ db: db.query, integrations }, later(11));
    const row = await rawSql.all<{ outcome: string; reason: string | null }>(
      "SELECT outcome, reason FROM core_campaign_recipient WHERE campaign_id = ?",
      sent.id,
    );
    expect(row).toMatchObject([{ outcome: "failed", reason: "failed" }]);
    expect(await outreachRoom(db.query, p.id, later(12), 3)).toEqual({ ok: true });
  });
});

describe("what a person answered", () => {
  it("is not read through a campaign by an AI caller or MCP", async () => {
    const p = await keen();
    const sent = await send([p.id]);
    for (const actor of ["assistant", "mcp"] as const) {
      const as = context(admin, { actor, integrations });
      expect(
        (await refusal(invoke("campaign.check", { words: WORDS, people: [p.id] }, as))).code,
      ).toBe("forbidden");
      expect((await refusal(invoke("campaign.get", { id: sent.id }, as))).code).toBe("forbidden");
    }
  });
});

describe("two businesses", () => {
  it("keep their campaigns apart", async () => {
    const p = await keen();
    const sent = await send([p.id], later(9000));
    const otherAdmin = await otherClient();
    const theirs = {
      actor: "human" as const,
      user: otherAdmin,
      origin: { surface: "ui" as const },
      db: otherDb,
    };
    await asOtherClient(async () => {
      expect((await invoke("campaign.list", {}, theirs)).items).toEqual([]);
      expect((await refusal(invoke("campaign.get", { id: sent.id }, theirs))).code).toBe(
        "not_found",
      );
      // Their check knows nobody of ours.
      expect(
        (await invoke("campaign.check", { words: WORDS, people: [p.id] }, theirs)).people,
      ).toEqual([]);
      expect(await runCampaignsDue({ db: otherDb.query, integrations }, later(9001))).toEqual({
        sent: 0,
        leftOut: 0,
        failed: 0,
      });
    });
  });
});
