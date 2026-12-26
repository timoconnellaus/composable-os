// The emails about money owed (stage 160, ADR 2202): one when a payment fails, and those staff send
// from "Owes money". The host's own mail, sent as every other kind is (agreements/due-mail.ts).
//
// The one for a failed payment is worded when it is sent, from what is owed then: paid meanwhile,
// it says nothing. Both end with the provider's page for the payment, where the card is changed or
// another one used. What it says of a fee and of bookings is what the business set.
import type { CoreDatabase } from "@composable-os/db";
import { formatDay, formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { businessName, type CopyDeps, type CopyRun, firstNameOf } from "../agreements/copy.ts";
import { sendDueMail } from "../agreements/due-mail.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { loadOwingHold } from "./hold-settings.ts";
import { debts, totals } from "./owed.ts";

type Db = Kysely<CoreDatabase>;

const paragraphs = (parts: (string | false | null | undefined)[]) =>
  parts.filter((part): part is string => Boolean(part)).join("\n\n");

/** The email for one failed payment; null once it is settled. */
async function failedMessage(
  db: Db,
  owedId: string,
  now: string,
): Promise<{ subject: string; text: string } | null> {
  const owed = await db
    .selectFrom("core_owed_payment")
    .selectAll()
    .where("id", "=", owedId)
    .executeTakeFirst();
  if (!owed || owed.settled_at || !owed.person_id) return null;
  const [business, name, hold, waiting] = await Promise.all([
    businessName(db),
    firstNameOf(db, owed.person_id),
    loadOwingHold(db),
    db
      .selectFrom("core_pending_charge")
      .select(["title", "amount", "currency"])
      .where("rule", "=", "payment_failed")
      .where("occasion", "=", `payment_failed:${owed.provider}:${owed.invoice_ref}`)
      .where("state", "=", "waiting")
      .executeTakeFirst(),
  ]);
  const day = (at: string) => formatDay(at, { zone: business.timezone, weekday: "short" });
  const again = owed.next_attempt_at && owed.next_attempt_at > now ? owed.next_attempt_at : null;
  const holdFrom =
    hold.owingDays === null
      ? null
      : new Date(Date.parse(owed.owed_since) + hold.owingDays * 86_400_000).toISOString();
  return {
    subject: "Your payment didn't go through",
    text: paragraphs([
      name && `Hi ${name},`,
      `Your payment of ${formatMinor(Number(owed.amount), owed.currency)} to ${business.name} ` +
        `for ${owed.title} didn't go through.`,
      owed.pay_url && `Pay now, or use another card:\n${owed.pay_url}`,
      "You can also change your card in your account.",
      again && `If you do nothing, we'll try the same card again on ${day(again)}.`,
      waiting &&
        `${formatMinor(Number(waiting.amount), waiting.currency)} is added to your next payment ` +
          "because this one failed.",
      holdFrom &&
        (holdFrom <= now
          ? "Your bookings are on hold until it's paid."
          : `If it isn't paid by ${day(holdFrom)}, your bookings go on hold until it is.`),
    ]),
  };
}

/** What staff wrote, with a link to pay when there is one. Null when nothing is owed any more. */
async function staffMessage(
  db: Db,
  mail: { person_id: string; words: string | null },
  now: string,
): Promise<{ subject: string; text: string } | null> {
  if (!mail.words) return null;
  const owed = await debts(db, now, [mail.person_id]);
  if (!owed.length) return null;
  const business = await businessName(db);
  const links = owed.flatMap((debt) => (debt.payUrl ? [debt.payUrl] : []));
  return {
    subject: `Your payment to ${business.name}`,
    text: paragraphs([mail.words, links.length > 0 && `Pay here:\n${links.join("\n")}`]),
  };
}

/** The message staff see first and may change. */
export async function owingWords(db: Db, personId: string, now: string): Promise<string | null> {
  const owed = await debts(db, now, [personId]);
  if (!owed.length) return null;
  const { name, timezone } = await businessName(db);
  const who = await firstNameOf(db, personId);
  const amount = totals(owed)
    .map((t) => formatMinor(t.amount, t.currency))
    .join(" and ");
  const since = formatDay(owed[0]?.since, { zone: timezone, weekday: "short" });
  return `Hi ${who}, ${amount} has been owed to ${name} since ${since}. You can pay it or change your card in your account. Message us if you'd like to talk about it.`;
}

/** Queues what staff wrote to someone who owes money, in the calling operation's batch. */
export function queueOwingMessage(
  ctx: HandlerContext,
  message: { personId: string; to: string; words: string },
): string {
  const id = newId("owingMail");
  ctx.write(
    ctx.db.insertInto("core_owing_mail").values({
      id,
      person_id: message.personId,
      what: "staff",
      to_address: message.to,
      words: message.words,
      sent_by: ctx.user.id,
      state: "queued",
      send_key: `owing:${id}`,
      next_at: ctx.now,
      created_at: ctx.now,
    }),
  );
  return id;
}

/** Sends the emails that are due: the minute cron's step. */
export async function sendOwingMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  return sendDueMail(
    deps,
    {
      table: "core_owing_mail",
      noChannel: {
        title: "Emails about failed payments are waiting",
        body:
          "No email channel is set, so emails telling people their payment didn't go through wait. " +
          "Set one in Settings, Notification delivery; they go out once it is set.",
        dedupeKey: "owing:no-channel",
      },
      message: async (id, _to, now) => {
        const mail = await deps.db
          .selectFrom("core_owing_mail")
          .select(["what", "owed_id", "person_id", "words"])
          .where("id", "=", id)
          .executeTakeFirst();
        if (!mail) return null;
        if (mail.what === "staff") return staffMessage(deps.db, mail, now);
        return mail.owed_id ? failedMessage(deps.db, mail.owed_id, now) : null;
      },
    },
    options,
  );
}
