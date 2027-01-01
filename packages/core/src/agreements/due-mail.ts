// One queue of the host's own emails, sent as each falls due (ADRs 2062, 2202 and 2371): each row is
// claimed by one sender, keeps one idempotency key, and is never tried again when the outcome is
// unknown (host-mail.ts). What a row says is made when it is sent, so one with nothing left to say
// is dropped.
import { sendHostEmail } from "../orders/gateway.ts";
import { emailChannel } from "./ask.ts";
import {
  adminNotice,
  type CopyDeps,
  type CopyRun,
  later,
  OPEN_STATES,
  STALE_MS,
  SWEEP,
} from "./copy.ts";
import { type HostMailSettled, tryHostMail } from "./host-mail.ts";

/** The tables that are such a queue: the same columns for a row's address, state and key. */
export type MailQueueTable =
  | "core_person_stop_mail"
  | "core_owing_mail"
  | "core_warning_mail"
  | "core_health_mail"
  | "core_reward_mail"
  | "core_subscription_mail"
  | "core_notice_mail";

export interface MailQueue {
  table: MailQueueTable;
  /** What admins are told while no email channel is set. */
  noChannel: { title: string; body: string; dedupeKey: string };
  /** What row `id` says to `to` now; null when there is nothing to say any more. */
  message(id: string, to: string, now: string): Promise<{ subject: string; text: string } | null>;
}

/**
 * Sends the rows of `queue` that are due: a minute cron's step. The cron passes `waiting`, what its
 * one read for every kind of host mail said; when that is false nothing is read here.
 */
export async function sendDueMail(
  deps: CopyDeps,
  queue: MailQueue,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  if (options.waiting === false) return run;
  const { db } = deps;
  const { table } = queue;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  const due = await db
    .selectFrom(table)
    .select("id")
    .where("state", "in", [...OPEN_STATES])
    .where("next_at", "<=", at)
    .orderBy("next_at")
    .limit(SWEEP)
    .execute();
  if (!due.length) return run;
  if (!deps.integrations?.callAsHost) {
    run.notSetUp = "the integration host is not reachable here";
    return run;
  }
  const channel = await emailChannel(db);
  if ("problem" in channel) {
    run.notSetUp = channel.problem;
    await adminNotice(db, at, queue.noChannel);
    return run;
  }
  for (const { id } of due) {
    const claimed = await db
      .updateTable(table)
      .set((eb) => ({
        state: "sending" as const,
        claimed_at: at,
        next_at: later(now, STALE_MS),
        attempts: eb("attempts", "+", 1),
      }))
      .where("id", "=", id)
      .where("state", "in", [...OPEN_STATES])
      .where("next_at", "<=", at)
      .returning(["send_key", "attempts", "to_address"])
      .executeTakeFirst();
    if (!claimed) continue;
    const settle = (set: HostMailSettled) =>
      db
        .updateTable(table)
        .set({ claimed_at: null, ...set })
        .where("id", "=", id)
        .where("state", "=", "sending")
        .execute();
    const message = await queue.message(id, claimed.to_address, at);
    if (!message) {
      await settle({ state: "cancelled", next_at: null });
      continue;
    }
    await settle(
      await tryHostMail(
        () =>
          sendHostEmail(deps.integrations, channel.target, {
            to: claimed.to_address,
            subject: message.subject,
            text: message.text,
            idempotencyKey: claimed.send_key,
          }),
        { attempts: Number(claimed.attempts), now, key: claimed.send_key, run },
      ),
    );
  }
  return run;
}
