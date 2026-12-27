// Routine messages by push (stage 148, ADRs 2080 to 2082): whether a Person has the app, the claim
// that decides each ready push again as it goes, and what becomes of the text that waited for it.
//
// - Reachable (`pushReach`): alerts are set up here and the Person is signed in on the app on a
//   phone that allowed them. Which phones is read again when it goes, never kept on the row.
// - One push row per Person and occasion, to every phone they are signed in on. A phone the
//   platform could not take is tried again each minute for ten minutes under the same key, so the
//   phones that were told are not told twice.
// - A push whose words nobody stands behind is `held`, and stays so: an alert that waited for a
//   person's approval would be old news. Its email waits for them instead, also where the business
//   ticked email off (rows.ts).
// - "Text only without the app": the text waits (`after_push_id`) until the push is taken or not.
//   Taken, it is not sent; anything else and the text is decided on its own, now.
import { type CoreDatabase, flag } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { CHAT_ALERT, CHAT_ALERTS_PER_DAY, chatAlertKind } from "../chat/alerts.ts";
import { contactDecision, registerRefusal } from "../contact/decide.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { type Phone, phonesOf, pushTarget } from "../push/devices.ts";
import { PUSH_RETRY_MS, type PushAnswer, sendPush } from "../push/send.ts";
import { loadRoutineMailSettings, type RoutineKind, routineKinds } from "./index.ts";
import type { Reached } from "./reach.ts";

type Db = Kysely<CoreDatabase>;

/** Pushes a day per Person (stage 30: 5 texts and 20 pushes a day per person). */
export const PUSHES_PER_DAY = 20;
/** How many pushes the send step hands over a call, and how many at once. */
const SEND_BATCH = 200;
const AT_ONCE = 8;
/** A push left `sending` this long was cut off: asked again under its key, which sends nothing twice. */
const STALE_SENDING_MS = 5 * 60_000;
/** The log's words for a text the push made needless. */
export const REACHED_BY_PUSH = "reached by push (text only without the app)";

/** Whether the Person has the app here, or why they cannot be told on it. */
export async function pushReach(db: Db, personId: string): Promise<Reached> {
  if (!(await pushTarget(db))) return { reason: "alerts on the app are not set up here" };
  const phones = await phonesOf(db, { person: personId }, new Date().toISOString());
  if (!phones.length) return { reason: "not signed in on the app with alerts allowed" };
  return { to: "app", key: `push:${personId}` };
}

interface ClaimedPush {
  id: string;
  title: string;
  body: string;
  open: { screen: string; object: string; id: string } | null;
  expiresAt: string | null;
  phones: Phone[];
  /** When one of their phones took it, while another is still tried; null until one has. */
  told: string | null;
  /** When it could first go: it is tried again for `PUSH_RETRY_MS` after. */
  due: string;
}

type Settled =
  | "sent"
  | "off"
  | "stopped"
  | "expired"
  | "over_limit"
  | "no_channel"
  | "failed"
  | "denied";

/** Decided: its words are not kept. */
async function settle(db: Db, id: string, status: Settled, error: string | null, now: string) {
  await db
    .updateTable("core_routine_mail")
    .set({
      status,
      error: error?.slice(0, 1000) ?? null,
      subject: null,
      body: null,
      recipient: "",
      updated_at: now,
      ...(status === "sent" ? { delivered_at: now } : {}),
    })
    .where("id", "=", id)
    .where("status", "in", ["ready", "sending"])
    .execute();
}

/**
 * Claims a push row to send now; null when it is not one to send. Decided again first, as a text
 * is: its kind, its pack's routine messages or its push switched off since (`off`), its moment
 * passed (`expired`), the Person turned these off (`stopped`), no phone left (`no_channel`), or
 * twenty in a day (`over_limit`), counted in the statement that claims it.
 */
