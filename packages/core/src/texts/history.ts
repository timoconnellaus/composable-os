// A person's texts as one history (stage 98 step 1, ADR 1320): every text to and from a person,
// whatever sent it, as rows of core_text_message.
//
// Only the host writes here: a routine text when its claim is settled (routine-mail/texts.ts), a
// staff member's text before it is handed to the gatekeeper (`text.send`), a reply when the
// gatekeeper's verified event is applied (`applyTextEvent`). Only the text operations read it
// (operations/text.ts): a text is not an activity, so no timeline, search, view, summary or
// embedding reaches it.
//
// - A delivery applied twice stores one text: `external_key` is unique and a second insert does
//   nothing.
// - Order is `occurred_at`, then `seq` (the order stored).
// - A reply is matched by its number: the person last texted at it, else the only person who
//   holds it, else nobody (kept with its number for an admin to assign).
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { saltedHash } from "../contact/suppression.ts";
import { newId } from "../ids.ts";
import { loadRoutineMailSettings } from "../routine-mail/index.ts";
import { mobileInCountries } from "../routine-mail/numbers.ts";

type Db = Kysely<CoreDatabase>;

/** What sent a text we sent (ADR 1320 decision 2). */
export const TEXT_SOURCES = ["staff", "campaign", "follow_up", "program"] as const;
export type TextSource = (typeof TEXT_SOURCES)[number];

export const TEXT_STATUSES = [
  "scheduled",
  "sending",
  "sent",
  "delivered",
  "failed",
  "received",
] as const;
export type TextStatus = (typeof TEXT_STATUSES)[number];

/** The longest words a row keeps (two texts are about 300 characters; a reply may run longer). */
export const TEXT_BODY_MAX = 2000;

export interface SentText {
  personId: string;
  body: string;
  source: TextSource;
  /** The campaign, automation or message kind; the staff member's account is `authorUserId`. */
  sourceRef?: string | null;
  /** The name the chat shows under the bubble ("Class reminder"). */
  sourceLabel?: string | null;
  authorUserId?: string | null;
  status: Exclude<TextStatus, "received">;
  error?: string | null;
  segments: number;
  costMinor?: number | null;
  /** The salted hash of the number it went to (`numberHash`). */
  numberHash: string;
  /** Unique per text: `routine:<row id>`, `staff:<id>`. */
  externalKey: string;
  sendAfter?: string | null;
  occurredAt: string;
  /** The row's id, when the caller made it first. */
  id?: string;
}

/**
 * Writes one text we sent to the person's history. A text already written under the same key is
 * left alone, apart from where it stands: a retry of the same send moves `scheduled` or `sending`
 * on, and never back. Returns the row's id.
 */
export async function recordSentText(db: Db, text: SentText, now = text.occurredAt) {
  const id = text.id ?? newId("textMessage");
  const written = await db
    .insertInto("core_text_message")
    .values({
      id,
      person_id: text.personId,
      direction: "out",
      body: text.body.slice(0, TEXT_BODY_MAX),
      source: text.source,
      source_ref: text.sourceRef ?? null,
      source_label: text.sourceLabel?.slice(0, 200) ?? null,
      author_user_id: text.authorUserId ?? null,
      status: text.status,
      error: text.error?.slice(0, 1000) ?? null,
      segments: Math.max(1, text.segments),
      cost_minor: text.costMinor ?? null,
      number_hash: text.numberHash,
      external_key: text.externalKey,
      send_after: text.sendAfter ?? null,
      occurred_at: text.occurredAt,
      created_at: now,
      updated_at: now,
    })
    .onConflict((oc) => oc.column("external_key").doNothing())
    .returning("id")
    .executeTakeFirst();
  if (written) return written.id;
  await db
    .updateTable("core_text_message")
    .set({ status: text.status, error: text.error?.slice(0, 1000) ?? null, updated_at: now })
    .where("external_key", "=", text.externalKey)
    .where("status", "in", ["scheduled", "sending"])
    .execute();
  const row = await db
    .selectFrom("core_text_message")
    .select("id")
    .where("external_key", "=", text.externalKey)
    .executeTakeFirstOrThrow();
  return row.id;
}

