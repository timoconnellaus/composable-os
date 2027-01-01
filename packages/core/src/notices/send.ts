// The minute's step for notices (stage 188, ADR 2480): notices whose time has come, their emails,
// alerts and texts, and what came of each. An email is the host's own (agreements/due-mail.ts); an
// alert goes to every phone they are signed in on; a text waits for quiet hours to end, and each is
// asked of the one contact question at the moment it goes (`service`).
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import type { Kysely } from "kysely";
import { businessName, firstNameOf } from "../agreements/copy.ts";
import { sendDueMail } from "../agreements/due-mail.ts";
import type { EventSink } from "../automations/types.ts";
import { contactDecision } from "../contact/decide.ts";
import type { GateFloor } from "../gate.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { invokeByName } from "../invoke.ts";
import { phonesOf, pushTarget } from "../push/devices.ts";
import { PUSH_RETRY_MS, sendPush } from "../push/send.ts";
import { deliverText, textStanding } from "../texts/send.ts";
import { SYSTEM_USER } from "../users.ts";
import { factsOf, freshen, handedOver } from "./again.ts";
import type { RiseFacts } from "./rise.ts";
import { dateAfter } from "./rise.ts";
import { type NoticePersonRow, sendKey } from "./start.ts";
import {
  type NoticeFor,
  type NoticeSaid,
  noticeAlert,
  noticeEmail,
  noticeSaid,
  noticeText,
} from "./words.ts";

type Db = Kysely<CoreDatabase>;

/** People whose alert and text one minute sends, and whose outcome it follows. */
export const NOTICE_MINUTE = 200;
/** A text left on its way this long was cut off: it may have gone, so it is not sent again. */
const STALE_MS = 10 * 60_000;
const MINUTE = 60_000;

export interface NoticeDeps {
  crm: CrmDb;
  integrations?: IntegrationRuntime | undefined;
  floor?: GateFloor | undefined;
  events?: EventSink | undefined;
  clock?: (() => Date) | undefined;
}

/** Told since then is still there for them to read ("What's changed"): a year. */
export const toldSince = (now: string): string =>
  new Date(Date.parse(now) - 366 * 86_400_000).toISOString();

/** What a notice says to one person who reads it at `now`. */
export async function saidTo(
  db: Db,
  notice: { title: string; words: string; starts_on: string | null },
  row: Pick<NoticePersonRow, "person_id" | "about_id" | "facts">,
  now: string,
): Promise<{ said: NoticeSaid; to: NoticeFor; facts: RiseFacts | null }> {
  const [business, firstName, child] = await Promise.all([
    businessName(db),
    firstNameOf(db, row.person_id),
    row.about_id ? firstNameOf(db, row.about_id) : null,
  ]);
  const to: NoticeFor = {
    firstName,
    child: child || null,
    business: business.name,
    zone: business.timezone,
    now,
    today: dateAfter(now, 0, business.timezone),
    startsOn: notice.starts_on ? String(notice.starts_on).slice(0, 10) : null,
  };
  const facts = factsOf(row);
  return { said: noticeSaid(notice, facts, to), to, facts };
}

const load = (db: Db, recipientId: string) =>
  db
    .selectFrom("core_notice_person as r")
    .innerJoin("core_notice as n", "n.id", "r.notice_id")
    .selectAll("r")
    .select(["n.title", "n.words", "n.starts_on", "n.state as notice_state"])
    .where("r.id", "=", recipientId)
    .executeTakeFirst();

async function sendAlert(deps: NoticeDeps, queued: NonNullable<Loaded>, now: string) {
  const db = deps.crm.query as Kysely<CoreDatabase>;
  let row = queued;
  const set = (app_state: "sent" | "skipped" | "failed") =>
    db
      .updateTable("core_notice_person")
      .set({ app_state })
      .where("id", "=", row.id)
      .where("app_state", "=", "queued")
      .execute();
  const target = await pushTarget(db);
  const phones = target ? await phonesOf(db, { person: row.person_id }, now) : [];
  if (!target || !phones.length) return set("skipped");
  const decided = await contactDecision(db, {
    person: row.person_id,
    channel: "push",
    purpose: "service",
    at: now,
  });
  if (!decided.send) return set("skipped");
  // Quiet hours hold it; it is looked at again next minute (`next_at`).
  if (decided.waitUntil) return undefined;
  const fresh = await freshen(db, row, { now, attempted: await handedOver(db, row) });
  if (!fresh) return undefined;
  row = fresh;
  const { said } = await saidTo(db, row, row, now);
  const answer = await sendPush({ db, integrations: deps.integrations }, target, {
    purpose: "push",
    phones,
    ...noticeAlert(said),
    open: { screen: "notice", object: "notice", id: row.notice_id },
    expiresAt: null,
    key: `notice:${row.id}:${row.sends}`,
  });
  if (answer.status === "sent") return set("sent");
  if (answer.status === "later") {
    const tried = Date.parse(now) - Date.parse(row.next_at ?? now);
    if (answer.told) return set("sent");
    return tried < PUSH_RETRY_MS && Date.parse(now) - Date.parse(row.created_at) < 24 * 60 * MINUTE
      ? undefined
      : set("failed");
  }
  return set(answer.status === "gone" ? "skipped" : "failed");
}
type Loaded = Awaited<ReturnType<typeof load>>;

