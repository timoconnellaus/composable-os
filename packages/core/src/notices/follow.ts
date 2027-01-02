// What came of a notice (stage 188, ADRs 2480 and 2481), each minute: who was told, the new price
// written on a membership once its payer has been, people whose wait is over, and a plan's own
// price on the day it changes.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import { getObject } from "../fields/index.ts";
import { writeValueAt } from "../locations/values.ts";
import type { HandlerContext } from "../operation.ts";
import { updateRecordAsHost } from "../operations/record.ts";
import { currencyDecimals } from "../orders/settings.ts";
import { movingOn } from "../rewards/moving.ts";
import { loadTimezone } from "../settings.ts";
import { moveUnderWay, writeMove } from "../subscriptions/plan-move.ts";
import { priceAt, pricesOf } from "../subscriptions/prices.ts";
import { wasInTime } from "./again.ts";
import { noticesAsRead, peopleAsRead } from "./as-read.ts";
import { judgeRiders, onPayment, type RiseFacts, type RiseRow } from "./rise.ts";
import { NOTICE_MINUTE } from "./send.ts";
import { loadNoticeSettings } from "./settings.ts";
import { channelsOf, loadRise, type NoticePersonRow, queueSends, rowOf, sendKey } from "./start.ts";

const MINUTE = 60_000;
const DAY = 86_400_000;
const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();

const readSub = (ctx: HandlerContext, id: string) =>
  ctx.db.selectFrom("core_subscription").selectAll().where("id", "=", id).executeTakeFirst();

/**
 * Writes the price a payer was told of, for the payment they were told. False when the membership
 * is not as it was when they were told: it is left alone, and staff see it.
 */
async function writeRise(ctx: HandlerContext, rise: RiseRow, row: NoticePersonRow) {
  const sub = row.subscription_id ? await readSub(ctx, row.subscription_id) : undefined;
  const facts = jsonColumn(row.facts) as RiseFacts;
  if (
    !sub ||
    sub.ended_at ||
    Number(sub.amount) !== facts.from ||
    sub.moves_at !== null ||
    sub.price_id !== rise.price_id
  ) {
    return false;
  }
  const open = await moveUnderWay(ctx, sub.id, { message: "", rule: "notice_change_open" }).catch(
    () => "other" as const,
  );
  if (open === "other") return false;
  writeMove(
    ctx,
    {
      subscriptionId: sub.id,
      was: facts.from,
      amount: facts.to,
      from: facts.on,
      priceId: rise.price_id,
      every: facts.every,
    },
    open,
    "new_price",
  );
  return true;
}

/**
 * Whether somebody's sends are all settled, and whether any reached them. A new price has to reach
 * them in writing, with the day they can leave by: an email, a text, or their opening it. An alert
 * has no room for that day, so alone it is not enough.
 */
function outcome(row: NoticePersonRow, mails: readonly string[]) {
  const states = [row.app_state, row.text_state, ...mails].filter((s) => s !== null);
  const written = row.facts === null ? states : [row.text_state, ...mails];
  return {
    reached: written.includes("sent") || row.opened_at !== null,
    open: states.some((s) => s === "queued" || s === "sending" || s === "waiting"),
  };
}

/** Those on their way: told once one channel took it, not told once every one has failed. */
async function followQueued(
  ctx: HandlerContext,
  rows: readonly NoticePersonRow[],
  calledOff: ReadonlySet<string>,
) {
  if (!rows.length) return 0;
  const mails = await ctx.db
    .selectFrom("core_notice_mail")
    .select(["recipient_id", "state", "send_key"])
    .where(
      "recipient_id",
      "in",
      rows.map((r) => r.id),
    )
    .execute();
  const rises = new Map<string, RiseRow | null>();
  let told = 0;
  let zone: string | null = null;
  for (const row of rows) {
    const { reached, open } = outcome(
      row,
      // This send's own: an earlier one said something else.
      mails.flatMap((m) => (m.send_key === sendKey(row) ? [m.state] : [])),
    );
    const set = (
      values: Partial<Pick<NoticePersonRow, "state" | "told_at" | "reason" | "next_at">>,
    ) =>
      ctx.write(
        ctx.db
          .updateTable("core_notice_person")
          .set(values)
          .where("id", "=", row.id)
          .where("state", "=", row.state),
      );
    // Others of their channels still to go keep it looked at.
    const next_at = open ? plus(ctx.now, MINUTE) : null;
    if (row.state !== "queued") {
      set({ next_at });
      continue;
    }
    if (!reached) {
      const reason = row.app_state === "sent" ? "alert_only" : "no_way";
      set(open ? { next_at } : { state: "not_told", reason, next_at: null });
      continue;
    }
    let rise = rises.get(row.notice_id);
    if (rise === undefined) {
      rise = await loadRise(ctx.db, row.notice_id);
      rises.set(row.notice_id, rise);
    }
    // Called off as they were being told of it (they opened it that minute): no price is written.
    if (calledOff.has(row.notice_id) && row.facts !== null) {
      set({ state: "stopped", next_at: null });
      continue;
    }
    // Free time is being added: it is let go of, or its day is known, before a price is written.
    if (row.facts !== null && row.subscription_id) {
      if (await movingOn(ctx.db as Kysely<CoreDatabase>, row.subscription_id)) {
        set({ next_at: plus(ctx.now, MINUTE) });
        continue;
      }
    }
    // It reached them too late to give the whole notice (an approval that took days), or their payments have moved: nobody is
    // charged by it, and Send again starts afresh.
    if (rise && row.facts !== null) {
      zone ??= (await loadTimezone(ctx.db)).timezone;
      const sub = row.subscription_id ? await readSub(ctx, row.subscription_id) : undefined;
      const facts = jsonColumn(row.facts) as RiseFacts;
      if (sub && !wasInTime(facts, sub, rise, ctx.now, zone)) {
        const reason = onPayment(sub, facts.on) ? "late" : "changed_since";
        set({ state: "not_told", reason, next_at });
        continue;
      }
    }
    const kept = rise && row.facts !== null ? await writeRise(ctx, rise, row) : true;
    set({ state: "told", told_at: ctx.now, reason: kept ? null : "changed_since", next_at });
    told += 1;
  }
  return told;
}

