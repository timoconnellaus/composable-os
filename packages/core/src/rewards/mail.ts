// The host's own emails about rewards (stage 189), sent as every other kind is
// (agreements/due-mail.ts). The words are made when it is sent, from how things stand then.
//
//   link       to the friend: whose link counts, and until when
//   second     to the member: another friend's link came first
//   given      to whoever is given something
//   milestone  "100 visits!"
//   visit      to the friend: the visit they were given
import { type CoreDatabase, type CoreRewardMailTable, jsonColumn } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import {
  businessName,
  type CopyDeps,
  type CopyRun,
  firstNameOf,
  oneLine,
} from "../agreements/copy.ts";
import { sendDueMail } from "../agreements/due-mail.ts";
import { mailName } from "../family/names.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { stopRecipients } from "../person-stops/mail.ts";
import { loadGeneralSettings } from "../settings.ts";
import type { FriendTerms } from "./settings.ts";
import { bothGet, giveWords } from "./words.ts";

type Db = Kysely<CoreDatabase>;
type What = CoreRewardMailTable["what"];

/** Queues one email to each address, once for what it is about. */
export function queueRewardMail(
  ctx: Pick<HandlerContext, "db" | "now" | "write">,
  mail: { what: What; aboutId: string; personId: string | null; to: readonly string[] },
): void {
  for (const address of new Set(mail.to)) {
    const id = newId("rewardMail");
    ctx.write(
      ctx.db
        .insertInto("core_reward_mail")
        .values({
          id,
          what: mail.what,
          about_id: mail.aboutId,
          person_id: mail.personId,
          to_address: address,
          state: "queued",
          send_key: `reward:${id}`,
          next_at: ctx.now,
          created_at: ctx.now,
        })
        .onConflict((oc) => oc.columns(["what", "about_id", "to_address"]).doNothing()),
    );
  }
}

/** To the person, or a child's parents. */
export async function tellPerson(
  ctx: HandlerContext,
  what: What,
  aboutId: string,
  personId: string,
): Promise<void> {
  const { to } = await stopRecipients(ctx.db, personId);
  queueRewardMail(ctx, { what, aboutId, personId, to: to.map((one) => one.address) });
}

interface Said {
  subject: string;
  text: string;
}
const lines = (...parts: (string | null)[]) =>
  parts.filter((one): one is string => one !== null).join("\n");

/** A first name as an email may say it. */
export const nameIn = (name: string | null, instead: string) =>
  mailName(oneLine((name ?? "").trim().split(/\s+/)[0] ?? "", 60), instead);

async function aboutLink(db: Db, id: string, what: "link" | "second"): Promise<Said | null> {
  const row = await db
    .selectFrom("core_referral")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row?.member_id) return null;
  const [business, currency, { timezone }] = await Promise.all([
    businessName(db),
    loadOrderCurrency(db),
    loadGeneralSettings(db),
  ]);
  const member = nameIn(await firstNameOf(db, row.member_id), "A friend");
  const friend = nameIn(row.first_name, "there");
  if (what === "second") {
    if (row.state !== "second") return null;
    const who = friend === "there" ? "Your friend" : friend;
    return {
      subject: oneLine(`${who} used another friend's link first`, 150),
      text: lines(
        `Hi ${member === "A friend" ? "there" : member},`,
        "",
        `${who} opened your link to join ${business.name}, and had already used somebody else's. The first one counts, so this one brings no reward. Thanks for sending it.`,
      ),
    };
  }
  const terms = jsonColumn<FriendTerms>(row.terms);
  if (row.state === "second") {
    return {
      subject: oneLine(`You used another friend's link first`, 150),
      text: lines(
        `Hi ${friend},`,
        "",
        `You opened ${member}'s link to join ${business.name}, and you had already used somebody else's. The first one counts, and it still does. You don't need to do anything.`,
      ),
    };
  }
  if (row.state === "not_new") {
    return {
      subject: oneLine(`About joining ${business.name}`, 150),
      text: lines(
        `Hi ${friend},`,
        "",
        `You opened ${member}'s link to join ${business.name}. It is for people who are new, and you have a plan already or had one in the last two years, so there is no reward this time.`,
        "",
        "If that's wrong, tell us at the desk.",
      ),
    };
  }
  if (row.state !== "invited") return null;
  const last = formatDay(new Date(Date.parse(row.join_by) - 1).toISOString(), {
    zone: timezone,
    weekday: "short",
  });
  const stay =
    terms.stay.unit === "days"
      ? `once you've stayed ${terms.stay.count} ${terms.stay.count === 1 ? "day" : "days"}`
      : `once you've made ${terms.stay.count === 1 ? "your first payment" : `${terms.stay.count} payments`}`;
  return {
    subject: oneLine(`${member} invited you to ${business.name}`, 150),
    text: lines(
      `Hi ${friend},`,
      "",
      `${member} invited you to join ${business.name}. ${bothGet(terms, currency, "friend", member)}`,
      "",
      `Join by ${last}, using this email address. It comes ${stay}.`,
      "",
      "If you didn't ask for this, ignore this email.",
    ),
  };
}