async function sendText(deps: NoticeDeps, queued: NonNullable<Loaded>, now: string) {
  const db = deps.crm.query as Kysely<CoreDatabase>;
  let row = queued;
  const set = (from: "queued" | "sending", text_state: "sending" | "sent" | "skipped" | "failed") =>
    db
      .updateTable("core_notice_person")
      .set({ text_state })
      .where("id", "=", row.id)
      .where("text_state", "=", from)
      .executeTakeFirst();
  const standing = await textStanding(db, row.person_id, now, "service");
  if (!standing.ok) return set("queued", "skipped");
  if (standing.quietUntil) return undefined;
  const fresh = await freshen(db, row, { now, attempted: await handedOver(db, row) });
  if (!fresh) return undefined;
  row = fresh;
  const { said, to } = await saidTo(db, row, row, now);
  const { text, segments } = noticeText(said, to);
  const claimed = await set("queued", "sending");
  if (!Number(claimed.numUpdatedRows)) return undefined;
  const result = await deliverText(
    { db, integrations: deps.integrations },
    {
      id: newId("textMessage"),
      personId: row.person_id,
      userId: null,
      body: text,
      segments,
      existing: false,
      source: "program",
      sourceRef: row.notice_id,
      sourceLabel: row.title,
    },
    standing,
    now,
  );
  return set("sending", result.status === "sent" ? "sent" : "failed");
}

/** Alerts and texts that are due, each person looked at again in a minute until they are done. */
async function sendPhones(deps: NoticeDeps, now: string): Promise<void> {
  const db = deps.crm.query as Kysely<CoreDatabase>;
  const due = await db
    .selectFrom("core_notice_person as r")
    .innerJoin("core_notice as n", "n.id", "r.notice_id")
    .select(["r.id", "r.text_state", "r.next_at"])
    .where("r.next_at", "<=", now)
    .where("n.state", "=", "sent")
    .where((eb) =>
      eb.or([eb("r.app_state", "=", "queued"), eb("r.text_state", "in", ["queued", "sending"])]),
    )
    .orderBy("r.next_at")
    .limit(NOTICE_MINUTE)
    .execute();
  for (const { id, text_state, next_at } of due) {
    if (text_state === "sending") {
      if (next_at && Date.parse(now) - Date.parse(next_at) > STALE_MS) {
        await db
          .updateTable("core_notice_person")
          .set({ text_state: "failed" })
          .where("id", "=", id)
          .where("text_state", "=", "sending")
          .execute();
      }
      continue;
    }
    const row = await load(db, id);
    if (!row) continue;
    if (row.app_state === "queued") await sendAlert(deps, row, now);
    // Read again: the alert may have worked its facts out afresh, or found it is for later.
    const after = await load(db, id);
    if (after?.text_state === "queued") await sendText(deps, after, now);
  }
}

/** Sends the emails that are due. */
function sendMail(deps: NoticeDeps) {
  const db = deps.crm.query as Kysely<CoreDatabase>;
  return sendDueMail(
    { db, integrations: deps.integrations, clock: deps.clock },
    {
      table: "core_notice_mail",
      noChannel: {
        title: "Messages about a change are waiting",
        body:
          "No email channel is set, so the emails telling people about a change wait. Set one in " +
          "Settings, Notification delivery; they go out once it is set.",
        dedupeKey: "notice:no-channel",
      },
      message: async (id, to, now) => {
        const mail = await db
          .selectFrom("core_notice_mail")
          .select(["recipient_id", "attempts", "created_at", "send_key"])
          .where("id", "=", id)
          .executeTakeFirst();
        const row = mail ? await load(db, mail.recipient_id) : undefined;
        if (!mail || !row || row.notice_state !== "sent" || row.state === "stopped") return null;
        const decided = await contactDecision(db, {
          person: row.person_id,
          channel: "email",
          purpose: "service",
          address: to,
          at: now,
        });
        if (!decided.send) return null;
        // Sent again since, and this one never went: the later one is enough.
        if (mail.send_key !== sendKey(row) && Number(mail.attempts) === 1) return null;
        const fresh = await freshen(db, row, { now, attempted: await handedOver(db, row, id) });
        if (!fresh) return null;
        // Asked for again (an approval, a lost answer): the same words, which it goes by.
        const at = Number(mail.attempts) > 1 ? mail.created_at : now;
        const { said, to: reader, facts } = await saidTo(db, fresh, fresh, at);
        return noticeEmail(said, reader, facts !== null);
      },
    },
  );
}

/**
 * The minute step. `waiting`: what the one read for all host mail said; false reads nothing. The
 * host's own operation writes what follows, before the sends (a notice whose time has come) and
 * after them (who was told).
 */
export async function runNoticesDue(
  deps: NoticeDeps,
  { waiting }: { waiting?: boolean | undefined } = {},
): Promise<{ sent: number; told: number }> {
  if (waiting === false) return { sent: 0, told: 0 };
  const now = (deps.clock?.() ?? new Date()).toISOString();
  const host = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.notices" },
    db: deps.crm,
    ...(deps.integrations ? { integrations: deps.integrations } : {}),
    ...(deps.floor ? { floor: deps.floor } : {}),
    ...(deps.events ? { events: deps.events } : {}),
    ...(deps.clock ? { clock: deps.clock } : {}),
  };
  const started = (await invokeByName("notice.start", {}, host)) as { told: number };
  const mail = await sendMail(deps);
  await sendPhones(deps, now);
  const followed = (await invokeByName("notice.follow", {}, host)) as { told: number };
  return { sent: mail.sent, told: started.told + followed.told };
}
