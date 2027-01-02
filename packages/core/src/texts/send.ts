// A staff member's text to one person (stage 98 step 2, ADR 1320 decisions 10 to 12).
//
// The host decides here, in this order, and the gatekeeper only sends what was decided:
//   1. the words: details filled, plain form, at most two texts long;
//   2. texts are set up (a price, a month's limit above 0, a bound sender);
//   3. the register and the number (`contactDecision`): a textable number, not stopped, texts not
//      turned off;
//   4. quiet hours: held to their end, unless the person texted in the last hour;
//   5. the number's day (`STAFF_TEXTS_PER_DAY`) and the month's spend limit.
// A refusal has a code the message writer shows in place of its box. A one-to-one text carries no
// business name and no STOP line.
import type { CoreDatabase } from "@composable-os/db";
import { TEXT_MAX_SEGMENTS, textForm, textSegments } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { z } from "zod";
import { type ContactRefusal, contactDecision } from "../contact/decide.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { roleHasPermission } from "../principals.ts";
import {
  bookingLinkOf,
  loadRoutineMailSettings,
  type RoutineMailSettings,
} from "../routine-mail/index.ts";
import { refundSpend, reserveSpend, textMonth, textTarget } from "../routine-mail/texts.ts";
import { lastReceivedAt, purgeUnmatchedTexts, recordSentText, settleSentText } from "./history.ts";

type Db = Kysely<CoreDatabase>;

/** Texts a day a staff member's hand may send to one number, counted apart from automatic ones. */
export const STAFF_TEXTS_PER_DAY = 20;
/** A person who texted this recently may be answered inside quiet hours. */
export const ANSWER_WINDOW_MS = 60 * 60_000;
const DAY_MS = 86_400_000;

export const TEXT_REFUSALS = [
  "no_number",
  "not_textable",
  "stopped",
  "texts_off",
  "too_long",
  "missing_detail",
  "quiet_hours",
  "day_limit",
  "month_limit",
  "not_set_up",
] as const;
export type TextRefusalCode = (typeof TEXT_REFUSALS)[number];

export interface TextRefusal {
  code: TextRefusalCode;
  /** Why, in words staff read. */
  detail: string;
  /** `quiet_hours`: when it may go. */
  sendAt?: string;
}

/** The details a text may hold, written `{first name}` (ADR 1320 decision 14). */
export const TEXT_DETAILS = [
  "first name",
  "business name",
  "my first name",
  // The page on the business's own site where a customer books (ADR 1870), when one is set.
  "booking link",
] as const;
export type TextDetail = (typeof TEXT_DETAILS)[number];
export type TextDetailValues = Partial<Record<TextDetail, string | null>>;

const DETAIL = /\{([a-z ]{1,40})\}/g;
// Characters a phone does not show and the gatekeeper refuses: zero-width and direction marks.
// biome-ignore lint/suspicious/noMisleadingCharacterClass: each is matched alone, on purpose.
const UNSEEN = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the point is to find them.
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g;

/**
 * `words` as it is sent: its details filled from `values`, typographic characters made plain
 * (`textForm`), and characters no phone shows taken out. `missing` lists the details that had no
 * value; a `{word}` that is not a detail is left as typed.
 */
export function fillText(
  words: string,
  values: TextDetailValues,
): { text: string; missing: TextDetail[]; segments: number; units: number; perSegment: number } {
  const missing: TextDetail[] = [];
  const filled = words.replace(DETAIL, (whole, raw: string) => {
    const key = raw.trim() as TextDetail;
    if (!(TEXT_DETAILS as readonly string[]).includes(key)) return whole;
    const value = values[key]?.trim();
    if (!value) {
      if (!missing.includes(key)) missing.push(key);
      return "";
    }
    return value;
  });
  const text = textForm(filled.replace(UNSEEN, "").replace(CONTROL, " ")).trim();
  const counted = textSegments(text);
  return {
    text,
    missing,
    segments: counted.segments,
    units: counted.units,
    perSegment:
      counted.encoding === "gsm"
        ? counted.segments === 1
          ? 160
          : 153
        : counted.segments === 1
          ? 70
          : 67,
  };
}

/** The details offered to a person writing: the booking link only when the business has one. */
export function textDetailList(values: TextDetailValues) {
  return TEXT_DETAILS.filter((key) => key !== "booking link" || values[key]).map((key) => ({
    key,
    value: values[key] ?? null,
    ...(key === "booking link" ? { group: "Links" } : {}),
  }));
}

