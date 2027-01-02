// The host's own emails about a guest (stage 181, ADR 2412), sent as those about waivers are
// (agreements/waiver-mail.ts): a row, one sender, one idempotency key per send, never tried again when
// the outcome is unknown. The words are made when it is sent.
//
//   link         to the guest: their own page, to say they are coming and to sign
//   off          to the guest: it is cancelled
//   off_member   to who brings them: the same
import { formatClock, formatDay } from "@composable-os/sdk/display";
import type { CompiledQuery } from "kysely";
import { emailChannel } from "../agreements/ask.ts";
import {
  adminNotice,
  businessName,
  type CopyDeps,
  type CopyRun,
  later,
  OPEN_STATES,
  oneLine,
  paperCopyAddress,
  STALE_MS,
  SWEEP,
} from "../agreements/copy.ts";
import { type HostMailSettled, tryHostMail } from "../agreements/host-mail.ts";
import { mailName } from "../family/names.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { sendHostEmail } from "../orders/gateway.ts";
import { orgReader } from "../visibility/index.ts";
import { memberFirstName } from "./door.ts";
import { guestUrl } from "./link.ts";

type Db = CopyDeps["db"];
type What = "link" | "off" | "off_member";

const mailKey = (id: string) => `guest:${id}`;

/** One email, for the calling batch. `again`: how many links went before this one. */
export function queueGuestMail(
  ctx: Pick<HandlerContext, "db" | "now">,
  mail: { what: What; visitId: string; to: string; token?: string; again?: number },
): { id: string; statement: CompiledQuery } {
  const id = newId("guestMail");
  const values = {
    id,
    token: mail.token ?? null,
    state: "queued" as const,
    send_key: mailKey(id),
    attempts: 0,
    next_at: ctx.now,
    claimed_at: null,
    sent_at: null,
    pending_action_id: null,
    error: null,
    created_at: ctx.now,
  };
  return {
    id,
    statement: ctx.db
      .insertInto("core_guest_mail")
      .values({ what: mail.what, visit_id: mail.visitId, to_address: mail.to, ...values })
      .onConflict((oc) => {
        const same = oc.columns(["what", "visit_id", "to_address"]);
        // A new link is a new email in the last one's place; that a visit is off is said once.
        return mail.again ? same.doUpdateSet(values) : same.doNothing();
      })
      .compile(),
  };
}

/** Tells the guest, and who brings them, that it is off. */
export async function queueOff(
  ctx: Pick<HandlerContext, "db" | "now" | "write">,
  visit: { id: string; email: string | null; member_id: string | null; links_sent: number },
  who: { member: boolean },
): Promise<void> {
  if (visit.email && Number(visit.links_sent) > 0) {
    ctx.write(queueGuestMail(ctx, { what: "off", visitId: visit.id, to: visit.email }).statement);
  }
  const to = who.member && visit.member_id ? await paperCopyAddress(ctx.db, visit.member_id) : null;
  if (to) ctx.write(queueGuestMail(ctx, { what: "off_member", visitId: visit.id, to }).statement);
}

/** Brought "to" "Reformer on Thu 7 Jan, 5:30 pm", or "for" "a visit on Thu 7 Jan". */
export async function whenWords(
  db: Db,
  visit: {
    thing_type: string | null;
    thing_id: string | null;
    host_id: string | null;
    starts_at: string;
    location_id: string;
  },
): Promise<{ word: "to" | "for"; when: string }> {
  const { timezone: zone } = await db
    .selectFrom("core_location")
    .select("timezone")
    .where("id", "=", visit.location_id)
    .executeTakeFirstOrThrow();
  const day = formatDay(visit.starts_at, { zone, weekday: "short" });
  const title =
    visit.thing_type && visit.thing_id
      ? await titleOf(orgReader(db), visit.thing_type, visit.thing_id)
      : null;
  if (!title) return { word: "for", when: `a visit on ${day}` };
  return {
    word: "to",
    when: `${mailName(oneLine(title, 80), "a class")} on ${day}, ${formatClock(visit.starts_at, zone)}`,
  };
}

