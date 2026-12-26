// The emails about proof and about a price that is going to change (stage 170, ADRs 2301, 2302): a
// yes, a no with why, four weeks before a proof ends, and before a membership's price changes. The
// host's own mail, sent as a hold's is (person-stops/mail.ts): one row a send, one idempotency key,
// never tried again when the outcome is unknown.
//
// A child is not written to: their parents or guardians are. A change of price goes to who pays.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import { formatDay, formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { emailChannel } from "../agreements/ask.ts";
import {
  adminNotice,
  businessName,
  type CopyDeps,
  type CopyRun,
  firstNameOf,
  later,
  OPEN_STATES,
  STALE_MS,
  SWEEP,
} from "../agreements/copy.ts";
import { type HostMailSettled, tryHostMail } from "../agreements/host-mail.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { sendHostEmail } from "../orders/gateway.ts";
import { stopRecipients } from "../person-stops/mail.ts";
import { loadTimezone } from "../settings.ts";
import type { PriceInterval } from "../subscriptions/prices.ts";

type Db = Kysely<CoreDatabase>;
export type OfferMailWhat = "proof_approved" | "proof_refused" | "proof_ending" | "price_changing";

const mailKey = (mailId: string) => `offer:${mailId}`;

function queue(
  ctx: HandlerContext,
  mail: { personId: string; what: OfferMailWhat; about: string; to: string; detail?: unknown },
): void {
  const id = newId("offerMail");
  ctx.write(
    ctx.db.insertInto("core_offer_mail").values({
      id,
      person_id: mail.personId,
      what: mail.what,
      about_id: mail.about,
      detail: mail.detail === undefined ? null : JSON.stringify(mail.detail),
      to_address: mail.to,
      state: "queued",
      send_key: mailKey(id),
      next_at: ctx.now,
      created_at: ctx.now,
    }),
  );
}

/** Queues an email about a proof to its person, or a child's parents. */
export async function queueProofMail(
  ctx: HandlerContext,
  what: Exclude<OfferMailWhat, "price_changing">,
  proof: { id: string; personId: string },
): Promise<void> {
  const { to } = await stopRecipients(ctx.db, proof.personId);
  for (const { address } of to) {
    queue(ctx, { personId: proof.personId, what, about: proof.id, to: address });
  }
}

interface PaidEvery {
  amount: number;
  interval: PriceInterval;
  count: number;
}

export interface PriceChange {
  from: PaidEvery;
  to: PaidEvery;
  /** The first payment at the new price. */
  on: string;
  /** The offer or price it is about. */
  title: string;
  currency: string;
  plan: string;
  holderId: string | null;
}

/** Queues the email that says what the next payment will be, to who pays. */
export async function queuePriceMail(
  ctx: HandlerContext,
  sub: {
    id: string;
    email: string | null;
    payer_person_id: string | null;
    holder_person_id: string | null;
    plan_title: string;
    currency: string;
  },
  change: Pick<PriceChange, "from" | "to" | "on" | "title">,
): Promise<void> {
  if (!sub.email || !sub.payer_person_id) return;
  const stays =
    change.from.amount === change.to.amount &&
    change.from.interval === change.to.interval &&
    change.from.count === change.to.count;
  const last = stays
    ? await ctx.db
        .selectFrom("core_offer_mail")
        .select("state")
        .where("about_id", "=", sub.id)
        .where("what", "=", "price_changing")
        .where("state", "!=", "cancelled")
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(1)
        .executeTakeFirst()
    : undefined;
  // One still waiting to go says an older price: this one says it now.
  ctx.write(
    ctx.db
      .updateTable("core_offer_mail")
      .set({ state: "cancelled", next_at: null })
      .where("about_id", "=", sub.id)
      .where("what", "=", "price_changing")
      .where("state", "=", "queued"),
  );
  // It stays as it was. Where no email said otherwise, there is nothing to put right.
  if (stays && (!last || last.state === "queued")) return;
  queue(ctx, {
    personId: sub.payer_person_id,
    what: "price_changing",
    about: sub.id,
    to: sub.email,
    detail: {
      ...change,
      currency: sub.currency,
      plan: sub.plan_title,
      holderId: sub.holder_person_id === sub.payer_person_id ? null : sub.holder_person_id,
    } satisfies PriceChange,
  });
}

const EVERY: Record<PriceInterval, [string, string]> = {
  week: ["a week", "weeks"],
  month: ["a month", "months"],
  year: ["a year", "years"],
};

/** "$38.00 every 2 weeks", "$50.00 a month". */
export const priceWords = (price: PaidEvery, currency: string): string => {
  const [one, many] = EVERY[price.interval];
  const money = formatMinor(price.amount, currency);
  return price.count === 1 ? `${money} ${one}` : `${money} every ${price.count} ${many}`;
};

/** What someone's plans go to when a proof of this kind ends, as one line each. */
async function plansAfter(db: Db, personId: string, kindId: string): Promise<string[]> {
  const rows = await db
    .selectFrom("core_subscription_deal as d")
    .innerJoin("core_subscription as s", "s.id", "d.subscription_id")
    .select([
      "d.holds",
      "d.usual_amount",
      "d.usual_interval",
      "d.usual_interval_count",
      "s.plan_title",
      "s.amount",
      "s.interval",
      "s.interval_count",
      "s.currency",
    ])
    .where("s.holder_person_id", "=", personId)
    .where("s.state", "in", ["trialing", "active", "past_due"])
    .where("d.state", "=", "running")
    .where("d.holds", "is not", null)
    .execute();
  return rows.flatMap((row) => {
    const holds = jsonColumn(row.holds) as { proofs?: string[] };
    if (!holds.proofs || (holds.proofs.length && !holds.proofs.includes(kindId))) return [];
    if (Number(row.usual_amount) === Number(row.amount)) return [];
    const from = {
      amount: Number(row.amount),
      interval: row.interval,
      count: Number(row.interval_count),
    };
    const to = {
      amount: Number(row.usual_amount),
      interval: row.usual_interval,
      count: Number(row.usual_interval_count),
    };
    return [
      `${row.plan_title} would then go from ${priceWords(from, row.currency)} to ${priceWords(to, row.currency)}, from the next payment.`,
    ];
  });
}

