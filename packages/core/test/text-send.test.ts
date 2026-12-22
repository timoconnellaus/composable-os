// Stage 98 step 2 (ADR 1320 decisions 10 to 12): a staff member's text to one person, against
// real Postgres, with a stand-in for the integration host that records what it was handed. No
// text is sent.
//   - a text that may go is handed to the text connection's `person-text` queue once, with no
//     business name and no STOP line, and is in the person's history as the staff member's;
//   - each refusal has its code and hands nothing over: no number, a number nobody stands
//     behind, STOP, texts turned off, too long, a detail with no value, quiet hours, the day's
//     limit, the month's limit, texts not set up (criterion 8);
//   - in quiet hours a text is scheduled and goes when they end, every check asked again; a
//     person who texted in the last hour may be answered at once (criterion 9);
//   - a viewer, a pack role and an AI caller send nothing (criterion 7).
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  applyTextEvent,
  fillText,
  type IntegrationRuntime,
  invoke,
  invokeByName,
  newId,
  STAFF_TEXTS_PER_DAY,
  sendScheduledTexts,
  sendStaffText,
} from "../src/index.ts";
import { SENDING_GIVE_UP_MINUTES } from "../src/texts/send.ts";
import { db, rawSql } from "./database.ts";
import { auditRows, context, createUser, refusal, unique } from "./helpers.ts";

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;

/** What the stand-in integration host was handed. */
const handed: { method: string; args: unknown[]; purpose: string; connectionId: string }[] = [];
let failWith: string | null = null;
const integrations = {
  callAsHost: async (input: {
    connectionId: string;
    method: string;
    args: unknown[];
    purpose: string;
  }) => {
    if (failWith) throw new Error(failWith);
    handed.push({
      method: input.method,
      args: input.args,
      purpose: input.purpose,
      connectionId: input.connectionId,
    });
    return { value: { status: "sent", segments: 1 }, pending: [], applied: [], failed: [] };
  },
} as unknown as IntegrationRuntime;

const ZONE = "Australia/Sydney";
/** Midday in Sydney on 1 December 2026: outside quiet hours. */
const MIDDAY = "2026-12-01T01:00:00.000Z";
/** 11 pm in Sydney the same day: quiet hours, which end at 7 am (20:00 UTC). */
const NIGHT = "2026-12-01T12:00:00.000Z";
const MORNING = "2026-12-01T20:00:00.000Z";

let next = 0;
const mobile = () => `+614${String(20_000_000 + next++).padStart(8, "0")}`;

const settings = (patch: Record<string, unknown>) =>
  invokeByName("routineMail.settings.update", patch, context(admin));

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  await settings({
    textCountries: ["AU"],
    textSegmentPriceMinor: 8,
    textLimitMinor: 100_000,
    quietZone: ZONE,
    senderName: "Example Gym",
  });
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

beforeEach(() => {
  handed.length = 0;
  failWith = null;
});