async function aboutReward(db: Db, id: string): Promise<Said | null> {
  const row = await db
    .selectFrom("core_reward as r")
    .leftJoin("core_referral as f", "f.id", "r.referral_id")
    .leftJoin("core_milestone as m", "m.id", "r.milestone_id")
    .select(["r.person_id", "r.why", "r.what", "r.amount", "r.currency", "r.count", "r.unit"])
    .select(["r.words", "r.state", "f.first_name", "m.reached", "m.unit as of"])
    .where("r.id", "=", id)
    .executeTakeFirst();
  if (!row || row.state === "taken_back") return null;
  const { name } = await businessName(db);
  const words = giveWords(giveOf(row), row.currency);
  if (!words) return null;
  const why =
    row.why === "friend"
      ? `${nameIn(row.first_name, "Your friend")} joined through you.`
      : row.why === "joined"
        ? "Thanks for joining through a friend."
        : `You reached ${reachedWords(row.of ?? "visits", Number(row.reached ?? 0))}.`;
  return {
    subject: oneLine(`You get ${words}`, 150),
    text: lines(
      `Hi ${nameIn(await firstNameOf(db, row.person_id), "there")},`,
      "",
      `${why} You get ${words} at ${name}.`,
      ...(row.what === "words" ? ["", "Ask for it at the counter."] : []),
      ...(row.what === "credit"
        ? ["", "Use it in the shop or on a booking. See it in your account."]
        : []),
    ),
  };
}

export const reachedWords = (unit: "visits" | "years", n: number) =>
  unit === "visits" ? `${n} ${n === 1 ? "visit" : "visits"}` : `${n} ${n === 1 ? "year" : "years"}`;

/** What a row gives, as the setting says it. */
export function giveOf(row: {
  what: "credit" | "off" | "free" | "words" | "visit";
  amount: number | null;
  count: number | null;
  unit: "week" | "month" | "payment" | null;
  words: string | null;
}) {
  if (row.what === "free") {
    return { what: "free" as const, count: Number(row.count), unit: row.unit ?? ("week" as const) };
  }
  if (row.what === "visit") return { what: "visit" as const };
  if (row.what === "words") return { what: "words" as const, words: row.words ?? "" };
  return { what: row.what, amount: Number(row.amount) };
}

async function aboutMilestone(db: Db, id: string): Promise<Said | null> {
  const row = await db
    .selectFrom("core_milestone")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) return null;
  const { name } = await businessName(db);
  const reached = reachedWords(row.unit, Number(row.reached));
  return {
    subject: `${reached}!`,
    text: lines(
      `Hi ${nameIn(await firstNameOf(db, row.person_id), "there")},`,
      "",
      row.unit === "visits"
        ? `That was your ${ordinal(Number(row.reached))} visit to ${name}. Well done.`
        : `You've been with ${name} for ${reached}. Thank you.`,
    ),
  };
}

export const ordinal = (n: number) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};

async function aboutVisit(db: Db, id: string): Promise<Said | null> {
  const row = await db
    .selectFrom("core_free_visit")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row?.used_at || !row.person_id) return null;
  const { name } = await businessName(db);
  const member = row.member_id
    ? nameIn(await firstNameOf(db, row.member_id), "A friend")
    : "A friend";
  return {
    subject: oneLine(`Your free visit to ${name}`, 150),
    text: lines(
      `Hi ${nameIn(row.first_name, "there")},`,
      "",
      `${member} gave you a free visit to ${name}. It's on your account now, under this email address.`,
      "",
      "Sign in to book, or come in and give your name at the desk.",
    ),
  };
}

/** Sends the emails that are due: the minute cron's step. */
export async function sendRewardMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  const { db } = deps;
  return sendDueMail(
    deps,
    {
      table: "core_reward_mail",
      noChannel: {
        title: "Emails about rewards are waiting",
        body:
          "No email channel is set, so emails about friends, milestones and rewards wait. Set one " +
          "in Settings, Notification delivery; they go out once it is set.",
        dedupeKey: "reward:no-channel",
      },
      async message(id, to) {
        const mail = await db
          .selectFrom("core_reward_mail")
          .select(["what", "about_id", "person_id"])
          .where("id", "=", id)
          .executeTakeFirst();
        if (!mail) return null;
        // Somebody on file is written to at an address that is still theirs.
        if (mail.person_id && mail.what !== "link" && mail.what !== "visit") {
          const recipients = await stopRecipients(db, mail.person_id);
          if (!recipients.to.some((one) => one.address === to)) return null;
        }
        if (mail.what === "link" || mail.what === "second") {
          return aboutLink(db, mail.about_id, mail.what);
        }
        if (mail.what === "given") return aboutReward(db, mail.about_id);
        if (mail.what === "milestone") return aboutMilestone(db, mail.about_id);
        return aboutVisit(db, mail.about_id);
      },
    },
    options,
  );
}
