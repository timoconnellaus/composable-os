// A new price called off, for one person or for all of them (stage 188, ADR 2481): the membership
// goes on at what is paid, and whoever was told of the new price is told that theirs stays. A
// payment at the new price that has already been taken is not undone here.
import { jsonColumn } from "@composable-os/db";
import { ConflictError } from "../errors.ts";
import { newId } from "../ids.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { moveUnderWay, writeMove } from "../subscriptions/plan-move.ts";
import type { RiseFacts } from "./rise.ts";
import { channelsOf, type NoticePersonRow, type NoticeRow, startNotice } from "./start.ts";

export async function keepPrices(
  ctx: HandlerContext,
  notice: NoticeRow,
  rows: readonly NoticePersonRow[],
  because: { reason: "kept" | "stopped"; why: string },
): Promise<{ told: number }> {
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
      sub.moves_at === facts.on &&
      Number(sub.then_amount) === facts.to;
    if (moving && facts && sub && facts.on > ctx.now) {
      const open = await moveUnderWay(ctx, sub.id, {
        message: "Another change of their plan is under way. Try again when it is done.",
        rule: "change_open",
      });
      writeMove(
        ctx,
        {
          subscriptionId: sub.id,
          was: facts.from,
          amount: facts.from,
          from: facts.on,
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
    ctx.write(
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
