// The sender the host's queued emails share: a hold's (person-stops/mail.ts) and a health check's
// (health/mail.ts). One sender per row, one idempotency key per send, never tried again when the
// outcome is unknown; what an email says is made when it is sent, and nothing to say cancels it.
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

export interface HostMailKind {
  /** Its queue: the columns every one of them has are read and set here. */
  table: "core_person_stop_mail" | "core_health_mail";
  /** A row's first idempotency key. */
  key: (id: string) => string;
  /** What admins are told, once, while no email channel is set. */
  unset: { title: string; body: string; dedupeKey: string };
  /** What one says now; null when there is nothing to say any more. */
  message: (id: string, at: string) => Promise<{ subject: string; text: string } | null>;
}

/** Sends what is due of one kind: the minute cron's step. `waiting` false reads nothing. */
export async function sendDueHostMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined },
  kind: HostMailKind,
): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  if (options.waiting === false) return run;
  const db = deps.db;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  // The queues have these columns alike; one name stands for all of them to the types.
  const table = kind.table as "core_health_mail";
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
    await adminNotice(db, at, kind.unset);
    return run;
  }
  for (const { id } of due) {
    const claimed = await db
      .updateTable(table)
      .set((eb) => ({
        state: "sending",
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
    const message = await kind.message(id, at);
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
        { attempts: Number(claimed.attempts), now, key: kind.key(id), run },
      ),
    );
  }
  return run;
}