async function person(number: string | null, givenName = "Aroha") {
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

const send = (
  personId: string,
  words: string,
  now: string,
  when: "now" | "after_quiet_hours" = "now",
) =>
  sendStaffText(
    { db: db.query, integrations },
    { personId, user: { id: member.id, name: member.name }, words, when, now },
  );

const rows = (personId: string) =>
  rawSql.all<{ body: string; status: string; source: string; error: string | null }>(
    "SELECT body, status, source, error FROM core_text_message WHERE person_id = ? ORDER BY occurred_at, seq",
    personId,
  );

describe("a text that may go", () => {
  it("is handed over once, as typed, and is the staff member's in the history", async () => {
    const number = mobile();
    const p = await person(number);
    const result = await send(p.id, "Hi {first name}, 9 am Thursday works.", MIDDAY);
    expect(result.status).toBe("sent");
    expect(handed).toHaveLength(1);
    expect(handed[0]).toMatchObject({
      method: "sendPerson",
      purpose: "person-text",
      connectionId: "con_text_test",
    });
    const [message] = (handed[0]?.args ?? []) as [
      { to: string; text: string; idempotencyKey: string },
    ];
    expect(message.to).toBe(number);
    // No business name first, no STOP line last.
    expect(message.text).toBe("Hi Aroha, 9 am Thursday works.");
    expect(message.idempotencyKey).toMatch(/^staff:txm_/);
    expect(await rows(p.id)).toEqual([
      { body: "Hi Aroha, 9 am Thursday works.", status: "sent", source: "staff", error: null },
    ]);
  });

  it("curly quotes and long dashes are made plain, so they cost nothing", () => {
    const filled = fillText("It\u2019s on \u2014 see you", {});
    expect(filled.text).toBe("It's on - see you");
    expect(filled).toMatchObject({ segments: 1, perSegment: 160 });
    // An emoji makes a text hold 70 characters.
    expect(fillText("See you \u{1F4AA}", {})).toMatchObject({ segments: 1, perSegment: 70 });
  });

  it("a text the provider did not take is failed in the history, with why", async () => {
    const p = await person(mobile());
    failWith = "Refused: this number replied STOP, so it is not texted.";
    const result = await send(p.id, "Hello", MIDDAY);
    expect(result).toMatchObject({ status: "failed", error: "the number replied STOP" });
    expect(await rows(p.id)).toMatchObject([
      { status: "failed", error: "the number replied STOP" },
    ]);
  });

  it("a receipt marks a staff member's text delivered", async () => {
    const p = await person(mobile());
    const result = await send(p.id, "Hello", MIDDAY);
    if (result.status !== "sent") throw new Error("not sent");
    await applyTextEvent(db.query, {
      kind: "receipt",
      ref: `staff:${result.id}`,
      providerRef: "prov_9",
      status: "delivered",
      at: MIDDAY,
    });
    expect(await rows(p.id)).toMatchObject([{ status: "delivered" }]);
  });
});

describe("refusals: each has its code and hands nothing over", () => {
  const refusedWith = async (personId: string, words: string, now = MIDDAY) => {
    const result = await send(personId, words, now);
    if (result.status !== "refused") throw new Error(`not refused: ${result.status}`);
    expect(handed).toEqual([]);
    expect(await rows(personId)).toEqual([]);
    return result.refusal;
  };

  it("no_number: the person has no phone number", async () => {
    const p = await person(null);
    expect((await refusedWith(p.id, "Hello")).code).toBe("no_number");
  });

  it("not_textable: a landline", async () => {
    const p = await person("+61 2 9999 0000");
    expect((await refusedWith(p.id, "Hello")).code).toBe("not_textable");
  });

  it("stopped: the number replied STOP; START lets a text go again", async () => {
    const number = mobile();
    const p = await person(number);
    await applyTextEvent(db.query, {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: "stop",
      body: "STOP",
      at: MIDDAY,
    });
    const result = await send(p.id, "Are you still coming?", MIDDAY);
    expect(result).toMatchObject({ status: "refused", refusal: { code: "stopped" } });
    expect(handed).toEqual([]);
    await applyTextEvent(db.query, {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: "start",
      body: "START",
      at: MIDDAY,
    });
    expect((await send(p.id, "Welcome back", MIDDAY)).status).toBe("sent");
  });

  it("texts_off: the person turned follow-up texts off", async () => {
    const p = await person(mobile());
    await invokeByName(
      "person.contact.record",
      {
        personId: p.id,
        choices: [{ scope: "follow_up", channel: "text", value: "off" }],
        how: "staff_on_request",
        reason: "They asked at the desk",
      },
      context(admin),
    );
    expect((await refusedWith(p.id, "Hello")).code).toBe("texts_off");
  });

  it("too_long: three texts long is past the most, two", async () => {
    const p = await person(mobile());
    const refused = await refusedWith(p.id, "word ".repeat(70));
    expect(refused.code).toBe("too_long");
    expect(refused.detail).toMatch(/3 texts long; the most is 2/);
    // Two texts long goes.
    expect((await send(p.id, "word ".repeat(60), MIDDAY)).status).toBe("sent");
  });

  it("missing_detail: a detail with nothing to put in it", async () => {
    expect(fillText("Hi {first name}", {}).missing).toEqual(["first name"]);
    // A word in braces that is not a detail is left as typed.
    expect(fillText("Use code {SUMMER}", {})).toMatchObject({
      text: "Use code {SUMMER}",
      missing: [],
    });
    const p = await person(mobile());
    const result = await sendStaffText(
      { db: db.query, integrations },
      {
        personId: p.id,
        user: { id: member.id, name: null },
        words: "It is {my first name} from the gym",
        when: "now",
        now: MIDDAY,
      },
    );
    expect(result).toMatchObject({ status: "refused", refusal: { code: "missing_detail" } });
    expect(handed).toEqual([]);
  });

  it("quiet_hours: refused with the time it may go", async () => {
    const p = await person(mobile());
    const refused = await refusedWith(p.id, "Hello", NIGHT);
    expect(refused).toMatchObject({ code: "quiet_hours", sendAt: MORNING });
  });

  it("day_limit: a number has had the day's texts from staff", async () => {
    const number = mobile();
    const p = await person(number);
    for (let i = 0; i < STAFF_TEXTS_PER_DAY; i++) {
      expect((await send(p.id, `Text ${i}`, MIDDAY)).status).toBe("sent");
    }
    handed.length = 0;
    const result = await send(p.id, "One more", MIDDAY);
    expect(result).toMatchObject({ status: "refused", refusal: { code: "day_limit" } });
    expect(handed).toEqual([]);
  });

  it("month_limit: the month's spend limit is reached, and nothing is counted for a refusal", async () => {
    const p = await person(mobile());
    const before = await rawSql.first<{ estimated_minor: number }>(
      "SELECT estimated_minor FROM core_text_spend WHERE month = '2026-12'",
    );
    await settings({ textLimitMinor: Number(before?.estimated_minor ?? 0) + 8 });
    try {
      expect((await send(p.id, "The last one", MIDDAY)).status).toBe("sent");
      handed.length = 0;
      const result = await send(p.id, "Past the limit", MIDDAY);
      expect(result).toMatchObject({ status: "refused", refusal: { code: "month_limit" } });
      expect(handed).toEqual([]);
      const after = await rawSql.first<{ estimated_minor: number }>(
        "SELECT estimated_minor FROM core_text_spend WHERE month = '2026-12'",
      );
      expect(Number(after?.estimated_minor)).toBe(Number(before?.estimated_minor ?? 0) + 8);
    } finally {
      await settings({ textLimitMinor: 100_000 });
    }
  });

  it("not_set_up: no price for a text, or no integration host", async () => {
    const p = await person(mobile());
    const none = await sendStaffText(
      { db: db.query, integrations: undefined },
      { personId: p.id, user: member, words: "Hello", when: "now", now: MIDDAY },
    );
    expect(none).toMatchObject({ status: "refused", refusal: { code: "not_set_up" } });
    await settings({ textLimitMinor: 0 });
    try {
      expect((await refusedWith(p.id, "Hello")).code).toBe("not_set_up");
    } finally {
      await settings({ textLimitMinor: 100_000 });
    }
  });
});

describe("quiet hours", () => {
  it("a text is scheduled for their end and goes then, once", async () => {
    const number = mobile();
    const p = await person(number);
    const result = await send(p.id, "See you tomorrow", NIGHT, "after_quiet_hours");
    expect(result).toMatchObject({ status: "scheduled", sendAfter: MORNING });
    expect(handed).toEqual([]);
    expect(await rows(p.id)).toMatchObject([{ status: "scheduled" }]);
    // Before the end: nothing goes.
    const early = await sendScheduledTexts(
      { db: db.query, integrations },
      "2026-12-01T19:59:00.000Z",
    );
    expect(early.sent).toBe(0);
    expect(handed).toEqual([]);
    const due = await sendScheduledTexts({ db: db.query, integrations }, MORNING);
    expect(due.sent).toBeGreaterThanOrEqual(1);
    expect(handed.filter((h) => (h.args[0] as { to: string }).to === number)).toHaveLength(1);
    expect(await rows(p.id)).toMatchObject([{ status: "sent" }]);
    // The next minute sends nothing more.
    handed.length = 0;
    await sendScheduledTexts({ db: db.query, integrations }, "2026-12-01T20:01:00.000Z");
    expect(handed).toEqual([]);
  });

  it("a person who replied STOP overnight is not texted in the morning", async () => {
    const number = mobile();
    const p = await person(number);
    await send(p.id, "See you tomorrow", NIGHT, "after_quiet_hours");
    await applyTextEvent(db.query, {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: "stop",
      body: "Stop",
      at: "2026-12-01T13:00:00.000Z",
    });
    await sendScheduledTexts({ db: db.query, integrations }, MORNING);
    expect(handed.filter((h) => (h.args[0] as { to: string }).to === number)).toEqual([]);
    const all = await rows(p.id);
    expect(all.find((r) => r.source === "staff")).toMatchObject({
      status: "failed",
      error: "the number replied STOP",
    });
  });

  it("a person who texted in the last hour is answered at once; after an hour, not", async () => {
    const number = mobile();
    const p = await person(number);
    await applyTextEvent(db.query, {
      kind: "reply",
      eventId: unique("evt"),
      provider: "fake",
      from: number,
      keyword: null,
      body: "Is the gate code still 4410?",
      at: "2026-12-01T11:30:00.000Z",
    });
    expect((await send(p.id, "Yes, 4410.", NIGHT)).status).toBe("sent");
    const later = await send(p.id, "Anything else?", "2026-12-01T13:00:00.000Z");
    expect(later).toMatchObject({ status: "refused", refusal: { code: "quiet_hours" } });
  });
});

describe("text.send: who may send", () => {
  /** A zone where it is about midday now, so the real clock is outside quiet hours. */
  const middayZone = () => {
    const offset = 12 - new Date().getUTCHours();
    const hours = offset > 12 ? offset - 24 : offset < -11 ? offset + 24 : offset;
    return hours === 0 ? "Etc/GMT" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
  };

  beforeAll(async () => {
    await settings({ quietZone: middayZone() });
  });

  const call = (user: ActingUser, personId: string, extra: Record<string, unknown> = {}) =>
    invoke(
      "text.send",
      { personId, words: "Hi {first name}", when: "now" },
      context(user, { integrations, ...extra }),
    );

  it("a member sends, and gets the text back as the history shows it", async () => {
    const number = mobile();
    const p = await person(number, "Hemi");
    const sent = await call(member, p.id);
    expect(sent).toMatchObject({
      direction: "out",
      body: "Hi Hemi",
      source: "staff",
      status: "sent",
      author: { id: member.id },
    });
    expect(handed).toHaveLength(1);
    const read = await invoke("text.thread", { personId: p.id, limit: 100 }, context(member));
    expect(read.items.map((m) => m.body)).toEqual(["Hi Hemi"]);
    expect(read.writer).toMatchObject({ canText: true, refusal: null });
    expect(read.writer?.details.find((d) => d.key === "first name")?.value).toBe("Hemi");
  });

  it("a refusal is an error that names its code, and the thread says why the box is closed", async () => {
    const p = await person(null);
    const refused = await refusal(call(member, p.id));
    expect(refused.code).toBe("conflict");
    expect(refused.details).toMatchObject({ refusal: { code: "no_number" } });
    const read = await invoke("text.thread", { personId: p.id, limit: 100 }, context(member));
    expect(read.writer).toMatchObject({ canText: false, refusal: { code: "no_number" } });
  });

  it("a viewer, a pack role and an AI caller send nothing", async () => {
    const p = await person(mobile());
    expect((await refusal(call(viewer, p.id))).code).toBe("forbidden");
    const coach = await createUser("member");
    await rawSql.run(
      "UPDATE core_user SET pack_role = 'bookings.staffmember' WHERE id = ?",
      coach.id,
    );
    expect(await refusal(call(coach, p.id))).toMatchObject({
      code: "forbidden",
      details: { packRole: "bookings.staffmember" },
    });
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      const refused = await refusal(
        call(admin, p.id, {
          actor,
          origin:
            actor === "mcp"
              ? { surface: "mcp", sessionId: unique("s"), clientName: "Bot" }
              : actor === "assistant"
                ? { surface: "assistant" }
                : { surface: "automation", automationId: "aut_1", runId: newId("user") },
        }),
      );
      expect(refused.code, actor).toBe("forbidden");
    }
    expect(handed).toEqual([]);
    expect(await rows(p.id)).toEqual([]);
  });

  it("a viewer who could read nothing gets no writer either: texts:read is asked first", async () => {
    const p = await person(mobile());
    expect(
      (await refusal(invoke("text.thread", { personId: p.id, limit: 1 }, context(viewer)))).code,
    ).toBe("forbidden");
  });
});

