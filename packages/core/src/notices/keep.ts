// A new price called off, for one person or for all of them (stage 188, ADR 2481): the membership
// goes on at what is paid, and whoever was told of the new price is told that theirs stays. A
// payment at the new price that has already been taken is not undone here.
import { jsonColumn } from "@composable-os/db";
import { sql } from "kysely";
import { ConflictError } from "../errors.ts";
import { newId } from "../ids.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { ERASED } from "../records/erase-subject.ts";
import { priceMoving, writeMove } from "../subscriptions/plan-move.ts";
import { peopleAsRead } from "./as-read.ts";
import type { RiseFacts } from "./rise.ts";
import { channelsOf, type NoticePersonRow, type NoticeRow, startNotice } from "./start.ts";

export async function keepPrices(
  ctx: HandlerContext,
  notice: NoticeRow,
  rows: readonly NoticePersonRow[],
  because: { reason: "kept" | "stopped"; why: string },
): Promise<{ told: number }> {
  // One told of it since, by the minute's step, has a price of theirs to put back: read again.
  peopleAsRead(ctx, rows);
  const tell: string[] = [];
  for (const row of rows) {
    const facts = row.facts === null ? null : (jsonColumn(row.facts) as RiseFacts);
    const sub = row.subscription_id
      ? await ctx.db
          .selectFrom("core_subscription")
          .select(["id", "amount", "price_id", "moves_at", "then_amount", "ended_at"])
          .where("id", "=", row.subscription_id)
          .executeTakeFirst()
      : undefined;
    const one = because.reason === "kept";
    if (
      one &&
      (!sub || sub.ended_at || !["queued", "waiting", "told", "not_told"].includes(row.state))
    ) {
      throw new ConflictError("Their price isn't changing, so there is nothing to keep.", {
        rule: "nothing_to_keep",
      });
    }
    const moving =
      row.state === "told" &&
      facts !== null &&
      sub !== undefined &&
      sub.moves_at !== null &&
      Number(sub.then_amount) === facts.to;
    // Its day is the membership's own: a pause can have moved it since they were told.
    if (moving && facts && sub?.moves_at && sub.moves_at > ctx.now) {
      // A pause set for later, or another change of theirs, goes on as it is.
      const open = await priceMoving(ctx, sub.id);
      writeMove(
        ctx,
        {
          subscriptionId: sub.id,
          was: facts.from,
          amount: facts.from,
          from: sub.moves_at,
          priceId: sub.price_id ?? "",
          every: facts.every,
        },
        open,
        because.why,
      );
      if (row.told_at) tell.push(row.person_id);
    } else if (one && row.state === "told") {
      throw new ConflictError(
        "They already pay the new price. Change what they pay on their own page.",
        { rule: "already_paid" },
      );
    } else if (row.state === "told") continue;
    // They opened it this minute, before it was written down as told: they read the new price.
    else if (row.state === "queued" && facts && row.opened_at) tell.push(row.person_id);
    ctx.write(
      // One held for a person's approval is turned down first, so nobody releases it.
      sql`UPDATE core_pending_action SET
          input = ${JSON.stringify(ERASED)}, reason = ${ERASED}, preview = '[]',
          simulated = ${JSON.stringify({ output: null, records: [] })},
          status = 'rejected', status_reason = 'Rejected: the price is not changing any more',
          decided_by = ${ctx.user.id}, decided_at = ${ctx.now}
        WHERE status = 'pending' AND id IN (SELECT pending_action_id FROM core_notice_mail
          WHERE recipient_id = ${row.id} AND state = 'waiting')`.compile(ctx.db),
      ctx.db
        .updateTable("core_notice_person")
        .set({
          state: "stopped",
          reason: because.reason === "kept" ? "kept" : null,
          app_state: null,
          text_state: null,
          next_at: null,
        })
        .where("id", "=", row.id),
      ctx.db
        .updateTable("core_notice_mail")
        .set({ state: "cancelled", next_at: null })
        .where("recipient_id", "=", row.id)
        .where("state", "in", ["queued", "waiting"]),
    );
    if (one) {
      recordHostChange(ctx, {
        object: "subscription",
        id: row.subscription_id ?? "",
        action: "update",
        after: { keptPrice: true, why: because.why },
      });
    }
  }
  const people = [...new Set(tell)];
  if (people.length) {
    // In the same words to each, by the ways they heard of the new price.
    const stays: NoticeRow = {
      ...notice,
      id: newId("notice"),
      what: "other",
      title: "Your price stays the same",
      words:
        "We told you your price was going up. It isn't: you go on paying what you pay now. " +
        "You don't need to do anything.",
      starts_on: null,
      channels: JSON.stringify(channelsOf(notice)),
      audience: JSON.stringify({ kind: "people", people }),
      audience_label: people.length === 1 ? "1 person" : `${people.length} people`,
      send_at: ctx.now,
      state: "sent",
      sent_at: ctx.now,
      stopped_at: null,
      again_at: null,
      sent_by: ctx.user.id,
      created_at: ctx.now,
    };
    ctx.write(ctx.db.insertInto("core_notice").values(stays));
    await startNotice(ctx, stays, null);
  }
  return { told: people.length };
}
