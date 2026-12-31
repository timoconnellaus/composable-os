// A member's own link, and a friend who uses it (stage 189, ADR 2490). The page answers everybody the
// same; what is true goes to the address that was typed.
import type { CoreReferralTable } from "@composable-os/db";
import { type Selectable, sql } from "kysely";
import { paperCopyAddress } from "../agreements/copy.ts";
import { addDaysToDate } from "../automations/cron.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { loadTimezone } from "../settings.ts";
import { localDateStart, localParts, parseLocalDate } from "../time/local.ts";
import { alsoThem, emailKey, holdingsOf, mobileKey, wasAMember, whoTyped } from "./joined.ts";
import { queueRewardMail, tellPerson } from "./mail.ts";
import { loadRewards } from "./settings.ts";

export type Referral = Selectable<CoreReferralTable>;

/** No letters that read as another, and none that spell a word. */
const LETTERS = "23456789bcdfghjkmnpqrstvwxz";
export const FRIEND_CODE = /^[23456789bcdfghjkmnpqrstvwxz]{10}$/;

/** A code nobody guesses: 47 bits, and the page is limited by address. */
export function newCode(): string {
  let out = "";
  while (out.length < 10) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      // 243 = 9 x 27: every letter as likely as another.
      if (byte < 243 && out.length < 10) out += LETTERS[byte % LETTERS.length];
    }
  }
  return out;
}

export const friendUrl = (origin: string, code: string) =>
  `${origin.replace(/\/+$/, "")}/friend/${encodeURIComponent(code)}`;

/** Somebody's link; null until it is asked for (`makeLink`). */
export async function linkOf(ctx: HandlerContext, personId: string): Promise<string | null> {
  const row = await ctx.db
    .selectFrom("core_friend_link")
    .select("code")
    .where("person_id", "=", personId)
    .orderBy("created_at")
    .orderBy("code")
    .limit(1)
    .executeTakeFirst();
  return row?.code ?? null;
}

export async function makeLink(ctx: HandlerContext, personId: string): Promise<string> {
  const known = await linkOf(ctx, personId);
  if (known) return known;
  const code = newCode();
  ctx.write(
    ctx.db
      .insertInto("core_friend_link")
      .values({ code, person_id: personId, created_at: ctx.now }),
  );
  return code;
}

/** Whose link it is; null for no such link, and for somebody who is gone. */
export async function whoseLink(ctx: HandlerContext, code: string): Promise<string | null> {
  if (!FRIEND_CODE.test(code)) return null;
  const row = await ctx.db
    .selectFrom("core_friend_link as l")
    .innerJoin("core_person as p", "p.id", "l.person_id")
    .select("l.person_id")
    .where("l.code", "=", code)
    .where("p.deleted_at", "is", null)
    .executeTakeFirst();
  return row?.person_id ?? null;
}

/** The end of the day `days` from now, in the business's own time. */
export async function endOfDayIn(ctx: HandlerContext, days: number): Promise<string> {
  const { timezone } = await loadTimezone(ctx.db);
  const day = addDaysToDate(localParts(ctx.now, timezone).date, days + 1);
  const date = parseLocalDate(day);
  if (!date) throw new Error("no such day");
  return new Date(localDateStart(date, timezone)).toISOString();
}

export interface Typed {
  firstName: string;
  email: string | null;
  mobile: string | null;
  /** Signed in: who they are is known. */
  personId?: string;
}

/** Those whose link was used first by the same friend, as SQL over `core_referral f`. */
const sameFriend = (friend: {
  personId: string | null;
  email: string | null;
  mobile: string | null;
  firstName: string;
}) => sql<boolean>`(
    (CAST(${friend.personId} AS text) IS NOT NULL AND f.person_id = ${friend.personId})
    OR (CAST(${friend.email} AS text) IS NOT NULL AND f.email_key = ${friend.email})
    OR (CAST(${friend.mobile} AS text) IS NOT NULL AND f.mobile_key = ${friend.mobile}
      AND lower(f.first_name) = lower(${friend.firstName})))`;

/**
 * A friend uses a member's link. `quiet`: somebody who was given a visit, and is told of that instead.
 * Nothing is returned that says who they are: the caller answers the same whatever happened.
 */