/** Those told later, looked at again: told now with the whole notice, or still waiting. */
async function followWaiting(
  ctx: HandlerContext,
  rows: readonly NoticePersonRow[],
  calledOff: ReadonlySet<string>,
) {
  if (!rows.length) return;
  const [{ timezone }, { riseOn }] = await Promise.all([
    loadTimezone(ctx.db),
    loadNoticeSettings(ctx.db),
  ]);
  for (const row of rows) {
    const save = (values: object) =>
      ctx.write(
        ctx.db
          .updateTable("core_notice_person")
          // biome-ignore lint/suspicious/noExplicitAny: a row's own columns, from `rowOf`.
          .set(values as any)
          .where("id", "=", row.id)
          .where("state", "=", "waiting"),
      );
    if (calledOff.has(row.notice_id)) {
      save({ state: "stopped", next_at: null });
      continue;
    }
    const rise = await loadRise(ctx.db, row.notice_id);
    const sub = row.subscription_id ? await readSub(ctx, row.subscription_id) : undefined;
    if (!rise || !sub || sub.ended_at) {
      save({ state: "left_out", reason: "leaving", next_at: null });
      continue;
    }
    // Switched off since: nobody else is told until it is on again.
    if (!riseOn) {
      save({ next_at: plus(ctx.now, DAY) });
      continue;
    }
    // Joined lately was judged when it was sent.
    const answer = (
      await judgeRiders(ctx.db, { ...rise, joined_months: 0 }, [sub], ctx.now, timezone)
    ).get(sub.id);
    if (!answer) continue;
    const notice = await ctx.db
      .selectFrom("core_notice")
      .selectAll()
      .where("id", "=", row.notice_id)
      .executeTakeFirstOrThrow();
    const channels = channelsOf(notice);
    save(rowOf(answer, channels, ctx.now));
    if (answer.tell === "now") {
      // Its own count: one tried before has a first email with that key.
      const sends = Number(row.sends);
      await queueSends(ctx, channels, { id: row.id, personId: row.person_id, sends });
    }
  }
}

/** A plan's own price becomes the new one on its day, for whoever joins from then. */
async function applyRises(ctx: HandlerContext): Promise<void> {
  const due = await ctx.db
    .selectFrom("core_price_rise as r")
    .innerJoin("core_notice as n", "n.id", "r.notice_id")
    .selectAll("r")
    .select("n.state as notice_state")
    .where("r.applied_at", "is", null)
    .where("r.starts_at", "<=", ctx.now)
    .limit(20)
    .execute();
  for (const rise of due) {
    const plan = getObject(rise.plan_object);
    const prices = plan ? pricesOf(plan) : null;
    if (plan && prices && rise.notice_state === "sent") {
      const now = await priceAt(ctx.db, plan, rise.plan_id, rise.price_id, {
        currency: rise.currency,
        location: rise.location_id,
      });
      // Somebody changed it by hand since: what they set stays.
      if (now?.amount === Number(rise.from_amount)) {
        const amount = Number(rise.to_amount) / 10 ** currencyDecimals(rise.currency);
        const { object, declared } = prices;
        if (rise.location_id) {
          writeValueAt(
            ctx,
            { owner: object.name, record: rise.price_id },
            declared.amount,
            rise.location_id,
            amount,
          );
        } else {
          await updateRecordAsHost(ctx, object.name, rise.price_id, { [declared.amount]: amount });
        }
      }
    }
    ctx.write(
      ctx.db
        .updateTable("core_price_rise")
        .set({ applied_at: ctx.now })
        .where("notice_id", "=", rise.notice_id),
    );
  }
}

/** The host step after the sends (`notice.follow`). */
export async function followNotices(ctx: HandlerContext): Promise<{ told: number }> {
  const rows = await (ctx.db as Kysely<CoreDatabase>)
    .selectFrom("core_notice_person")
    .selectAll()
    .where("next_at", "<=", ctx.now)
    .orderBy("next_at")
    .limit(NOTICE_MINUTE)
    .execute();
  // Nobody is told of a price, and none is written, once it is called off or theirs is kept: those
  // rows are held as they are read here until what this writes has landed.
  const priced = rows.filter((r) => r.subscription_id !== null);
  const notices = priced.length
    ? await ctx.db
        .selectFrom("core_notice")
        .select(["id", "state", "stopped_at"])
        .where("id", "in", [...new Set(priced.map((r) => r.notice_id))])
        .execute()
    : [];
  noticesAsRead(ctx, notices);
  peopleAsRead(ctx, priced);
  const calledOff = new Set(notices.flatMap((n) => (n.stopped_at === null ? [] : [n.id])));
  await followWaiting(
    ctx,
    rows.filter((r) => r.state === "waiting"),
    calledOff,
  );
  const told = await followQueued(
    ctx,
    rows.filter((r) => r.state !== "waiting"),
    calledOff,
  );
  await applyRises(ctx);
  return { told };
}
