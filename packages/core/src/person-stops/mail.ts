// The emails of a hold (stage 146, ADR 2062): one when it starts, with the words staff read and may
// change first, and one when it is over. The host's own mail, sent as an ask of a parent is
// (agreements/ask.ts): one sender per row, one idempotency key per send, never tried again when the
// outcome is unknown.
//
// Both rows are written with the hold. The second waits for the hold's end, or for staff to end it,
// and says nothing when another hold still stops them: that one tells them in its turn. A hold ends
// on its minute whether or not any email goes.
//
// A child is not written to: their parents or guardians are, those linked when it is sent.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { guardiansToAsk } from "../agreements/ask.ts";
import {
  businessName,
  type CopyDeps,
  type CopyRun,
  firstNameOf,
  paperCopyAddress,
} from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { sendDueMail } from "../agreements/due-mail.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { personMay, type StopCovers, untilDay } from "./may.ts";

type Db = Kysely<CoreDatabase>;

export interface StopRecipients {
  /** The Person is a child: their parents or guardians are told. */
  child: boolean;
  to: { personId: string; name: string; address: string }[];
}

/** Who an email about a hold on `personId` goes to now; nobody when the host holds no address. */
export async function stopRecipients(db: Db, personId: string): Promise<StopRecipients> {
  const facts = await personFacts(db, personId);
  if (!facts.exists || facts.inTrash) return { child: false, to: [] };
  if (isMinor(facts)) {
    const guardians = await guardiansToAsk(db, personId);
    return {
      child: true,
      to: guardians.flatMap((g) =>
        g.to ? [{ personId: g.personId, name: g.name, address: g.to }] : [],
      ),
    };
  }
  const address = await paperCopyAddress(db, personId);
  return {
    child: false,
    to: address ? [{ personId, name: await firstNameOf(db, personId), address }] : [],
  };
}

/** The message staff see first and may change. It never holds the private note. */
export function startMessage(hold: {
  /** The child's first name, when it goes to a parent. */
  child: string | null;
  covers: StopCovers;
  until: string | null;
  words: string | null;
  cancelled: number;
  now: string;
  zone: string;
}): string {
  const whose = hold.child ? `${hold.child}'s` : "Your";
  const who = hold.child ?? "You";
  const until = hold.until ? ` until ${untilDay(hold.until, hold.now, hold.zone)}` : "";
  const first =
    hold.covers === "door"
      ? `${who} can't come in${until || " for now"}.`
      : `${whose} bookings are on hold${until}${hold.covers === "both" ? ", and you can't come in until then" : ""}.`;
  const reason = hold.words?.trim();
  return [
    !hold.until && hold.covers === "both"
      ? `${whose} bookings are on hold, and ${hold.child ?? "you"} can't come in for now.`
      : hold.covers === "both" && hold.child
        ? `${whose} bookings are on hold${until}, and ${hold.child} can't come in until then.`
        : first,
    reason ? (/[.!?]$/.test(reason) ? reason : `${reason}.`) : "",
    hold.cancelled
      ? `We've cancelled ${hold.cancelled > 1 ? `the ${hold.cancelled} bookings` : "the booking"} ${hold.child ?? "you"} had in that time.`
      : "",
    hold.until ? "Everything comes back by itself." : "",
    "Message us if you'd like to talk about it.",
  ]
    .filter(Boolean)
    .join(" ");
}

export const stopMailKey = (mailId: string) => `person-stop:${mailId}`;

/**
 * Queues both emails of a hold, in the batch that sets it. No `words`: only the one that says it is
 * over, for a suspension, whose warning tells them itself (stage 180).
 */
export function queueStopMail(
  ctx: HandlerContext,
  hold: { id: string; personId: string; endsAt: string | null },
  to: StopRecipients["to"],
  words: string | null,
): void {
  for (const { address } of to) {
    for (const what of words === null ? (["over"] as const) : (["started", "over"] as const)) {
      const id = newId("personStopMail");
      ctx.write(
        ctx.db.insertInto("core_person_stop_mail").values({
          id,
          stop_id: hold.id,
          person_id: hold.personId,
          what,
          to_address: address,
          words: what === "started" ? words : null,
          state: "queued",
          send_key: stopMailKey(id),
          next_at: what === "started" ? ctx.now : hold.endsAt,
          created_at: ctx.now,
        }),
      );
    }
  }
}

/** Staff ended a hold: its second email is due now, and neither goes if the first never went. */
export function queueStopOver(ctx: HandlerContext, stopId: string): void {
  ctx.write(
    sql`UPDATE core_person_stop_mail SET state = 'cancelled', next_at = NULL
      WHERE stop_id = ${stopId} AND state = 'queued' AND to_address IN (
        SELECT m.to_address FROM core_person_stop_mail m
        WHERE m.stop_id = ${stopId} AND m.what = 'started' AND m.state = 'queued' AND m.attempts = 0)`.compile(
      ctx.db,
    ),
    sql`UPDATE core_person_stop_mail SET next_at = ${ctx.now}
      WHERE stop_id = ${stopId} AND what = 'over' AND state = 'queued'`.compile(ctx.db),
  );
}

/** What one email says, made when it is sent; null when there is nothing to say any more. */
async function stopMessage(
  db: Db,
  mail: { stop_id: string; person_id: string; what: "started" | "over"; words: string | null },
  to: string,
  now: string,
): Promise<{ subject: string; text: string } | null> {
  const stop = await db
    .selectFrom("core_person_stop")
    .select(["covers", "ends_at", "ended_at"])
    .where("id", "=", mail.stop_id)
    .executeTakeFirst();
  if (!stop) return null;
  const over = Boolean(stop.ended_at) || Boolean(stop.ends_at && stop.ends_at <= now);
  const recipients = await stopRecipients(db, mail.person_id);
  if (!recipients.to.some((r) => r.address === to)) return null;
  const child = recipients.child ? (await firstNameOf(db, mail.person_id)) || "Your child" : null;
  const whose = child ? `${child}'s` : "Your";
  const You = child ?? "You";
  if (mail.what === "started") {
    if (over || !mail.words) return null;
    return {
      subject:
        stop.covers === "door" ? `${You} can't come in for now` : `${whose} bookings are on hold`,
      text: mail.words,
    };
  }
  if (!over) return null;
  const may = await personMay(db, mail.person_id, now);
  const book = stop.covers !== "door" && may.book;
  const comeIn = stop.covers !== "bookings" && may.comeIn;
  if (!book && !comeIn) return null;
  const what = book && comeIn ? "book and come in" : book ? "book" : "come in";
  const business = await businessName(db);
  return {
    subject: `${You} can ${what} again`,
    text: `${You} can ${what} again at ${business.name}.`,
  };
}

/**
 * Sends the hold emails that are due: the minute cron's step. The cron passes `waiting`, what its
 * one read for every kind of host mail said; when that is false nothing is read here.
 */
export async function sendPersonStopMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  return sendDueMail(
    deps,
    {
      table: "core_person_stop_mail",
      noChannel: {
        title: "Emails about bookings on hold are waiting",
        body:
          "No email channel is set, so emails telling people their bookings are on hold wait. Set " +
          "one in Settings, Notification delivery; they go out once it is set.",
        dedupeKey: "person-stop:no-channel",
      },
      message: async (id, to, now) => {
        const mail = await deps.db
          .selectFrom("core_person_stop_mail")
          .select(["stop_id", "person_id", "what", "words"])
          .where("id", "=", id)
          .executeTakeFirst();
        return mail ? stopMessage(deps.db, mail, to, now) : null;
      },
    },
    options,
  );
}
