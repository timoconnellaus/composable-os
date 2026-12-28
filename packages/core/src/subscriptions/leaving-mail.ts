// The host's own emails about what somebody agreed to and about leaving (stage 161, ADR 2215): a
// copy of the terms they joined on, a contract about to end, the last day and every payment until
// it, and staff's answer to a request. Queued in the batch of what they are about, sent as every
// other kind is (agreements/due-mail.ts), and worded when they are sent.
import type { CoreDatabase } from "@composable-os/db";
import { formatDay, formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import {
  businessName,
  type CopyDeps,
  type CopyRun,
  firstNameOf,
  paperCopyAddress,
} from "../agreements/copy.ts";
import { sendDueMail } from "../agreements/due-mail.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import type { SubscriptionRow } from "./events.ts";
import { type LeavingPicture, leavingPicture } from "./leaving.ts";
import { type LeaveTerms, storedLeaveTerms } from "./leaving-terms.ts";

type Db = Kysely<CoreDatabase>;
export type SubscriptionMailKind =
  | "joined"
  | "contract_ends"
  | "leaving"
  | "declined"
  | "pause_agreed"
  | "pause_declined";

const paragraphs = (parts: (string | false | null | undefined)[]) =>
  parts.filter((part): part is string => Boolean(part)).join("\n\n");
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Queues one, once for each thing it is about; nothing for somebody with no address. */
export async function queueSubscriptionMail(
  ctx: HandlerContext,
  row: SubscriptionRow,
  what: SubscriptionMailKind,
  about: string,
): Promise<void> {
  const to =
    (row.payer_person_id ? await paperCopyAddress(ctx.db as Db, row.payer_person_id) : null) ??
    row.email;
  if (!to) return;
  const id = newId("subscriptionMail");
  ctx.write(
    ctx.db
      .insertInto("core_subscription_mail")
      .values({
        id,
        subscription_id: row.id,
        person_id: row.payer_person_id,
        what,
        about,
        to_address: to,
        state: "queued",
        send_key: `subscription:${id}`,
        next_at: ctx.now,
        created_at: ctx.now,
      })
      .onConflict((oc) => oc.doNothing()),
  );
}

const every = (interval: string, count: number) =>
  count === 1 ? `every ${interval}` : `every ${count} ${interval}s`;

/** "2 weeks' notice", as it is said to somebody. */
function noticeWords(terms: LeaveTerms): string | null {
  const { notice } = terms;
  if (!notice) return null;
  return notice.unit === "payments"
    ? `To cancel, you pay ${plural(notice.count, "more payment")} from the day you tell us.`
    : `To cancel, you give ${plural(notice.count, notice.unit.slice(0, -1))} notice.`;
}

function earlyWords(terms: LeaveTerms, currency: string): string | null {
  const { early, reasons } = terms;
  if (!early || early.how === "free") return null;
  const free = reasons.length ? ` It's free with proof for: ${reasons.join(", ")}.` : "";
  if (early.how === "staff") return `To leave before then, ask us.${free}`;
  return early.how === "amount"
    ? `Leaving before then costs ${formatMinor(early.amount, currency)}, or what's left to pay if that's less.${free}`
    : `Leaving before then costs ${early.percent}% of what's left to pay.${free}`;
}

async function messageFor(
  db: Db,
  mail: { subscription_id: string; person_id: string | null; what: string; about: string },
  now: string,
): Promise<{ subject: string; text: string } | null> {
  const row = await db
    .selectFrom("core_subscription")
    .selectAll()
    .where("id", "=", mail.subscription_id)
    .executeTakeFirst();
  if (!row) return null;
  const business = await businessName(db);
  const name = mail.person_id ? await firstNameOf(db, mail.person_id) : "";
  const day = (at: string) => formatDay(at, { zone: business.timezone, weekday: "short" });
  const money = (amount: number) => formatMinor(amount, row.currency);
  const hello = name && `Hi ${name},`;
  const terms = storedLeaveTerms(row.leave_terms);
  const over = row.state === "ended" || row.state === "expired";
  if (mail.what === "joined") {
    const moves =
      row.moves_at && row.then_amount !== null && row.then_interval !== null
        ? `From ${day(row.moves_at)} it's ${money(Number(row.then_amount))} ${every(row.then_interval, Number(row.then_interval_count ?? 1))}.`
        : null;
    return {
      subject: `Your ${row.plan_title} plan at ${business.name}`,
      text: paragraphs([
        hello,
        `You joined ${business.name} on ${row.plan_title}, for ${money(Number(row.amount))} ${every(row.interval, Number(row.interval_count))}.`,
        row.starts_at && row.starts_at > now && `It starts on ${day(row.starts_at)}.`,
        moves,
        row.committed_until &&
          (row.stops_at
            ? `Your contract runs to ${day(row.committed_until)}, and your plan stops then.`
            : `Your contract runs to ${day(row.committed_until)}. After that it carries on until you cancel.`),
        terms && noticeWords(terms),
        terms && row.committed_until && earlyWords(terms, row.currency),
        "You can cancel in your account whenever you like.",
        "Keep this email. It's what you agreed to when you joined.",
      ]),
    };
  }
  if (mail.what === "contract_ends") {
    // Moved on, ended or ending meanwhile: nothing to say.
    if (over || !row.committed_until || mail.about !== `${row.id}:${row.committed_until}`)
      return null;
    if (row.cancel_at || Number(row.cancel_at_period_end)) return null;
    const next = row.stops_at
      ? "Your plan stops then, and nothing more is taken."
      : row.moves_at && row.then_amount !== null && row.then_interval !== null
        ? `From ${day(row.moves_at)} you pay ${money(Number(row.then_amount))} ${every(row.then_interval, Number(row.then_interval_count ?? 1))}.`
        : `It carries on at ${money(Number(row.amount))} ${every(row.interval, Number(row.interval_count))}, with no contract.`;
    return {
      subject: `Your contract at ${business.name} ends on ${day(row.committed_until)}`,
      text: paragraphs([
        hello,
        `Your ${row.plan_title} contract at ${business.name} ends on ${day(row.committed_until)}.`,
        next,
        row.stops_at
          ? "If you'd like to stay, choose a plan in your account or message us."
          : "To change your plan or cancel, open your account.",
        !row.stops_at && terms && noticeWords(terms),
      ]),
    };
  }
  if (mail.what === "pause_agreed" || mail.what === "pause_declined") {
    return pauseAnswered(db, mail.about, { title: row.plan_title, business: business.name, hello });
  }
  const leaving = await db
    .selectFrom("core_subscription_leaving")
    .selectAll()
    .where("id", "=", mail.about)
    .executeTakeFirst();
  if (!leaving) return null;
  if (mail.what === "declined") {
    if (leaving.state !== "declined") return null;
    return {
      subject: `Your ${row.plan_title} plan carries on`,
      text: paragraphs([
        hello,
        `You asked to leave ${row.plan_title} at ${business.name}. We can't agree to that, so your plan carries on as it was.`,
        leaving.answer,
        "Message us if you'd like to talk about it. You can still cancel in your account.",
      ]),
    };
  }
  if (leaving.state !== "leaving" && leaving.state !== "left") return null;
  if (!leaving.ends_at) return null;
  const picture = over ? null : await leavingPicture({ db, now }, row);
  return {
    subject: `Your ${row.plan_title} plan at ${business.name} ends on ${day(leaving.ends_at)}`,
    text: paragraphs([
      hello,
      `Your ${row.plan_title} plan at ${business.name} is cancelled. Your last day is ${day(leaving.ends_at)}.`,
      picture && paymentsLine(picture, leaving, day, money),
      leaving.ends_at > now &&
        "If you change your mind before then, open your account and choose to keep it.",
    ]),
  };
}

/** Staff's answer to somebody who asked to pause. It never says why they asked. */
async function pauseAnswered(
  db: Db,
  askId: string,
  { title, business, hello }: { title: string; business: string; hello: string },
): Promise<{ subject: string; text: string } | null> {
  const ask = await db
    .selectFrom("core_subscription_pause_ask as a")
    .leftJoin("core_subscription_change as c", "c.id", "a.change_id")
    .select([
      "a.state",
      "a.answer",
      "c.pause_from",
      "c.pause_until",
      "c.pause_no_end",
      "c.state as kept",
    ])
    .where("a.id", "=", askId)
    .executeTakeFirst();
  if (ask?.state === "declined") {
    return {
      subject: `Your ${title} plan isn't paused`,
      text: paragraphs([
        hello,
        `You asked to pause ${title} at ${business}. We can't agree to that, so your plan carries on as it was.`,
        ask.answer,
        "Message us if you'd like to talk about it.",
      ]),
    };
  }
  // Refused by the payment provider since: staff see that, and nothing is promised here.
  if (ask?.state !== "agreed" || !ask.pause_until || ask.kept === "lapsed") return null;
  const { timezone } = await businessName(db);
  const day = (at: string) => formatDay(at, { zone: timezone, weekday: "short" });
  return {
    subject: `Your ${title} plan at ${business} is paused`,
    text: paragraphs([
      hello,
      `We've agreed to pause ${title} at ${business}${ask.pause_from ? `, from ${day(ask.pause_from)}` : ""}.`,
      ask.pause_no_end
        ? "It has no set end. Tell us when you're ready to come back."
        : `You're back on ${day(ask.pause_until)}, and your payments start again then.`,
      ask.answer,
      "Open your account to see what it comes to, or to come back early.",
    ]),
  };
}

/** "Payments still to come: …", from the row as it was agreed, not from what leaving costs today. */
function paymentsLine(
  picture: LeavingPicture,
  leaving: { ends_at: string | null; fee: number },
  day: (at: string) => string,
  money: (amount: number) => string,
): string {
  const payments = picture.toCome ?? [];
  const lines = payments.map(
    (p) => `${day(p.at)}: ${money(p.amount)}${p.part ? " (the last days)" : ""}`,
  );
  const fee = Number(leaving.fee);
  if (!lines.length && !fee) return "There is nothing more to pay.";
  return [
    lines.length ? "Payments still to come:" : null,
    ...lines,
    fee > 0
      ? `Leaving fee: ${money(fee)}${lines.length ? ", taken with your last payment" : ""}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Sends the emails that are due: the minute cron's step. */
export async function sendSubscriptionMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  return sendDueMail(
    deps,
    {
      table: "core_subscription_mail",
      noChannel: {
        title: "Emails about memberships are waiting",
        body:
          "No email channel is set, so emails about joining, contracts ending and leaving wait. " +
          "Set one in Settings, Notification delivery; they go out once it is set.",
        dedupeKey: "subscription-mail:no-channel",
      },
      message: async (id, _to, now) => {
        const mail = await deps.db
          .selectFrom("core_subscription_mail")
          .select(["subscription_id", "person_id", "what", "about"])
          .where("id", "=", id)
          .executeTakeFirst();
        return mail ? messageFor(deps.db, mail, now) : null;
      },
    },
    options,
  );
}