interface MailRow {
  person_id: string;
  what: OfferMailWhat;
  about_id: string;
  detail: unknown;
}

/** What one email says, made when it is sent; null when it is no longer true. */
async function messageOf(
  db: Db,
  mail: MailRow,
  to: string,
): Promise<{ subject: string; text: string } | null> {
  const business = await businessName(db);
  const { timezone } = await loadTimezone(db);
  const day = (value: string) => formatDay(value, { zone: timezone, month: "long" });
  if (mail.what === "price_changing") {
    const change = jsonColumn(mail.detail) as PriceChange;
    const holder = change.holderId ? await firstNameOf(db, change.holderId) : "";
    const whose = holder ? `${holder}'s` : "Your";
    const { from, to } = change;
    if (from.amount === to.amount && from.interval === to.interval && from.count === to.count) {
      return {
        subject: `${whose} ${change.plan} price isn't changing`,
        text: [
          `We wrote to say the price of ${whose === "Your" ? "your" : whose} ${change.plan} at ${business.name} would change on ${day(change.on)}. It won't.`,
          `It stays at ${priceWords(to, change.currency)}, the ${change.title} price.`,
        ].join("\n\n"),
      };
    }
    return {
      subject: `${whose} ${change.plan} price changes on ${formatDay(change.on, { zone: timezone })}`,
      text: [
        `${whose} ${change.plan} at ${business.name} is ${priceWords(change.from, change.currency)} now.`,
        `From ${day(change.on)} it will be ${priceWords(change.to, change.currency)}.`,
        change.to.amount < change.from.amount
          ? `This is the ${change.title} price.`
          : `The ${change.title} price doesn't apply to the payments after that. Message us if you think it should.`,
      ].join("\n\n"),
    };
  }
  const proof = await db
    .selectFrom("core_person_proof as p")
    .innerJoin("core_proof_kind as k", "k.id", "p.kind_id")
    .select(["p.state", "p.good_until", "p.words", "p.kind_id", "k.name"])
    .where("p.id", "=", mail.about_id)
    .executeTakeFirst();
  if (!proof) return null;
  const recipients = await stopRecipients(db, mail.person_id);
  if (!recipients.to.some((r) => r.address === to)) return null;
  const child = recipients.child ? (await firstNameOf(db, mail.person_id)) || "Your child" : null;
  const whose = child ? `${child}'s` : "Your";
  if (mail.what === "proof_refused") {
    if (proof.state !== "refused") return null;
    return {
      subject: `We couldn't accept ${child ? `${child}'s` : "your"} card`,
      text: [
        `We checked the card sent for ${proof.name} prices at ${business.name} and couldn't accept it.`,
        proof.words ?? "",
        "You can show us another card at the desk, or ask us to check it from your account.",
      ]
        .filter(Boolean)
        .join("\n\n"),
    };
  }
  if (proof.state !== "approved" || !proof.good_until) return null;
  const until = day(String(proof.good_until));
  if (mail.what === "proof_approved") {
    return {
      subject: `${whose} card is approved`,
      text: `${proof.name} prices at ${business.name} are ${child ? `${child}'s` : "yours"} until ${until}. You'll see them when you choose a membership or a pass.`,
    };
  }
  const plans = await plansAfter(db, mail.person_id, proof.kind_id);
  return {
    subject: `${whose} ${proof.name} prices end on ${until}`,
    text: [
      `${whose} card for ${proof.name} prices at ${business.name} is good until ${until}.`,
      "To keep the price, show us the new card at the desk before then.",
      ...plans,
    ].join("\n\n"),
  };
}

/**
 * Sends the emails that are due: the minute cron's step. The cron passes `waiting`, what its one
 * read for every kind of host mail said; when that is false nothing is read here.
 */
export async function sendOfferMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  if (options.waiting === false) return run;
  const db = deps.db;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  const due = await db
    .selectFrom("core_offer_mail")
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
    await adminNotice(db, at, {
      title: "Emails about prices are waiting",
      body:
        "No email channel is set, so emails telling people their proof was checked, or that their " +
        "price is about to change, wait. Set one in Settings, Notification delivery; they go out " +
        "once it is set.",
      dedupeKey: "offer-mail:no-channel",
    });
    return run;
  }
  for (const { id } of due) {
    const claimed = await db
      .updateTable("core_offer_mail")
      .set((eb) => ({
        state: "sending",
        claimed_at: at,
        next_at: later(now, STALE_MS),
        attempts: eb("attempts", "+", 1),
      }))
      .where("id", "=", id)
      .where("state", "in", [...OPEN_STATES])
      .where("next_at", "<=", at)
      .returning(["person_id", "what", "about_id", "detail", "send_key", "attempts", "to_address"])
      .executeTakeFirst();
    if (!claimed) continue;
    const settle = (set: HostMailSettled) =>
      db
        .updateTable("core_offer_mail")
        .set({ claimed_at: null, ...set })
        .where("id", "=", id)
        .where("state", "=", "sending")
        .execute();
    const message = await messageOf(db, claimed, claimed.to_address);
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
        { attempts: Number(claimed.attempts), now, key: mailKey(id), run },
      ),
    );
  }
  return run;
}
