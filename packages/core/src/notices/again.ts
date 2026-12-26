// A new price's facts, looked at again when its message goes (stage 188, ADR 2481). They were worked
// out when the message was queued, and it can go days later: no email channel yet, quiet hours, a
// person reading it only now. When the whole notice no longer fits they are worked out afresh and
// kept, so the message and the charge stay the same thing and nobody gets less than the notice.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import { loadTimezone } from "../settings.ts";
import {
  dateAfter,
  dayStart,
  judgeRiders,
  type RiseAnswer,
  type RiseFacts,
  type RiseRow,
  soonestStart,
} from "./rise.ts";
import { loadNoticeSettings } from "./settings.ts";
import { loadRise, type NoticePersonRow, rowOf } from "./start.ts";

type Db = Kysely<CoreDatabase>;
type Row = Pick<
  NoticePersonRow,
  "id" | "notice_id" | "subscription_id" | "facts" | "state" | "text_state" | "sends"
>;

const DAY = 86_400_000;

export const factsOf = (row: Pick<NoticePersonRow, "facts">): RiseFacts | null =>
  row.facts === null ? null : (jsonColumn(row.facts) as RiseFacts);

/** Whether somebody told at `at` still gets every day they are due. */
export function wholeNotice(
  facts: RiseFacts,
  rise: Pick<RiseRow, "notice_days" | "leave_days">,
  at: string,
  zone: string,
): boolean {
  return (
    dayStart(soonestStart(at, Number(rise.notice_days), zone), zone) <= facts.on &&
    dateAfter(at, Number(rise.leave_days) + 1, zone) <= facts.leaveBefore
  );
}

/** The same a day later: what was sent before midnight is followed after it. */
export const wasInTime = (
  facts: RiseFacts,
  rise: Pick<RiseRow, "notice_days" | "leave_days">,
  at: string,
  zone: string,
) => wholeNotice(facts, rise, new Date(Date.parse(at) - DAY).toISOString(), zone);

/** One membership judged as if told at `now`; null when it is not on the price any more. */
async function judgeNow(
  db: Db,
  rise: RiseRow,
  subscriptionId: string | null,
  now: string,
  zone: string,
): Promise<RiseAnswer | null> {
  const sub = subscriptionId
    ? await db
        .selectFrom("core_subscription")
        .selectAll()
        .where("id", "=", subscriptionId)
        .executeTakeFirst()
    : undefined;
  if (!sub || sub.ended_at) return null;
  // Joined lately was judged when it was sent.
  const answers = await judgeRiders(db, { ...rise, joined_months: 0 }, [sub], now, zone);
  return answers.get(sub.id) ?? null;
}

/** What somebody reading of the new price only now is told: null when it isn't theirs now. */
export async function factsNow(db: Db, row: Row, now: string): Promise<RiseFacts | null> {
  const facts = factsOf(row);
  const rise = await loadRise(db, row.notice_id);
  if (!facts || !rise) return null;
  const [{ timezone }, { riseOn }] = await Promise.all([loadTimezone(db), loadNoticeSettings(db)]);
  if (!riseOn) return null;
  const answer = await judgeNow(db, rise, row.subscription_id, now, timezone);
  if (answer?.tell !== "now") return null;
  return wholeNotice(facts, rise, now, timezone) ? facts : answer.facts;
}

/**
 * Before a message about a price goes: the row as it now stands, its facts worked out again when
 * they no longer give the whole notice, or null when it must not go. `attempted`: a send with these
 * facts was handed over already and may still arrive, so they are left as they are, and one that
 * arrives too late moves no price (`follow.ts`).
 */
export async function freshen<R extends Row>(
  db: Db,
  row: R,
  { now, attempted }: { now: string; attempted: boolean },
): Promise<R | null> {
  const facts = factsOf(row);
  if (!facts || row.state !== "queued") return row;
  const rise = await loadRise(db, row.notice_id);
  if (!rise) return null;
  const { timezone } = await loadTimezone(db);
  if (wholeNotice(facts, rise, now, timezone) || attempted) return row;
  const { riseOn } = await loadNoticeSettings(db);
  const answer = riseOn ? await judgeNow(db, rise, row.subscription_id, now, timezone) : null;
  const told = answer?.tell === "now" ? { facts: JSON.stringify(answer.facts) } : null;
  const set = told ?? {
    // Told later, with sends of its own, or not at all.
    ...(answer
      ? rowOf(answer, [], now)
      : {
          state: "waiting" as const,
          facts: null,
          app_state: null,
          text_state: null,
          next_at: new Date(Date.parse(now) + DAY).toISOString(),
        }),
    sends: Number(row.sends) + 1,
  };
  const { numUpdatedRows } = await db
    .updateTable("core_notice_person")
    .set(set)
    .where("id", "=", row.id)
    .where("state", "=", "queued")
    .executeTakeFirst();
  return told && Number(numUpdatedRows) ? { ...row, ...told } : null;
}

/** Whether a send with a row's facts was handed over already, `mailId`'s first try aside. */
export async function handedOver(db: Db, row: Row, mailId?: string): Promise<boolean> {
  if (row.text_state === "sending" || row.text_state === "sent") return true;
  const mails = await db
    .selectFrom("core_notice_mail")
    .select(["id", "state", "attempts"])
    .where("recipient_id", "=", row.id)
    .where("state", "in", ["queued", "sending", "waiting", "sent"])
    .execute();
  return mails.some((m) => Number(m.attempts) > (m.id === mailId ? 1 : 0));
}
