// A member of staff's notices on their phone (stage 148, ADR 2083). A notice whose type they chose
// for their phone is first put down as `waiting` in the delivery ledger, then sent by this pass:
// at once, or when the business's quiet hours end. Decided again as it goes: one they read
// meanwhile, an approval nobody has to make any more, or one half a day old is not sent.
//
// What shows on a lock screen is the notice's type and its title, never its body. A notice meant
// for the person only (`human_only`, ADR 0643) does not even show its title.
import { type CoreDatabase, flag } from "@composable-os/db";
import { type Kysely, type Selectable, sql } from "kysely";
import { loadAutomationSettings } from "../automations/registry.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { phonesOf, pushTarget } from "../push/devices.ts";
import { type PushOpen, sendPush } from "../push/send.ts";
import { quietUntil } from "../routine-mail/quiet.ts";
import { loadRoutineMailSettings } from "../routine-mail/settings.ts";
import { type DeliveryResult, settleDelivery } from "./ledger.ts";
import { NOTIFICATION_TYPES, type NotificationLink, type NotificationRecord } from "./types.ts";

/** A notice older than this is not put on a phone: longer than any night's quiet hours. */
export const NOTICE_PUSH_MS = 12 * 3_600_000;
const BATCH = 200;
const AT_ONCE = 8;
const TITLE_MAX = 60;
const BODY_MAX = 140;

const clip = (text: string, max: number) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};

function openOf(link: NotificationLink | null): PushOpen | null {
  if (link?.kind === "record") return { screen: "record", object: link.object, id: link.id };
  if (link?.kind === "approval") return { screen: "approvals", id: link.changeSetId };
  return null;
}

/** Sends the notices waiting to go to a phone, unless it is quiet hours. */
export async function sendWaitingNoticePushes(
  deps: {
    db: Kysely<CoreDatabase>;
    integrations: IntegrationRuntime | undefined;
    /** Reads a notice as the other channels do. */
    noticeOf: (row: Selectable<CoreDatabase["core_notifications"]>) => NotificationRecord;
    /** Whether it may still be sent: not private, and an approval still waiting. */
    current: (notice: NotificationRecord) => Promise<boolean>;
  },
  now: string,
): Promise<DeliveryResult[]> {
  const { db } = deps;
  const waiting = await db
    .selectFrom("core_notification_delivery")
    .select(["key", "user_id"])
    // A literal, so the planner sees the partial index's own condition (migration 2280).
    .where(sql<boolean>`status = 'waiting'`)
    .where("channel", "=", "push")
    .orderBy("created_at")
    .orderBy("key")
    .limit(BATCH)
    .execute();
  if (!waiting.length) return [];
  const settings = await loadRoutineMailSettings(db);
  // The zone the business chose for quiet hours, else the one its automations keep.
  const zone = settings.quietZone ?? (await loadAutomationSettings(db)).timezone;
  if (quietUntil(Date.parse(now), zone, settings.quietHours) !== null) return [];
  const target = await pushTarget(db);
  if (!target) return [];
  const one = async ({ key, user_id: user }: (typeof waiting)[number]): Promise<DeliveryResult> => {
    const claimed = await db
      .updateTable("core_notification_delivery")
      .set({ status: "sending" })
      .where("key", "=", key)
      .where("status", "=", "waiting")
      .executeTakeFirst();
    if (!Number(claimed.numUpdatedRows)) return { key, status: "duplicate" };
    const skip = (detail: string) => settleDelivery(db, key, { status: "skipped", detail });
    try {
      // The ledger's key: `n:<notice>:push`.
      const row = await db
        .selectFrom("core_notifications")
        .selectAll()
        .where("id", "=", key.slice(2, -":push".length))
        .executeTakeFirst();
      if (!row || !user || row.user_id !== user) return await skip("The notice is gone");
      if (row.read_at !== null) return await skip("Read already");
      if (row.created_at <= new Date(Date.parse(now) - NOTICE_PUSH_MS).toISOString()) {
        return await skip("Too old to put on a phone");
      }
      const notice = deps.noticeOf(row);
      if (!(await deps.current(notice))) return await skip("Nothing to tell any more");
      const phones = await phonesOf(db, { user }, now);
      if (!phones.length) return await skip("Not signed in on the app with alerts allowed");
      const own = flag(row.human_only);
      const answer = await sendPush(deps, target, {
        purpose: "staff-push",
        phones,
        title: own
          ? "You have a new notice"
          : clip(NOTIFICATION_TYPES[notice.type].label, TITLE_MAX),
        body: own ? "Open the app to read it." : clip(notice.title, BODY_MAX),
        open: openOf(notice.link),
        expiresAt: new Date(Date.parse(row.created_at) + NOTICE_PUSH_MS).toISOString(),
        key,
      });
      if (answer.status === "sent") return await settleDelivery(db, key, { status: "sent" });
      if (answer.status === "later") {
        // Tried again next minute, until the notice is too old.
        await db
          .updateTable("core_notification_delivery")
          .set({ status: "waiting", detail: answer.why })
          .where("key", "=", key)
          .where("status", "=", "sending")
          .execute();
        return { key, status: "pending", detail: answer.why };
      }
      if (answer.status === "gone") return await skip(answer.why);
      return await settleDelivery(db, key, new Error(answer.why));
    } catch (error) {
      return settleDelivery(db, key, error);
    }
  };
  const out: DeliveryResult[] = [];
  for (let i = 0; i < waiting.length; i += AT_ONCE) {
    out.push(...(await Promise.all(waiting.slice(i, i + AT_ONCE).map(one))));
  }
  return out;
}