// The review of 2026-12-22. A scheduled text is asked everything again when its time comes, a
// text a stopped host left `sending` is settled, and the audit log never holds a text's words.
describe("a scheduled text is checked again when its time comes", () => {
  const due = () => sendScheduledTexts({ db: db.query, integrations }, MORNING);

  beforeAll(async () => {
    await settings({ quietZone: ZONE });
  });

  it("a person moved to the Trash overnight is not texted", async () => {
    const number = mobile();
    const p = await person(number);
    expect((await send(p.id, "See you tomorrow", NIGHT, "after_quiet_hours")).status).toBe(
      "scheduled",
    );
    await invokeByName("person.delete", { id: p.id }, context(admin));
    await due();
    expect(handed.filter((h) => (h.args[0] as { to: string }).to === number)).toEqual([]);
    expect(await rows(p.id)).toMatchObject([
      { status: "failed", error: "the person is in the Trash" },
    ]);
  });

  it("a text whose author may no longer send texts is not sent", async () => {
    const number = mobile();
    const p = await person(number);
    const author = await createUser("member");
    const scheduled = await sendStaffText(
      { db: db.query, integrations },
      {
        personId: p.id,
        user: { id: author.id, name: author.name },
        words: "See you tomorrow",
        when: "after_quiet_hours",
        now: NIGHT,
      },
    );
    expect(scheduled.status).toBe("scheduled");
    await rawSql.run("UPDATE core_user SET role = 'viewer' WHERE id = ?", author.id);
    await due();
    expect(handed.filter((h) => (h.args[0] as { to: string }).to === number)).toEqual([]);
    expect(await rows(p.id)).toMatchObject([
      { status: "failed", error: "the sender may no longer send texts" },
    ]);
  });

  it("a text whose author was deactivated overnight is settled, not read again every minute", async () => {
    // The table refuses a staff member's text with no author (its check), so the row that
    // cannot go is one whose author can no longer act.
    const number = mobile();
    const p = await person(number);
    const author = await createUser("member");
    await sendStaffText(
      { db: db.query, integrations },
      {
        personId: p.id,
        user: { id: author.id, name: author.name },
        words: "See you tomorrow",
        when: "after_quiet_hours",
        now: NIGHT,
      },
    );
    await rawSql.run("UPDATE core_user SET deactivated_at = ? WHERE id = ?", NIGHT, author.id);
    await due();
    expect(handed.filter((h) => (h.args[0] as { to: string }).to === number)).toEqual([]);
    expect(await rows(p.id)).toMatchObject([{ status: "failed" }]);
    // Settled: the next minute has nothing left of it to read.
    const again = await due();
    expect(again).toMatchObject({ sent: 0, failed: 0 });
  });
});