async function claim(
  db: Db,
  id: string,
  kinds: ReadonlyMap<string, RoutineKind>,
  now: string,
): Promise<ClaimedPush | null> {
  const row = await db
    .selectFrom("core_routine_mail")
    .selectAll()
    .where("id", "=", id)
    .where("channel", "=", "push")
    .executeTakeFirst();
  if (!row?.recipient_person_id || !flag(row.routine)) return null;
  const stale = new Date(Date.parse(now) - STALE_SENDING_MS).toISOString();
  if (row.status !== "ready" && !(row.status === "sending" && row.updated_at <= stale)) return null;
  const done = async (status: Settled, error: string | null) => {
    // One phone has it already, and only another was still being tried: it was sent.
    if (row.delivered_at !== null) await settle(db, id, "sent", null, now);
    else await settle(db, id, status, error, now);
    return null;
  };
  if (row.until_at !== null && row.until_at <= now) return done("expired", null);
  const chat = row.kind === CHAT_ALERT;
  const kind = chat ? chatAlertKind : kinds.get(row.kind);
  if (!kind?.on || !kind.packOn || !kind.channels.push) return done("off", null);
  const refused = await registerRefusal(db, {
    person: row.recipient_person_id,
    channel: "push",
    purpose: kind.spec.purpose ?? "account",
    kind: kind.id,
  });
  if (refused && !refused.send) return done("stopped", refused.detail);
  const phones = await phonesOf(db, { person: row.recipient_person_id }, now);
  if (!phones.length) return done("no_channel", "not signed in on the app with alerts allowed");
  if (!row.subject) return done("failed", "it has no words");
  const limit = chat ? CHAT_ALERTS_PER_DAY : PUSHES_PER_DAY;
  const day = new Date(Date.parse(now) - 86_400_000).toISOString();
  const claimed = await db
    .updateTable("core_routine_mail")
    .set({ status: "sending", claimed_at: now, updated_at: now })
    .where("id", "=", id)
    .where("status", "=", row.status)
    .where("updated_at", "=", row.updated_at)
    .where((eb) =>
      eb(
        eb
          .selectFrom("core_routine_mail as o")
          .select((o) => o.fn.countAll<number>().as("n"))
          .where("o.channel", "=", "push")
          .where("o.recipient_key", "=", row.recipient_key)
          // Chats have a count of their own: they never use up what a cancelled class needs.
          .where("o.kind", chat ? "=" : "!=", CHAT_ALERT)
          .where("o.claimed_at", ">", day)
          .where("o.id", "!=", id),
        "<",
        limit,
      ),
    )
    .executeTakeFirst();
  if (!Number(claimed.numUpdatedRows)) {
    const same = await db
      .selectFrom("core_routine_mail")
      .select("id")
      .where("id", "=", id)
      .where("status", "=", row.status)
      .where("updated_at", "=", row.updated_at)
      .executeTakeFirst();
    // Unchanged, so it was the day's count that refused it; else another run has it.
    return same ? done("over_limit", `they have had ${limit} alerts today`) : null;
  }
  const screen = kind.spec.open?.screen;
  return {
    id,
    title: row.subject,
    body: row.body ?? "",
    open: screen ? { screen, object: row.record_object, id: row.record_id } : null,
    expiresAt: row.until_at,
    phones,
    told: row.delivered_at,
    due: row.wait_until && row.wait_until > row.created_at ? row.wait_until : row.created_at,
  };
}

/** Records what came of a claimed push; not taken yet, it is ready again until its time is up. */
async function record(
  db: Db,
  row: ClaimedPush,
  answer: PushAnswer,
  now: string,
): Promise<Settled | null> {
  if (answer.status === "sent") {
    await settle(db, row.id, "sent", null, now);
    return "sent";
  }
  const told = row.told !== null || (answer.status === "later" && answer.told === true);
  if (answer.status === "later" && Date.parse(now) < Date.parse(row.due) + PUSH_RETRY_MS) {
    await db
      .updateTable("core_routine_mail")
      .set({
        status: "ready",
        error: answer.why,
        updated_at: now,
        // One phone has it: the message counts as taken, whatever becomes of the others.
        ...(told ? { delivered_at: row.told ?? now } : {}),
      })
      .where("id", "=", row.id)
      .where("status", "=", "sending")
      .execute();
    return null;
  }
  if (told) {
    await settle(db, row.id, "sent", null, now);
    return "sent";
  }
  const status =
    answer.status === "gone" ? "no_channel" : answer.status === "denied" ? "denied" : "failed";
  await settle(db, row.id, status, answer.why, now);
  return status;
}

/**
 * Hands each push that may go now to the push gatekeeper (the minute step, and right after a
 * message is prepared). Never throws for one that could not go: its row says why.
 */