/** Where a text we sent stands now, by its key. A delivered text is never moved back. */
export async function settleSentText(
  db: Db,
  externalKey: string,
  outcome:
    | { status: "sent" }
    | { status: "delivered"; at: string; providerRef?: string | null }
    | { status: "failed"; error: string; providerRef?: string | null },
  now = new Date().toISOString(),
): Promise<void> {
  await db
    .updateTable("core_text_message")
    .set({
      status: outcome.status,
      updated_at: now,
      ...(outcome.status === "delivered" ? { delivered_at: outcome.at, error: null } : {}),
      ...(outcome.status === "failed" ? { error: outcome.error.slice(0, 1000) } : {}),
      ...("providerRef" in outcome && outcome.providerRef
        ? { provider_ref: outcome.providerRef.slice(0, 200) }
        : {}),
    })
    .where("external_key", "=", externalKey)
    .where("direction", "=", "out")
    .where(
      "status",
      "in",
      outcome.status === "sent"
        ? ["scheduled", "sending"]
        : ["scheduled", "sending", "sent", "failed"],
    )
    .execute();
}

/** The people not in the Trash with a number that ends in `tail` and that `reads` accepts. */
async function peopleWithNumber(
  db: Db,
  tail: string,
  reads: (number: string) => boolean,
): Promise<Set<string>> {
  const holders = await db
    .selectFrom("core_person_phones as n")
    .innerJoin("core_person as p", "p.id", "n.person_id")
    .select(["n.person_id", "n.number"])
    .where("p.deleted_at", "is", null)
    .where(sql<boolean>`regexp_replace(n.number, '[^0-9]', '', 'g') LIKE ${`%${tail}`}`)
    .limit(50)
    .execute();
  return new Set(holders.filter((h) => reads(h.number)).map((h) => h.person_id));
}

/** The people not in the Trash who hold `number` (international form) as a mobile texts may go to. */
async function holdersOf(db: Db, number: string): Promise<Set<string>> {
  const { textCountries } = await loadRoutineMailSettings(db);
  // People write a number many ways: the last eight digits find the candidates, and the same
  // reading the send uses (`mobileInCountries`) decides.
  return peopleWithNumber(
    db,
    number.replace(/\D/g, "").slice(-8),
    (held) => mobileInCountries(held, textCountries) === number,
  );
}

/**
 * The people not in the Trash whose mobile is `typed`, however each is written. A number the
 * business's countries cannot read (none is chosen yet, or it is from another) is compared by its
 * last nine digits, which leaves out a country code and a leading 0.
 */
export async function peopleHoldingMobile(db: Db, typed: string): Promise<Set<string>> {
  const { textCountries } = await loadRoutineMailSettings(db);
  const number = mobileInCountries(typed, textCountries);
  if (number) return holdersOf(db, number);
  const digits = typed.replace(/\D/g, "");
  return digits.length < 9 ? new Set() : peopleWithNumber(db, digits.slice(-9), () => true);
}

/**
 * The person a reply from `number` is for (ADR 1320 decision 6): of the people who hold the
 * number now, the one most recently texted at it; else the only one who holds it; else null.
 * A person who no longer holds the number is never matched, however lately they were texted at
 * it (a number changes hands), and a text that never went (failed, still scheduled) does not
 * count as texting them. People in the Trash are not matched.
 */
export async function personOfNumber(db: Db, number: string, hash: string): Promise<string | null> {
  const people = await holdersOf(db, number);
  if (people.size === 0) return null;
  if (people.size === 1) return [...people][0] as string;
  const last = await db
    .selectFrom("core_text_message as t")
    .select("t.person_id")
    .where("t.number_hash", "=", hash)
    .where("t.direction", "=", "out")
    .where("t.status", "in", ["sending", "sent", "delivered"])
    .where("t.person_id", "in", [...people])
    .orderBy("t.occurred_at", "desc")
    .orderBy("t.seq", "desc")
    .limit(1)
    .executeTakeFirst();
  return last?.person_id ?? null;
}

/**
 * How long a reply that matches no one is kept (days). It holds a number and words that belong
 * to nobody on file, so it is not kept for ever: long enough for an admin to see it and give it
 * to a person, then deleted by the minute's step.
 */
export const UNMATCHED_TEXT_KEEP_DAYS = 30;

/**
 * Deletes the unmatched replies older than `UNMATCHED_TEXT_KEEP_DAYS`. Returns how many. It reads
 * first and writes only when there is one to delete, so a minute with nothing to do writes nothing.
 */