async function message(
  db: Db,
  mail: { what: What; visit_id: string; token: string | null },
  now: string,
  origin: () => Promise<string | null>,
): Promise<{ subject: string; text: string } | "wait" | null> {
  const visit = await db
    .selectFrom("core_guest_visit")
    .selectAll()
    .where("id", "=", mail.visit_id)
    .executeTakeFirst();
  if (!visit || visit.ends_at <= now) return null;
  const business = await businessName(db);
  const { word, when } = await whenWords(db, visit);
  const brought = `${word} ${when}`;
  const [guest, member] = [
    mailName(oneLine(visit.first_name, 80), "there"),
    mailName(oneLine((await memberFirstName(db, visit.member_id)) ?? "", 80), "A friend"),
  ];
  if (mail.what === "link") {
    if (visit.state !== "coming" || !mail.token) return null;
    const at = await origin();
    if (!at) return "wait";
    return {
      subject: oneLine(`${member} is bringing you to ${business.name}`, 150),
      text: [
        `Hi ${guest},`,
        "",
        `${member} is bringing you ${brought}, at ${business.name}.`,
        "",
        "Say you're coming, and read and sign what we need first:",
        "",
        guestUrl(at, visit.id, mail.token),
        "",
        "You don't need an account. The link is for this visit only.",
        "",
        "If you aren't coming, ignore this email.",
      ].join("\n"),
    };
  }
  if (visit.state !== "cancelled") return null;
  if (visit.cancelled_why === "late")
    return placeGone(mail.what, { guest, member, when, business });
  return mail.what === "off"
    ? {
        subject: oneLine(`Your visit to ${business.name} is cancelled`, 150),
        text: [
          `Hi ${guest},`,
          "",
          `You were coming with ${member === "A friend" ? "a friend" : member} ${brought}, at ${business.name}. That is cancelled, so please don't come.`,
        ].join("\n"),
      }
    : {
        subject: oneLine(`Your guest's place is cancelled`, 150),
        text: [
          `Hi ${member === "A friend" ? "there" : member},`,
          "",
          `${guest === "there" ? "Your guest" : guest} was coming with you ${brought}, at ${business.name}. Their place is cancelled.`,
        ].join("\n"),
      };
}

/** Their place went to somebody else: staff may still let them in, so nobody is told to stay away. */
function placeGone(
  what: What,
  {
    guest,
    member,
    when,
    business,
  }: Record<"guest" | "member" | "when", string> & {
    business: { name: string };
  },
): { subject: string; text: string } {
  return what === "off"
    ? {
        subject: oneLine(`Your place at ${business.name} has gone`, 150),
        text: [
          `Hi ${guest},`,
          "",
          `You hadn't checked in for ${when}, at ${business.name}, so your place went to someone else.`,
          "",
          "If you're there, ask at the desk. They can let you in if there is still a place.",
        ].join("\n"),
      }
    : {
        subject: "Your guest's place has gone",
        text: [
          `Hi ${member === "A friend" ? "there" : member},`,
          "",
          `${guest === "there" ? "Your guest" : guest} hadn't checked in for ${when}, at ${business.name}, so their place went to someone else.`,
          "",
          "If they're there, ask at the desk. They can let them in if there is still a place.",
        ].join("\n"),
      };
}

/** Sends the emails about guests that are due: the minute cron's step, and right after a booking. */
export async function sendGuestMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined; only?: string } = {},
): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  if (options.waiting === false) return run;
  const db = deps.db;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  let query = db
    .selectFrom("core_guest_mail")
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
      title: "Emails to guests are waiting",
      body:
        "No email channel is set, so guests don't get their link. Set one in Settings, " +
        "Notification delivery; they go out once it is set.",
      dedupeKey: "guest-mail:no-channel",
    });
    return run;
  }
  const origin = async () => (await deps.integrations?.appOrigin?.()) ?? null;
  for (const { id } of due) {
    const claimed = await db
      .updateTable("core_guest_mail")
      .set((eb) => ({
        state: "sending",
        claimed_at: at,
        next_at: later(now, STALE_MS),
        attempts: eb("attempts", "+", 1),
      }))
      .where("id", "=", id)
      .where("state", "in", [...OPEN_STATES])
      .where("next_at", "<=", at)
      .returning(["what", "visit_id", "to_address", "token", "send_key", "attempts"])
      .executeTakeFirst();
    if (!claimed) continue;
    // A link's token is kept only while its email may still go.
    const settle = (set: HostMailSettled) =>
      db
        .updateTable("core_guest_mail")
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
export async function sendGuestMailNow(deps: CopyDeps, mailId: string): Promise<void> {
  try {
    await sendGuestMail(deps, { only: mailId });
  } catch (error) {
    console.error(
      "guest email not sent now; the minute cron tries again",
      error instanceof Error ? error.name : "error",
    );
  }
}
