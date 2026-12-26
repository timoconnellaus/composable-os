// The host's own emails about a family (stage 163, ADRs 2230 to 2234), sent as a hold's are
// (person-stops/mail.ts): a row in the batch that makes it due, one sender, one idempotency key per
// send, never tried again when the outcome is unknown. The words are made when it is sent, so an
// email that has nothing true to say any more does not go.
//
//   sign        a link for a parent or guardian to read and sign, to the address the child gave
//   signed      to the child who asked: they signed, you can join
//   added       to a parent: staff linked the child they asked about
//   too_old     to who pays: a birthday too old for the plan, what happens and at what price
//   turning_18  to each parent and the child: the parent's access ends that day
//   turned_18   the same, on the day
//   guest       to somebody a buyer booked a place for: their own link (stage 183, ADR 2433)
import { formatDay } from "@composable-os/sdk/display";
import { emailChannel } from "../agreements/ask.ts";
import {
  adminNotice,
  businessName,
  type CopyDeps,
  type CopyRun,
  firstNameOf,
  later,
  OPEN_STATES,
  oneLine,
  STALE_MS,
  SWEEP,
} from "../agreements/copy.ts";
import { type HostMailSettled, tryHostMail } from "../agreements/host-mail.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { sendHostEmail } from "../orders/gateway.ts";
import { bookedWords, placeTitle } from "../orders/guest-words.ts";
import { formatMoney } from "../orders/orders.ts";
import { everyWords } from "../subscriptions/changes.ts";
import { mailName } from "./names.ts";

type Db = CopyDeps["db"];
type What = "sign" | "signed" | "added" | "too_old" | "turning_18" | "turned_18" | "guest";

const mailKey = (id: string) => `family:${id}`;

/** Queues one email in the calling batch: once for each thing it is about and address. */
export function queueFamilyMail(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  mail: {
    what: What;
    childId: string;
    personId: string | null;
    /** The signing, request, birthday or link it is about. */
    subjectId: string;
    to: string;
    token?: string;
  },
): string {
  const id = newId("familyMail");
  ctx.write(
    ctx.db
      .insertInto("core_family_mail")
      .values({
        id,
        what: mail.what,
        child_id: mail.childId,
        person_id: mail.personId,
        subject_id: mail.subjectId,
        to_address: mail.to,
        token: mail.token ?? null,
        state: "queued",
        send_key: mailKey(id),
        next_at: ctx.now,
        created_at: ctx.now,
      })
      .onConflict((oc) => oc.columns(["what", "subject_id", "to_address"]).doNothing()),
  );
  return id;
}

/** The page a parent or guardian signs on, on the host's own address. */
export const signingUrl = (origin: string, id: string, token: string) =>
  `${origin.replace(/\/+$/, "")}/sign/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`;

/** The page a guest reads and signs on for themselves, on the host's own address. */
export const guestUrl = (origin: string, id: string, token: string) =>
  `${origin.replace(/\/+$/, "")}/guest/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`;

interface Mail {
  what: What;
  child_id: string;
  person_id: string | null;
  subject_id: string;
  to_address: string;
  token: string | null;
}

/** The day something happens, as it is said to them: "4 May 2027". */
export const dayWords = (at: string, zone: string) => formatDay(at, { zone, year: true });

/** What happens to a plan they are too old for, in one sentence. */
export function tooOldWords(
  step: {
    plan_title: string;
    age: number;
    birthday: string;
    what: "move" | "end" | "ask";
    happens_at: string;
    to_plan_title: string | null;
    to_amount: number | null;
    to_interval: string | null;
    to_interval_count: number | null;
  },
  who: { name: string; self: boolean; currency: string; zone: string },
): string {
  const day = dayWords(step.birthday, who.zone);
  const turns = who.self
    ? `You turn ${step.age} on ${day}.`
    : `${who.name} turns ${step.age} on ${day}.`;
  const happens = dayWords(step.happens_at, who.zone);
  const later = happens !== day;
  if (step.what === "end") {
    return later
      ? `${turns} ${step.plan_title} ends on ${happens}, when what is paid runs out.`
      : `${turns} ${step.plan_title} ends then.`;
  }
  if (step.what === "move" && step.to_plan_title) {
    // What it costs is for whoever pays: to anyone else it comes without an amount.
    const price =
      step.to_amount === null
        ? ""
        : `, ${formatMoney(step.to_amount, who.currency)} every ${everyWords(step.to_interval, Number(step.to_interval_count ?? 1))},`;
    return `${turns} ${who.self ? "You move" : "They move"} to ${step.to_plan_title}${price} ${later ? `on ${happens}, when what is paid runs out` : "then"}.`;
  }
  return `${turns} That is too old for ${step.plan_title}.`;
}