export async function purgeUnmatchedTexts(db: Db, now = new Date().toISOString()): Promise<number> {
  const before = new Date(Date.parse(now) - UNMATCHED_TEXT_KEEP_DAYS * 86_400_000).toISOString();
  const old = await db
    .selectFrom("core_text_message")
    .select("id")
    .where("person_id", "is", null)
    .where("direction", "=", "in")
    .where("created_at", "<", before)
    .limit(500)
    .execute();
  if (!old.length) return 0;
  const gone = await db
    .deleteFrom("core_text_message")
    .where(
      "id",
      "in",
      old.map((row) => row.id),
    )
    .where("person_id", "is", null)
    .executeTakeFirst();
  return Number(gone.numDeletedRows);
}

/**
 * The salted hashes of the numbers `personIds` hold, as a reply from each would be keyed: what an
 * erase deletes unmatched replies by (a reply from someone in the Trash matches nobody, so it is
 * stored with no person).
 */
export async function numberHashesOf(db: Db, personIds: readonly string[]): Promise<string[]> {
  if (!personIds.length) return [];
  const settings = await loadRoutineMailSettings(db);
  const phones = await db
    .selectFrom("core_person_phones")
    .select("number")
    .where("person_id", "in", [...personIds])
    .execute();
  const numbers = new Set<string>();
  for (const phone of phones) {
    const to = mobileInCountries(phone.number, settings.textCountries);
    if (to) numbers.add(to);
  }
  return Promise.all([...numbers].map((n) => saltedHash(db, n)));
}

export interface ReceivedText {
  /** The number it came from, international form. */
  from: string;
  body: string;
  /** The provider's time. */
  at: string;
  /** The gatekeeper's id for the delivery: the same id never stores twice. */
  eventKey: string;
  keyword?: "stop" | "start" | "help" | null;
}

/**
 * Stores one reply on the person it is matched to. Returns the row's id and the person, or
 * `duplicate` when this delivery was stored before.
 */
export async function recordReceivedText(
  db: Db,
  reply: ReceivedText,
  now = new Date().toISOString(),
): Promise<{ id: string; personId: string | null } | { duplicate: true }> {
  const externalKey = `in:${reply.eventKey}`.slice(0, 300);
  const seen = await db
    .selectFrom("core_text_message")
    .select("id")
    .where("external_key", "=", externalKey)
    .executeTakeFirst();
  if (seen) return { duplicate: true };
  const hash = await saltedHash(db, reply.from);
  const personId = await personOfNumber(db, reply.from, hash);
  // Postgres stores no NUL in text: one in a reply would fail the insert on every try.
  // Nor half of an emoji (a lone surrogate, as sent or as the cut leaves it).
  const body =
    reply.body
      .replaceAll("\u0000", "")
      .trim()
      .slice(0, TEXT_BODY_MAX)
      .replace(
        /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,
        "\ufffd",
      ) || "(no words)";
  // A provider's time is often in whole seconds, while a text we sent is stamped to the
  // millisecond. A whole second is read as the end of that second, so an answer that comes back
  // in the same second as the text it answers still reads after it (ADR 1320 decision 8).
  // A provider's clock is not ours: a reply stamped after now arrived now, so it never opens the
  // window for answering in quiet hours longer than a real reply would.
  const stamped = new Date(reply.at);
  const whole = stamped.getUTCMilliseconds() === 0 ? stamped.getTime() + 999 : stamped.getTime();
  const occurredAt = new Date(
    Number.isFinite(whole) ? Math.min(whole, Date.parse(now)) : Date.parse(now),
  ).toISOString();
  const written = await db
    .insertInto("core_text_message")
    .values({
      id: newId("textMessage"),
      person_id: personId,
      direction: "in",
      body,
      source: "person",
      status: "received",
      keyword: reply.keyword ?? null,
      number_hash: hash,
      from_number: personId ? null : reply.from,
      external_key: externalKey,
      occurred_at: occurredAt,
      created_at: now,
      updated_at: now,
    })
    // Two deliveries applied at once: one row.
    .onConflict((oc) => oc.column("external_key").doNothing())
    .returning("id")
    .executeTakeFirst();
  return written ? { id: written.id, personId } : { duplicate: true };
}

/** When the person last texted the business, or null. */
export async function lastReceivedAt(db: Db, personId: string): Promise<string | null> {
  const row = await db
    .selectFrom("core_text_message")
    .select("occurred_at")
    .where("person_id", "=", personId)
    .where("direction", "=", "in")
    .orderBy("occurred_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return row?.occurred_at ?? null;
}