/** One detail as an operation gives it. */
export const textDetailSchema = z.object({
  key: z.enum(TEXT_DETAILS),
  value: z.string().nullable(),
  group: z.string().optional().describe("The heading it is offered under; none, with the names"),
});

/** Why a text with nothing for one of its details does not go. */
export const noDetail = (key: TextDetail): string =>
  key === "booking link"
    ? "nothing to put in {booking link}: no booking page is set"
    : `nothing to put in {${key}} for this person`;

const firstWord = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || null;

/** What the details are filled with: from a person, the business's settings and a staff name. */
export function textDetailsOf(
  person: { given_name: string | null; display_name: string | null } | undefined,
  settings: RoutineMailSettings,
  staffName: string | null,
): TextDetailValues {
  return {
    "first name": person?.given_name?.trim() || firstWord(person?.display_name),
    "business name": settings.senderName?.trim() || null,
    "my first name": firstWord(staffName),
    "booking link": bookingLinkOf(settings),
  };
}

/** The values of the details for one person, the business and the staff member writing. */
export async function textDetailValues(
  db: Db,
  personId: string,
  staffName: string | null,
): Promise<TextDetailValues> {
  const [person, settings] = await Promise.all([
    db
      .selectFrom("core_person")
      .select(["given_name", "display_name"])
      .where("id", "=", personId)
      .executeTakeFirst(),
    loadRoutineMailSettings(db),
  ]);
  return textDetailsOf(person, settings, staffName);
}

export type TextStanding =
  | {
      ok: true;
      to: string;
      /** The salted hash of the number. */
      numberHash: string;
      /** Inside quiet hours: when they end. */
      quietUntil: string | null;
      /** The person texted in the last hour, so an answer may go inside quiet hours. */
      mayAnswerNow: boolean;
      priceMinor: number;
      limitMinor: number;
      zone: string | null;
    }
  | {
      ok: false;
      refusal: TextRefusal;
      /** The register's own reason, when it refused (`no_consent`, `stopped`, `child`…). */
      reason?: ContactRefusal;
    };

/**
 * Whether a staff member may text `personId` now, without sending or counting anything: what the
 * message writer shows before a word is typed, and the first half of a send.
 */
export async function textStanding(
  db: Db,
  personId: string,
  now: string,
  /**
   * `news_and_offers` for a text written once for many people: it needs the person's yes.
   * `service` for a notice about what they have (ADR 2480): it does not.
   */
  purpose: "follow_up" | "news_and_offers" | "service" = "follow_up",
): Promise<TextStanding> {
  const settings = await loadRoutineMailSettings(db);
  const price = settings.textSegmentPriceMinor;
  if (!price || settings.textLimitMinor <= 0 || !settings.textCountries.length) {
    return {
      ok: false,
      refusal: { code: "not_set_up", detail: "texts are not set up for this business yet" },
    };
  }
  const decided = await contactDecision(
    db,
    { person: personId, channel: "text", purpose, at: now },
    { settings },
  );
  if (!decided.send) {
    const code: TextRefusalCode =
      decided.reason === "suppressed"
        ? "stopped"
        : decided.reason === "stopped" || decided.reason === "off"
          ? "texts_off"
          : decided.detail.startsWith("no phone number")
            ? "no_number"
            : "not_textable";
    return { ok: false, refusal: { code, detail: decided.detail }, reason: decided.reason };
  }
  const quietUntil = decided.waitUntil ?? null;
  let mayAnswerNow = false;
  if (quietUntil) {
    const last = await lastReceivedAt(db, personId);
    mayAnswerNow = last !== null && Date.parse(now) - Date.parse(last) <= ANSWER_WINDOW_MS;
  }
  return {
    ok: true,
    to: decided.to,
    numberHash: decided.key.startsWith("text:") ? decided.key.slice(5) : decided.key,
    quietUntil,
    mayAnswerNow,
    priceMinor: price,
    limitMinor: settings.textLimitMinor,
    zone: settings.quietZone,
  };
}

export interface StaffTextInput {
  personId: string;
  /** The staff member sending it. */
  user: { id: string; name: string | null };
  /** The words as typed, details unfilled. */
  words: string;
  /** `now`, or `after_quiet_hours` to send it when they end. */
  when: "now" | "after_quiet_hours";
  now: string;
}

export type StaffTextResult =
  | {
      status: "sent" | "scheduled" | "failed";
      id: string;
      sendAfter: string | null;
      error?: string;
    }
  | { status: "refused"; refusal: TextRefusal };

interface SendDeps {
  db: Db;
  integrations: IntegrationRuntime | undefined;
}