async function message(
  db: Db,
  mail: Mail,
  now: string,
  origin: () => Promise<string | null>,
): Promise<{ subject: string; text: string } | "wait" | null> {
  if (mail.what === "guest") return guestMessage(db, mail, now, origin);
  const [business, name] = await Promise.all([businessName(db), firstNameOf(db, mail.child_id)]);
  const child = mailName(name, "Your child");
  if (mail.what === "sign") {
    const signing = await db
      .selectFrom("core_guardian_signing")
      .select(["id", "signer_name", "state", "expires_at"])
      .where("id", "=", mail.subject_id)
      .executeTakeFirst();
    if (signing?.state !== "waiting" || !mail.token) return null;
    if ((signing.expires_at ?? "") <= now) return null;
    const at = await origin();
    if (!at) return "wait";
    return {
      subject: oneLine(`${child} needs you to sign so they can join ${business.name}`, 150),
      text: [
        `Hi ${mailName(oneLine(signing.signer_name, 80), "there")},`,
        "",
        `${child} wants to join ${business.name}. A parent or guardian reads and signs first:`,
        "",
        signingUrl(at, signing.id, mail.token),
        "",
        `The link works until ${dayWords(signing.expires_at as string, business.timezone)}. Nothing is booked or paid until you sign.`,
        "",
        `If you are not ${child}'s parent or guardian, ignore this email or reply to tell us.`,
      ].join("\n"),
    };
  }
  if (mail.what === "signed") {
    const signing = await db
      .selectFrom("core_guardian_signing")
      .select(["signer_name", "state"])
      .where("id", "=", mail.subject_id)
      .executeTakeFirst();
    if (signing?.state !== "signed") return null;
    return {
      subject: "You can join now",
      text: `${mailName(oneLine(signing.signer_name, 80), "Your parent or guardian")} has signed for you at ${business.name}. You can join and book now.`,
    };
  }
  if (mail.what === "added") {
    return {
      subject: oneLine(`${child} is on your account`, 150),
      text: `${child} is on your account at ${business.name}. You can join them to a plan and book for them now.`,
    };
  }
  if (mail.what === "too_old") {
    const step = await db
      .selectFrom("core_age_step as a")
      .innerJoin("core_subscription as s", "s.id", "a.subscription_id")
      .selectAll("a")
      .select(["s.currency", "s.payer_person_id"])
      .where("a.id", "=", mail.subject_id)
      .executeTakeFirst();
    if (step?.state !== "told") return null;
    const self = step.payer_person_id === step.person_id;
    const words = tooOldWords(step, {
      name: child,
      self,
      currency: step.currency,
      zone: business.timezone,
    });
    return {
      subject: oneLine(
        `${self ? "You turn" : `${child} turns`} ${step.age} on ${dayWords(step.birthday, business.timezone)}`,
        150,
      ),
      text: [
        words,
        "",
        step.what === "ask"
          ? `Sign in at ${business.name} and choose what happens then. If we don't hear from you, ${step.plan_title} carries on.`
          : "To change it, sign in and open My account, or reply to this email.",
      ].join("\n"),
    };
  }
  const link = await db
    .selectFrom("core_person_link as l")
    .innerJoin("core_person_birth_date as b", "b.person_id", "l.dependant_id")
    .select(["l.kept_at", "l.ended_at", "l.end_reason", "l.guardian_id", "b.birth_date"])
    .where("l.id", "=", mail.subject_id)
    .executeTakeFirst();
  if (!link || link.kept_at) return null;
  const parent = mailName(await firstNameOf(db, link.guardian_id), "Your parent");
  const toChild = mail.person_id === mail.child_id;
  const birthday = dayWords(birthdayAt(link.birth_date, 18), business.timezone);
  if (mail.what === "turning_18") {
    if (link.ended_at) return null;
    return {
      subject: oneLine(`${toChild ? "You turn" : `${child} turns`} 18 on ${birthday}`, 150),
      text: toChild
        ? `You turn 18 on ${birthday}. From that day ${parent} can no longer see or book your classes at ${business.name}. If you want them to keep doing that, sign in with this address, open Family and say so.\n\nNothing changes about who pays.`
        : `${child} turns 18 on ${birthday}. From that day you can no longer see or book their classes at ${business.name}, unless they say you may. They need an email address of their own to sign in with: add it in Family.\n\nPayments you make for them carry on until you change them.`,
    };
  }
  if (link.end_reason !== TURNED_18) return null;
  return {
    subject: toChild ? "Your account is your own now" : oneLine(`${child} is 18 now`, 150),
    text: toChild
      ? `You are 18, so ${parent} can no longer see or book your classes at ${business.name}. To let them, sign in with this address and open Family.`
      : `${child} is 18, so you can no longer see or book their classes at ${business.name}. They can let you back in from their own account.\n\nPayments you make for them carry on until you change them.`,
  };
}