describe("a text left sending by a host that stopped", () => {
  it("is settled as not confirmed after a few minutes, and no longer counts against the day", async () => {
    const number = mobile();
    const p = await person(number);
    expect((await send(p.id, "On my way", MIDDAY)).status).toBe("sent");
    // As a host that stopped between handing it over and hearing back would leave it.
    await rawSql.run(
      "UPDATE core_text_message SET status = 'sending', updated_at = ? WHERE person_id = ?",
      MIDDAY,
      p.id,
    );
    const soon = new Date(Date.parse(MIDDAY) + (SENDING_GIVE_UP_MINUTES - 1) * 60_000);
    await sendScheduledTexts({ db: db.query, integrations }, soon.toISOString());
    expect(await rows(p.id)).toMatchObject([{ status: "sending" }]);
    const later = new Date(Date.parse(MIDDAY) + (SENDING_GIVE_UP_MINUTES + 1) * 60_000);
    await sendScheduledTexts({ db: db.query, integrations }, later.toISOString());
    expect(await rows(p.id)).toMatchObject([
      { status: "failed", error: "not confirmed: check before sending it again" },
    ]);
  });
});

describe("the audit log and a text's words", () => {
  const middayZone = () => {
    const offset = 12 - new Date().getUTCHours();
    const hours = offset > 12 ? offset - 24 : offset < -11 ? offset + 24 : offset;
    return hours === 0 ? "Etc/GMT" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
  };

  beforeAll(async () => {
    await settings({ quietZone: middayZone() });
  });

  it("holds no words, is not listed to an AI caller, and records a refused send as refused", async () => {
    const sender = await createUser("member");
    const p = await person(mobile(), "Hemi");
    const words = `Private words ${unique("w")}`;
    await invoke(
      "text.send",
      { personId: p.id, words, when: "now" },
      context(sender, { integrations }),
    );
    const sent = await auditRows("text.send", sender.id);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.outcome).toBe("ok");
    expect(JSON.stringify(sent[0])).not.toContain(words);
    expect(JSON.stringify(sent[0])).toContain(p.id);

    // An assistant acting for an admin lists the audit log: this row is a person's to read.
    const listed = await invoke(
      "audit.list",
      { operation: "text.send", limit: 100 },
      context(admin, { actor: "assistant", origin: { surface: "assistant" } }),
    );
    expect(JSON.stringify(listed)).not.toContain(words);
    expect((listed.items as { userId?: string }[]).some((r) => r.userId === sender.id)).toBe(false);
    // A person does read it, still without the words.
    const forPeople = await invoke(
      "audit.list",
      { operation: "text.send", userId: sender.id, limit: 100 },
      context(admin),
    );
    expect(forPeople.items).toHaveLength(1);
    expect(JSON.stringify(forPeople)).not.toContain(words);

    // A refused send is not written down as one that went.
    const nobody = await person(null);
    await refusal(
      invoke(
        "text.send",
        { personId: nobody.id, words, when: "now" },
        context(sender, { integrations }),
      ),
    );
    const after = await auditRows("text.send", sender.id);
    expect(after).toHaveLength(2);
    expect(after[1]?.outcome).not.toBe("ok");
    expect(JSON.stringify(after[1])).not.toContain(words);
  });

  it("an extension's code sends nothing", async () => {
    const p = await person(mobile());
    const refused = await refusal(
      invoke(
        "text.send",
        { personId: p.id, words: "Hi", when: "now" },
        context(admin, {
          integrations,
          actor: "extension",
          origin: { surface: "extension", extensionId: "deals", runId: unique("run") },
        } as never),
      ),
    );
    expect(refused.code).toBe("forbidden");
    expect(handed).toEqual([]);
  });
});