/** How many texts staff have sent to the number in the last day (the day's limit counts these). */
async function staffTextsToday(db: Db, numberHash: string, now: string): Promise<number> {
  const since = new Date(Date.parse(now) - DAY_MS).toISOString();
  const today = await db
    .selectFrom("core_text_message")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("number_hash", "=", numberHash)
    .where("direction", "=", "out")
    .where("source", "=", "staff")
    .where("status", "in", ["sending", "sent", "delivered"])
    .where("occurred_at", ">", since)
    .executeTakeFirstOrThrow();
  return Number(today.n);
}

/**
 * Counts, claims the spend and hands one decided text to the gatekeeper. A staff member's text by
 * default; a follow-up's and a campaign's come the same way (stage 103, ADR 1370), each under its
 * own key (`follow_up:<id>`), without the staff's day count: their own limit is asked before.
 */
export async function deliverText(
  deps: SendDeps,
  text: {
    id: string;
    personId: string;
    userId: string | null;
    body: string;
    segments: number;
    /** The row is there already (a scheduled text): it is moved on, not written. */
    existing: boolean;
    /** `program`: a notice to the business's own people (ADR 2480). */
    source?: "staff" | "follow_up" | "campaign" | "program";
    /** The follow-up, campaign or notice it came from, and the name the chat shows under it. */
    sourceRef?: string | null;
    sourceLabel?: string | null;
  },
  standing: Extract<TextStanding, { ok: true }>,
  now: string,
): Promise<StaffTextResult> {
  const { db } = deps;
  const source = text.source ?? "staff";
  const key = `${source}:${text.id}`;
  const refuse = async (refusal: TextRefusal): Promise<StaffTextResult> => {
    if (text.existing) {
      await settleSentText(db, key, { status: "failed", error: refusal.detail }, now);
      return { status: "failed", id: text.id, sendAfter: null, error: refusal.detail };
    }
    return { status: "refused", refusal };
  };
  const target = await textTarget(db);
  const call = deps.integrations?.callAsHost;
  if (!target || !call) {
    return refuse({ code: "not_set_up", detail: "texts are not set up for this business yet" });
  }
  if (
    source === "staff" &&
    (await staffTextsToday(db, standing.numberHash, now)) >= STAFF_TEXTS_PER_DAY
  ) {
    return refuse({
      code: "day_limit",
      detail: `this number has had ${STAFF_TEXTS_PER_DAY} texts from staff today`,
    });
  }
  const month = textMonth(now, standing.zone);
  const cost = text.segments * standing.priceMinor;
  const spent = await reserveSpend(db, month, text.segments, cost, standing.limitMinor, now);
  if (spent === null) {
    return refuse({ code: "month_limit", detail: "this month's text limit is reached" });
  }
  if (text.existing) {
    const claimed = await db
      .updateTable("core_text_message")
      .set({
        status: "sending",
        occurred_at: now,
        send_after: null,
        cost_minor: cost,
        updated_at: now,
      })
      .where("id", "=", text.id)
      .where("status", "=", "scheduled")
      .executeTakeFirst();
    if (!Number(claimed.numUpdatedRows)) {
      // Another run took it.
      await refundSpend(db, month, text.segments, cost, now);
      return { status: "scheduled", id: text.id, sendAfter: null };
    }
  } else {
    await recordSentText(
      db,
      {
        id: text.id,
        personId: text.personId,
        body: text.body,
        source,
        sourceRef: text.sourceRef ?? null,
        sourceLabel: text.sourceLabel ?? null,
        authorUserId: text.userId,
        status: "sending",
        segments: text.segments,
        costMinor: cost,
        numberHash: standing.numberHash,
        externalKey: key,
        occurredAt: now,
      },
      now,
    );
  }
  try {
    await call({
      ...target,
      method: "sendPerson",
      args: [{ to: standing.to, text: text.body, idempotencyKey: key }],
      purpose: "person-text",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Refused before anything went (a bad number, the gatekeeper's own STOP list): the spend goes
    // back. Otherwise it may have gone, and its cost stays counted.
    if (/Invalid text|Refused/.test(message)) {
      await refundSpend(db, month, text.segments, cost, now);
    }
    const why = /replied STOP/.test(message)
      ? "the number replied STOP"
      : /may have sent|may or may not/.test(message)
        ? "the text provider did not confirm it: check before sending it again"
        : "the text provider did not take it";
    await settleSentText(db, key, { status: "failed", error: why }, now);
    return { status: "failed", id: text.id, sendAfter: null, error: why };
  }
  await settleSentText(db, key, { status: "sent" }, now);
  return { status: "sent", id: text.id, sendAfter: null };
}

/**
 * Why a staff member's text would be refused now, or null: every check `sendStaffText` makes
 * that reads and writes nothing. `text.send` asks it before it commits, so a refused send is
 * refused in the call itself and its audit row says so; the send asks everything again.
 */
export async function staffTextRefusal(
  deps: SendDeps,
  input: StaffTextInput,
): Promise<TextRefusal | null> {
  const { db } = deps;
  const values = await textDetailValues(db, input.personId, input.user.name);
  const filled = fillText(input.words, values);
  if (filled.missing.length) {
    return {
      code: "missing_detail",
      detail: noDetail(filled.missing[0] as TextDetail),
    };
  }
  if (!filled.text) return { code: "too_long", detail: "the text has no words" };
  if (filled.segments > TEXT_MAX_SEGMENTS) {
    return {
      code: "too_long",
      detail: `this is ${filled.segments} texts long; the most is ${TEXT_MAX_SEGMENTS}`,
    };
  }
  const standing = await textStanding(db, input.personId, input.now);
  if (!standing.ok) return standing.refusal;
  const waits = standing.quietUntil && !(input.when === "now" && standing.mayAnswerNow);
  if (waits && input.when !== "after_quiet_hours") {
    return {
      code: "quiet_hours",
      detail: "it is quiet hours for texts",
      sendAt: standing.quietUntil as string,
    };
  }
  if (!(await textTarget(db)) || !deps.integrations?.callAsHost) {
    return { code: "not_set_up", detail: "texts are not set up for this business yet" };
  }
  if (
    !waits &&
    (await staffTextsToday(db, standing.numberHash, input.now)) >= STAFF_TEXTS_PER_DAY
  ) {
    return {
      code: "day_limit",
      detail: `this number has had ${STAFF_TEXTS_PER_DAY} texts from staff today`,
    };
  }
  return null;
}

/**
 * Sends one text a staff member wrote to one person, or schedules it for the end of quiet hours,
 * or refuses it with a code. Nothing is written or counted for a refusal.
 */
export async function sendStaffText(
  deps: SendDeps,
  input: StaffTextInput,
): Promise<StaffTextResult> {
  const { db } = deps;
  const values = await textDetailValues(db, input.personId, input.user.name);
  const filled = fillText(input.words, values);
  if (filled.missing.length) {
    return {
      status: "refused",
      refusal: {
        code: "missing_detail",
        detail: noDetail(filled.missing[0] as TextDetail),
      },
    };
  }
  if (!filled.text) {
    return { status: "refused", refusal: { code: "too_long", detail: "the text has no words" } };
  }
  if (filled.segments > TEXT_MAX_SEGMENTS) {
    return {
      status: "refused",
      refusal: {
        code: "too_long",
        detail: `this is ${filled.segments} texts long; the most is ${TEXT_MAX_SEGMENTS}`,
      },
    };
  }
  const standing = await textStanding(db, input.personId, input.now);
  if (!standing.ok) return { status: "refused", refusal: standing.refusal };
  const id = newId("textMessage");
  if (standing.quietUntil && !(input.when === "now" && standing.mayAnswerNow)) {
    if (input.when !== "after_quiet_hours") {
      return {
        status: "refused",
        refusal: {
          code: "quiet_hours",
          detail: "it is quiet hours for texts",
          sendAt: standing.quietUntil,
        },
      };
    }
    if (!(await textTarget(db)) || !deps.integrations?.callAsHost) {
      return {
        status: "refused",
        refusal: { code: "not_set_up", detail: "texts are not set up for this business yet" },
      };
    }
    await recordSentText(
      db,
      {
        id,
        personId: input.personId,
        body: filled.text,
        source: "staff",
        authorUserId: input.user.id,
        status: "scheduled",
        segments: filled.segments,
        numberHash: standing.numberHash,
        externalKey: `staff:${id}`,
        sendAfter: standing.quietUntil,
        occurredAt: input.now,
      },
      input.now,
    );
    return { status: "scheduled", id, sendAfter: standing.quietUntil };
  }
  return deliverText(
    deps,
    {
      id,
      personId: input.personId,
      userId: input.user.id,
      body: filled.text,
      segments: filled.segments,
      existing: false,
    },
    standing,
    input.now,
  );
}

/** How many scheduled texts the minute's step sends a call. */
const SCHEDULED_BATCH = 50;

/**
 * How long a staff member's text may stay `sending` (minutes) before the minute's step settles it
 * as not confirmed: the host stopped between handing it to the provider and hearing back.
 */
export const SENDING_GIVE_UP_MINUTES = 10;

/**
 * Settles a staff member's text left `sending` by a host that stopped, as failed and unconfirmed.
 * Its cost stays counted (it may have gone); it no longer counts against the day's limit.
 */
export async function settleStuckTexts(db: Db, now = new Date().toISOString()): Promise<number> {
  const before = new Date(Date.parse(now) - SENDING_GIVE_UP_MINUTES * 60_000).toISOString();
  const stuck = await db
    .selectFrom("core_text_message")
    .select("id")
    .where("status", "=", "sending")
    .where("source", "=", "staff")
    .where("updated_at", "<", before)
    .limit(SCHEDULED_BATCH)
    .execute();
  for (const row of stuck) {
    await settleSentText(
      db,
      `staff:${row.id}`,
      { status: "failed", error: "not confirmed: check before sending it again" },
      now,
    );
  }
  return stuck.length;
}

/** Whether the account still holds `texts:send`: there, not deactivated, with no pack role. */
async function mayStillSend(db: Db, userId: string): Promise<boolean> {
  const user = await db
    .selectFrom("core_user")
    .select(["role", "pack_role", "deactivated_at"])
    .where("id", "=", userId)
    .executeTakeFirst();
  if (!user || user.deactivated_at || user.pack_role) return false;
  return roleHasPermission(user.role as Parameters<typeof roleHasPermission>[0], "texts:send");
}

/**
 * Sends the scheduled texts whose time has come (the minute's step). Every check is asked again:
 * a person who replied STOP overnight, or turned texts off, is not texted; one still inside quiet
 * hours (the hours changed) waits for their new end; one moved to the Trash, or whose author may
 * no longer send texts, is not texted. The step also settles texts left `sending` by a host that
 * stopped, and deletes unmatched replies past their keep.
 */
export async function sendScheduledTexts(
  deps: SendDeps,
  now = new Date().toISOString(),
): Promise<{ sent: number; failed: number; waiting: number }> {
  const out = { sent: 0, failed: 0, waiting: 0 };
  out.failed += await settleStuckTexts(deps.db, now);
  // Once an hour is often enough for what is kept 30 days, and keeps the idle minute cheap.
  if (new Date(now).getUTCMinutes() === 0) await purgeUnmatchedTexts(deps.db, now);
  if (!deps.integrations?.callAsHost) return out;
  const due = await deps.db
    .selectFrom("core_text_message")
    .select(["id", "person_id", "author_user_id", "body", "segments"])
    .where("status", "=", "scheduled")
    .where("source", "=", "staff")
    .where("send_after", "<=", now)
    .orderBy("send_after")
    .limit(SCHEDULED_BATCH)
    .execute();
  for (const row of due) {
    const key = `staff:${row.id}`;
    const fail = async (error: string) => {
      await settleSentText(deps.db, key, { status: "failed", error }, now);
      out.failed += 1;
    };
    // Settled, never skipped: a row left scheduled would be read again every minute.
    if (!row.person_id || !row.author_user_id) {
      await fail("the person or the sender is no longer there");
      continue;
    }
    const person = await deps.db
      .selectFrom("core_person")
      .select("id")
      .where("id", "=", row.person_id)
      .where("deleted_at", "is", null)
      .executeTakeFirst();
    if (!person) {
      await fail("the person is in the Trash");
      continue;
    }
    if (!(await mayStillSend(deps.db, row.author_user_id))) {
      await fail("the sender may no longer send texts");
      continue;
    }
    const standing = await textStanding(deps.db, row.person_id, now);
    if (!standing.ok) {
      await settleSentText(deps.db, key, { status: "failed", error: standing.refusal.detail }, now);
      out.failed += 1;
      continue;
    }
    if (standing.quietUntil) {
      await deps.db
        .updateTable("core_text_message")
        .set({ send_after: standing.quietUntil, updated_at: now })
        .where("id", "=", row.id)
        .where("status", "=", "scheduled")
        .execute();
      out.waiting += 1;
      continue;
    }
    const result = await deliverText(
      deps,
      {
        id: row.id,
        personId: row.person_id,
        userId: row.author_user_id,
        body: row.body,
        segments: Number(row.segments),
        existing: true,
      },
      standing,
      now,
    );
    if (result.status === "sent") out.sent += 1;
    else if (result.status === "failed") out.failed += 1;
    else out.waiting += 1;
  }
  return out;
}