/** To a guest: who booked them in, for what, and their link. */
async function guestMessage(
  db: Db,
  mail: Mail,
  now: string,
  origin: () => Promise<string | null>,
): Promise<{ subject: string; text: string } | "wait" | null> {
  const place = await db
    .selectFrom("core_order_person")
    .selectAll()
    .where("id", "=", mail.subject_id)
    .executeTakeFirst();
  if (place?.state !== "going" || !mail.token || (place.token_until ?? "") <= now) return null;
  const at = await origin();
  if (!at) return "wait";
  const { business, booker } = await bookedWords(db, place);
  const title = mailName(oneLine((await placeTitle(db, place)) ?? "", 100), "");
  const who = mailName(oneLine(booker ?? "", 80), "Someone");
  return {
    subject: oneLine(`You have a place at ${title || business.name}`, 150),
    text: [
      `Hi ${mailName(oneLine(place.name ?? "", 80), "there")},`,
      "",
      `${who} booked you a place at ${title ? `${title}, at ${business.name}` : business.name}.`,
      "",
      "See your place, and read and sign anything we need from you before you come:",
      "",
      guestUrl(at, place.id, mail.token),
      "",
      "The link is yours alone, so don't pass it on. If you don't know who booked this, ignore this email.",
    ].join("\n"),
  };
}

/** Why a link ended by itself on a birthday. */
export const TURNED_18 = "turned_18";

/** The birthday on which someone turns `age`: 1 March for 29 February in a year without one. */
export function birthdayAt(birthDate: string, age: number): string {
  const [year = 0, month = 1, day = 1] = birthDate.split("-").map(Number);
  const at = new Date(Date.UTC(year + age, month - 1, day));
  return at.toISOString().slice(0, 10);
}

/**
 * Sends the family emails that are due: the minute cron's step, and right after the commit that
 * queued one (`only`). `waiting`: what the cron's one read for every kind of host mail said.
 */
export async function sendFamilyMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined; only?: string } = {},
): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  if (options.waiting === false) return run;
  const db = deps.db;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  let query = db
    .selectFrom("core_family_mail")
    .select("id")
    .where("state", "in", [...OPEN_STATES])
    .where("next_at", "<=", at)
    .orderBy("next_at")
    .limit(SWEEP);
  if (options.only) query = query.where("id", "=", options.only);
  const due = await query.execute();
  if (!due.length) return run;
  if (!deps.integrations?.callAsHost) {
    run.notSetUp = "the integration host is not reachable here";
    return run;
  }
  const channel = await emailChannel(db);
  if ("problem" in channel) {
    run.notSetUp = channel.problem;
    await adminNotice(db, at, {
      title: "Emails to families are waiting",
      body:
        "No email channel is set, so emails to parents and children wait. Set one in Settings, " +
        "Notification delivery; they go out once it is set.",
      dedupeKey: "family-mail:no-channel",
    });
    return run;
  }
  const origin = async () => (await deps.integrations?.appOrigin?.()) ?? null;
  for (const { id } of due) {
    const claimed = await db
      .updateTable("core_family_mail")
      .set((eb) => ({
        state: "sending",
        claimed_at: at,
        next_at: later(now, STALE_MS),
        attempts: eb("attempts", "+", 1),
      }))
      .where("id", "=", id)
      .where("state", "in", [...OPEN_STATES])
      .where("next_at", "<=", at)
      .returning([
        "what",
        "child_id",
        "person_id",
        "subject_id",
        "to_address",
        "token",
        "send_key",
        "attempts",
      ])
      .executeTakeFirst();
    if (!claimed) continue;
    // A link's token is kept only while its email may still go.
    const settle = (set: HostMailSettled) =>
      db
        .updateTable("core_family_mail")
        .set({
          claimed_at: null,
          ...set,
          ...(set.state === "queued" || set.state === "waiting" ? {} : { token: null }),
        })
        .where("id", "=", id)
        .where("state", "=", "sending")
        .execute();
    const words = await message(db, claimed, at, origin);
    if (words === "wait") {
      await settle({
        state: "queued",
        next_at: later(now, 60 * 60_000),
        attempts: Number(claimed.attempts) - 1,
      });
      continue;
    }
    if (!words) {
      await settle({ state: "cancelled", next_at: null });
      continue;
    }
    await settle(
      await tryHostMail(
        () =>
          sendHostEmail(deps.integrations, channel.target, {
            to: claimed.to_address,
            subject: words.subject,
            text: words.text,
            idempotencyKey: claimed.send_key,
          }),
        { attempts: Number(claimed.attempts), now, key: mailKey(id), run },
      ),
    );
  }
  return run;
}

/** Sends one email right after its commit; the minute cron tries again when it does not go. */
export async function sendFamilyMailNow(deps: CopyDeps, mailId: string): Promise<void> {
  try {
    await sendFamilyMail(deps, { only: mailId });
  } catch (error) {
    console.error(
      "family email not sent now; the minute cron tries again",
      error instanceof Error ? error.name : "error",
    );
  }
}
