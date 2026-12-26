// Alerts for new chat messages on the app (ADR 2192), for a group's chat and a private one alike.
// They go as routine pushes do (stage 148): the same phones, quiet hours, retries, log and the
// person's own "off". What is different is here: no pack's declaration and no approval, because the
// words are the host's and carry nothing anybody wrote; a day's limit of their own, so a busy chat
// never uses up the alerts a cancelled class needs; and one waiting alert a chat, so the end of
// quiet hours says once that there is something new.
import type { CoreDatabase } from "@composable-os/db";
import type { RoutineMailKindManifest } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { loadAutomationSettings } from "../automations/registry.ts";
import { contactDecision } from "../contact/decide.ts";
import { newId } from "../ids.ts";
import type { RoutineKind } from "../routine-mail/kinds.ts";
import { loadRoutineMailSettings } from "../routine-mail/settings.ts";

type Db = Kysely<CoreDatabase>;

/** The kind on the log and in the register of who turned what off. No extension can take it. */
export const CHAT_ALERT = "core.chatMessage";
/** The most chat alerts one person gets in a day, counted apart from every other alert. */
export const CHAT_ALERTS_PER_DAY = 50;
/** An alert not sent within this long is old news. */
const KEPT_FOR_MS = 24 * 3_600_000;

/** The kind as the send path reads one. Not in Settings, Messages: each chat has its own choice. */
export const chatAlertKind: RoutineKind = {
  id: CHAT_ALERT,
  extensionId: "core",
  extensionLabel: "The host",
  name: "chatMessage",
  spec: {
    label: "Chat messages",
    description: "Someone wrote in a chat.",
    purpose: "account",
    open: { screen: "chats" },
  } as unknown as RoutineMailKindManifest,
  on: true,
  packOn: true,
  host: true,
  channels: { email: false, text: false, push: true },
};

export interface ChatAlert {
  /** The message: nobody is told of it twice. */
  message: string;
  /** What pressing the alert opens: the group, or the conversation. */
  about: { object: string; id: string };
  title: string;
  body: string;
  people: readonly string[];
  now: string;
}

/**
 * Keeps an alert for each person who has the app, and gives the ids of those to send now. Those
 * inside quiet hours wait for the minute step.
 */
export async function keepChatAlerts(db: Db, input: ChatAlert): Promise<string[]> {
  const people = [...new Set(input.people)];
  if (!people.length) return [];
  const kept = await loadRoutineMailSettings(db);
  // As staff's alerts are (notifications/push.ts): no zone set for quiet hours, the business's own.
  const settings = {
    ...kept,
    quietZone: kept.quietZone ?? (await loadAutomationSettings(db)).timezone,
  };
  const ready: string[] = [];
  for (const person of people) {
    const decided = await contactDecision(
      db,
      { person, channel: "push", purpose: "account", kind: CHAT_ALERT, at: input.now },
      { settings },
    );
    if (!decided.send) continue;
    if (decided.waitUntil) {
      const waiting = await db
        .selectFrom("core_routine_mail")
        .select("id")
        .where("kind", "=", CHAT_ALERT)
        .where("recipient_person_id", "=", person)
        .where("record_id", "=", input.about.id)
        .where("status", "=", "waiting")
        .executeTakeFirst();
      if (waiting) continue;
    }
    const id = newId("routineMail");
    const from = decided.waitUntil ?? input.now;
    const made = await db
      .insertInto("core_routine_mail")
      .values({
        id,
        kind: CHAT_ALERT,
        message: "new",
        extension_id: "core",
        record_object: input.about.object,
        record_id: input.about.id,
        channel: "push",
        recipient: decided.to,
        recipient_rule: "person",
        recipient_person_id: person,
        recipient_key: decided.key,
        trigger_type: "host",
        idempotency_key: `chat:${input.message}:${person}`,
        routine: 1,
        status: decided.waitUntil ? "waiting" : "ready",
        subject: input.title.slice(0, 60),
        body: input.body.slice(0, 140),
        wait_until: decided.waitUntil ?? null,
        until_at: new Date(Date.parse(from) + KEPT_FOR_MS).toISOString(),
        created_at: input.now,
        updated_at: input.now,
      })
      .onConflict((oc) => oc.column("idempotency_key").doNothing())
      .executeTakeFirst();
    if (!decided.waitUntil && Number(made.numInsertedOrUpdatedRows ?? 0) > 0) ready.push(id);
  }
  return ready;
}