export async function sendReadyPushes(
  deps: { db: Db; integrations: IntegrationRuntime | undefined },
  options: { ids?: readonly string[]; now?: string } = {},
): Promise<{ sent: number; other: number }> {
  const out = { sent: 0, other: 0 };
  if (options.ids && !options.ids.length) return out;
  if (!deps.integrations?.callAsHost) return out;
  const now = options.now ?? new Date().toISOString();
  const stale = new Date(Date.parse(now) - STALE_SENDING_MS).toISOString();
  let query = deps.db
    .selectFrom("core_routine_mail")
    .select("id")
    // Literals, so the planner sees the partial index's own condition (migration 2280).
    .where(sql<boolean>`channel = 'push' AND status IN ('ready', 'sending')`)
    .where((eb) => eb.or([eb("status", "=", "ready"), eb("updated_at", "<=", stale)]))
    .orderBy("updated_at")
    .limit(SEND_BATCH);
  if (options.ids) query = query.where("id", "in", options.ids.slice(0, SEND_BATCH));
  const rows = await query.execute();
  if (!rows.length) return out;
  const target = await pushTarget(deps.db);
  if (!target) {
    // The connection was removed since they were prepared: nothing can take them.
    for (const row of rows) {
      await settle(deps.db, row.id, "no_channel", "alerts on the app are not set up here", now);
      out.other += 1;
    }
    return out;
  }
  const kinds = new Map((await routineKinds(deps.db)).map((k) => [k.id, k]));
  const one = async (id: string) => {
    try {
      const row = await claim(deps.db, id, kinds, now);
      if (!row) return;
      const answer = await sendPush(deps, target, {
        purpose: "push",
        phones: row.phones,
        title: row.title,
        body: row.body,
        open: row.open,
        expiresAt: row.expiresAt,
        key: `routine:${id}`,
      });
      const status = await record(deps.db, row, answer, now);
      if (status === "sent") out.sent += 1;
      else out.other += 1;
    } catch (error) {
      console.warn(
        `routine push ${id}: ${error instanceof Error ? error.message.slice(0, 200) : "failed"}`,
      );
    }
  };
  for (let i = 0; i < rows.length; i += AT_ONCE) {
    await Promise.all(rows.slice(i, i + AT_ONCE).map((row) => one(row.id)));
  }
  return out;
}

/**
 * Decides each text that waited for its push (ADR 2081), once the push is settled: taken (or the
 * Person had their day's alerts), the text is not sent; anything else, the text is asked the one
 * question again and goes now, waits for quiet hours, or is dropped with why.
 */
export async function releaseTextsAfterPush(
  db: Db,
  options: { ids?: readonly string[]; now?: string } = {},
): Promise<number> {
  if (options.ids && !options.ids.length) return 0;
  const now = options.now ?? new Date().toISOString();
  let query = db
    .selectFrom("core_routine_mail as t")
    .leftJoin("core_routine_mail as p", "p.id", "t.after_push_id")
    .select([
      "t.id",
      "t.kind",
      "t.routine",
      "t.recipient_person_id as person",
      "t.until_at",
      "p.status as push",
    ])
    .where(sql<boolean>`t.after_push_id IS NOT NULL AND t.status = 'waiting'`)
    .where((eb) =>
      eb.or([
        eb("p.status", "is", null),
        eb("p.status", "not in", ["ready", "waiting", "sending"]),
      ]),
    )
    .limit(500);
  if (options.ids) query = query.where("t.id", "in", options.ids.slice(0, 500));
  const rows = await query.execute();
  if (!rows.length) return 0;
  const kinds = new Map((await routineKinds(db)).map((k) => [k.id, k]));
  const settings = await loadRoutineMailSettings(db);
  const cleared = { subject: null, body: null, recipient: "" };
  for (const row of rows) {
    const set = (
      status: "ready" | "waiting" | "held" | "off" | "expired" | "stopped" | "no_channel",
      more: { error?: string; wait_until?: string } = {},
    ) =>
      db
        .updateTable("core_routine_mail")
        .set({
          status,
          after_push_id: null,
          updated_at: now,
          ...(status === "ready" || status === "waiting" || status === "held" ? {} : cleared),
          ...more,
        })
        .where("id", "=", row.id)
        .where("status", "=", "waiting")
        .execute();
    if (row.push === "sent" || row.push === "delivered" || row.push === "over_limit") {
      await set("no_channel", { error: REACHED_BY_PUSH });
      continue;
    }
    const kind = kinds.get(row.kind);
    if (!kind?.on || !kind.packOn || !kind.channels.text || !row.person) {
      await set("off");
      continue;
    }
    const decision = await contactDecision(
      db,
      {
        person: row.person,
        channel: "text",
        purpose: kind.spec.purpose ?? "account",
        kind: kind.id,
        moment: row.until_at,
        urgent: kind.spec.urgent === true,
        at: now,
      },
      { settings },
    );
    if (!decision.send) {
      await set(
        decision.reason === "expired"
          ? "expired"
          : decision.reason === "not_textable"
            ? "no_channel"
            : "stopped",
        { error: decision.detail },
      );
    } else if (!flag(row.routine)) await set("held");
    else if (decision.waitUntil) await set("waiting", { wait_until: decision.waitUntil });
    else await set("ready");
  }
  return rows.length;
}