export async function useLink(
  ctx: HandlerContext,
  memberId: string,
  typed: Typed,
  options: { quiet?: boolean } = {},
): Promise<void> {
  const { friends } = await loadRewards(ctx.db);
  if (!friends.on) return;
  const email = emailKey(typed.email);
  const mobile = mobileKey(typed.mobile);
  const { db } = ctx;
  const mine = await db
    .selectFrom("core_referral as f")
    .select("f.id")
    .where("f.member_id", "=", memberId)
    .where("f.state", "in", ["invited", "joined", "given", "not_new", "second"])
    .where((eb) => eb.or([eb("f.state", "!=", "invited"), eb("f.join_by", ">", ctx.now)]))
    .where(
      sameFriend({ personId: typed.personId ?? null, email, mobile, firstName: typed.firstName }),
    )
    .limit(1)
    .executeTakeFirst();
  if (mine) return;
  const people = typed.personId
    ? [typed.personId]
    : await whoTyped(db, { email_key: email, mobile_key: mobile, first_name: typed.firstName });
  const old = people.includes(memberId) || (await memberBefore(ctx, people, ctx.now)) !== null;
  const id = newId("referral");
  ctx.write(
    // One at a time for a friend: two links used at the same moment are used one after the other.
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`friend:${typed.personId ?? email ?? mobile}`}, 0))`.compile(
      db,
    ),
    db.insertInto("core_referral").values({
      id,
      member_id: memberId,
      person_id: typed.personId ?? null,
      first_name: typed.firstName,
      email: typed.email,
      email_key: email,
      mobile_key: mobile,
      state: old ? "not_new" : "invited",
      terms: JSON.stringify(friends),
      used_at: ctx.now,
      join_by: await endOfDayIn(ctx, friends.joinWithin),
      check_at: old ? null : ctx.now,
      settled_at: old ? ctx.now : null,
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
    // Another member's link came first, and its time is not up.
    sql`UPDATE core_referral SET state = 'second', check_at = NULL,
        settled_at = CAST(${ctx.now} AS timestamptz)
      WHERE id = ${id} AND state = 'invited' AND EXISTS (SELECT 1 FROM core_referral f
        WHERE f.id <> ${id} AND ${sameFriend({
          personId: typed.personId ?? null,
          email,
          mobile,
          firstName: typed.firstName,
        })}
          AND (f.state IN ('joined', 'given')
            OR (f.state = 'invited' AND f.join_by > CAST(${ctx.now} AS timestamptz))))`.compile(db),
  );
  if (typed.email && !options.quiet) {
    queueRewardMail(ctx, {
      what: "link",
      aboutId: id,
      personId: typed.personId ?? null,
      to: [typed.email],
    });
  }
  // Told only when it was; the words are made when it is sent.
  await tellPerson(ctx, "second", id, memberId);
}

/** Whether any of these were a member before `at`: `now` for one who still was then. */
export async function memberBefore(ctx: HandlerContext, people: readonly string[], at: string) {
  if (!people.length) return null;
  return wasAMember(await holdingsOf(ctx.db, await alsoThem(ctx.db, people), ctx.now), at);
}

/** Signed in, and using somebody's link: refused with what is true, since it is theirs to know. */
export async function useSignedIn(ctx: HandlerContext, code: string, me: string): Promise<void> {
  const memberId = await whoseLink(ctx, code);
  const { friends } = await loadRewards(ctx.db);
  if (!memberId || !friends.on) throw new NotFoundError("link", code);
  const refused = (reason: string, words: string) =>
    new ConflictError(words, { rule: "friend_link", reason });
  if (memberId === me) {
    throw refused("own", "This is your own link. Send it to a friend.");
  }
  const before = await memberBefore(ctx, [me], ctx.now);
  if (before === "now") {
    throw refused("before", "It has to be before they join. You're a member already.");
  }
  if (before) {
    throw refused("not_new", "This is for people who are new. You were a member not long ago.");
  }
  const first = await ctx.db
    .selectFrom("core_referral")
    .select(["id", "member_id"])
    .where("person_id", "=", me)
    .where((eb) =>
      eb.or([
        eb("state", "in", ["joined", "given"]),
        eb.and([eb("state", "=", "invited"), eb("join_by", ">", ctx.now)]),
      ]),
    )
    .orderBy("used_at")
    .limit(1)
    .executeTakeFirst();
  if (first && first.member_id !== memberId) {
    throw refused("second", "You used another friend's link first, so that one counts.");
  }
  const person = await ctx.db
    .selectFrom("core_person")
    .select(["given_name", "display_name"])
    .where("id", "=", me)
    .executeTakeFirstOrThrow();
  const firstName =
    person.given_name?.trim() || person.display_name?.trim().split(/\s+/)[0] || "A friend";
  await useLink(ctx, memberId, {
    firstName: firstName.slice(0, 60),
    email: await paperCopyAddress(ctx.db, me),
    mobile: null,
    personId: me,
  });
}
