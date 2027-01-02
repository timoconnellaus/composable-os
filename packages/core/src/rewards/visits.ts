// A visit a member gives away (stage 189): a link, for somebody new, for the pass the business chose.
// Once for each month, or once ever, and one more for each a milestone gave.
import type { CoreFreeVisitTable } from "@composable-os/db";
import { type Selectable, sql } from "kysely";
import { ageOn } from "../ages/dates.ts";
import { birthDateOf, businessDayAt, queueSetBirthDate } from "../ages/store.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { creatorFor, inviteCustomerStatement } from "../customers/accounts.ts";
import { asPersonCreator, personForAddress, usableAddress } from "../customers/address-person.ts";
import { codesOf, peopleTyped } from "../customers/same-person.ts";
import { planKey, planSources } from "../door/settings.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { grantItem } from "../orders/grants.ts";
import { hostView } from "../orders/moves.ts";
import { personMay } from "../person-stops/may.ts";
import { jsonList } from "../records/common.ts";
import { loadTimezone } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";
import { hasBeenHere } from "../who-can/facts.ts";
import { holdingsOf } from "./joined.ts";
import { endOfDayIn, FRIEND_CODE, newCode, useLink } from "./link.ts";
import { queueRewardMail } from "./mail.ts";
import { loadRewards, type RewardSettings } from "./settings.ts";

export type FreeVisit = Selectable<CoreFreeVisitTable>;
const CODES = "free_visit";
const ADULT = 18;

/** The passes a visit can be: bought once, and nothing paid again and again. */
export const isPass = (key: string) =>
  planSources().some((s) => !s.recurring && key.startsWith(planKey(s.plan.name, "")));

/** `object:id` as its object and id, and its name; null once it is gone. */
export async function passOf(ctx: HandlerContext, key: string | null) {
  if (!key || !isPass(key)) return null;
  const at = key.lastIndexOf(":");
  const [object, id] = [key.slice(0, at), key.slice(at + 1)];
  const title = await titleOf(orgReader(ctx.db), object, id);
  return title ? { object, id, title } : null;
}

export interface VisitToGive {
  /** One is there to give, or was made and not used. */
  left: number;
  /** The link made and not used yet. */
  open: { code: string; until: string } | null;
  /** The pass's name. */
  title: string;
}

/** Whether somebody has a friend to bring or a visit to give: a member, and not one who left. */
export async function bringsFriends(
  ctx: Pick<HandlerContext, "db" | "now">,
  me: string,
  { friends, visit }: RewardSettings,
): Promise<boolean> {
  if (!friends.on && !visit.pass) return false;
  return (await holdingsOf(ctx.db, [me], ctx.now)).some((h) => h.live && h.recurring);
}

const turnOf = (settings: RewardSettings, day: string) =>
  settings.visit.every === "once" ? "once" : day.slice(0, 7);

/** What a member has to give now; null while the business gives none, or they have no plan. */
export async function toGive(ctx: HandlerContext, me: string): Promise<VisitToGive | null> {
  const settings = await loadRewards(ctx.db);
  const pass = await passOf(ctx, settings.visit.pass);
  if (!pass) return null;
  const holdings = await holdingsOf(ctx.db, [me], ctx.now);
  if (!holdings.some((h) => h.live && h.recurring)) return null;
  const turns = await openTurns(ctx, settings, me);
  const open = await ctx.db
    .selectFrom("core_free_visit")
    .select(["code", "until"])
    .where("member_id", "=", me)
    .where("used_at", "is", null)
    .where("until", ">", ctx.now)
    .orderBy("created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return { left: turns.length + (open ? 1 : 0), open: open ?? null, title: pass.title };
}

/** The turns not used yet: this month's, then those that came with a milestone. */
async function openTurns(ctx: HandlerContext, settings: RewardSettings, me: string) {
  const { timezone } = await loadTimezone(ctx.db);
  const turn = turnOf(settings, localParts(ctx.now, timezone).date);
  const [made, gifts] = await Promise.all([
    ctx.db
      .selectFrom("core_free_visit")
      .select("id")
      .where("member_id", "=", me)
      .where("turn", "=", turn)
      .executeTakeFirst(),
    ctx.db
      .selectFrom("core_reward")
      .select("id")
      .where("person_id", "=", me)
      .where("what", "=", "visit")
      .where("state", "=", "waiting")
      .orderBy("created_at")
      .limit(20)
      .execute(),
  ]);
  return [...(made ? [] : [turn]), ...gifts.map((gift) => gift.id)];
}

/** The link to give away: the one there is, or a new one. */
export async function makeVisit(
  ctx: HandlerContext,
  me: string,
): Promise<{ code: string; until: string }> {
  const settings = await loadRewards(ctx.db);
  const have = await toGive(ctx, me);
  const none = () =>
    new ConflictError("You have no visits to give away just now.", { rule: "free_visit" });
  if (!have || !settings.visit.pass) throw none();
  if (have.open) return have.open;
  const [turn] = await openTurns(ctx, settings, me);
  if (!turn) throw none();
  const made = { code: newCode(), until: await endOfDayIn(ctx, settings.visit.days) };
  ctx.write(
    ctx.db.insertInto("core_free_visit").values({
      id: newId("freeVisit"),
      ...made,
      member_id: me,
      turn,
      pass: settings.visit.pass,
      created_at: ctx.now,
    }),
    ctx.db
      .updateTable("core_reward")
      .set({ state: "done", done_at: ctx.now, updated_at: ctx.now })
      .where("id", "=", turn)
      .where("person_id", "=", me)
      .where("state", "=", "waiting"),
  );
  return made;
}

/** The visit a link gives; null for a wrong one. A used one and one that ran out are still found. */
export async function visitByCode(ctx: HandlerContext, code: string): Promise<FreeVisit | null> {
  if (!FRIEND_CODE.test(code)) return null;
  return (
    (await ctx.db
      .selectFrom("core_free_visit")
      .selectAll()
      .where("code", "=", code)
      .executeTakeFirst()) ?? null
  );
}

const refuse = (reason: string, words: string, field?: string) =>
  new ValidationError(words, { rule: "free_visit", reason, ...(field ? { field } : {}) });
/** All a visitor is told about who may have it, so that nothing is said of who is on file. */
const firstVisitOnly = () =>
  refuse(
    "first_visit",
    "We can't give a free visit with these details. It is for a first visit. If you've been before, " +
      "ask us at the desk.",
  );

export interface TakeVisit {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  birthDate: string;
}

/** The friend takes it: they are new, and get the pass on a record of their own. */
export async function takeVisit(
  ctx: HandlerContext,
  visit: FreeVisit,
  typed: TakeVisit,
): Promise<void> {
  const { db } = ctx;
  const host = hostView(ctx);
  const pass = await passOf(host, visit.pass);
  if (visit.used_at) throw refuse("used", "This visit has been used.");
  if (visit.until <= ctx.now) throw refuse("over", "This link has run out. Ask for a new one.");
  if (!pass) throw refuse("over", "This visit isn't given any more. Ask us at the desk.");
  const today = await businessDayAt(db, ctx.now);
  const { birthDate } = typed;
  if (birthDate > today || ageOn(birthDate, today) > 120) {
    throw refuse("birth_date", "Check your date of birth.", "birthDate");
  }
  if (typed.mobile.replace(/\D/g, "").length < 8) {
    throw refuse("mobile", "Enter your mobile number.", "mobile");
  }
  const email = await usableAddress(ctx, typed.email);
  if (ageOn(birthDate, today) < ADULT) {
    throw refuse(
      "adult",
      "A parent or guardian arranges a visit for anyone under 18. Contact us and we'll sort it out.",
      "birthDate",
    );
  }
  const name = `${typed.firstName} ${typed.lastName}`;
  const matched = await peopleTyped(db, { ...typed, name, email });
  const codes = await codesOf(CODES, {
    emails: [email],
    mobiles: [typed.mobile],
    name,
    birthDate,
  });
  const had = sql<boolean>`(f.person_id IN (${matched.length ? jsonList(matched) : sql`NULL`})
    OR f.codes ?| CAST(${`{${codes.join(",")}}`} AS text[]))`;
  const before = await db
    .selectFrom("core_free_visit as f")
    .select("f.id")
    .where("f.used_at", "is not", null)
    .where(had)
    .limit(1)
    .executeTakeFirst();
  if (before || (visit.member_id && matched.includes(visit.member_id))) throw firstVisitOnly();
  if (await hasBeenHere(db, matched, ctx.now)) throw firstVisitOnly();
  for (const id of matched) if (!(await personMay(db, id, ctx.now)).book) throw firstVisitOnly();
  const found = await personForAddress(host, email, {
    several: {
      title: "A free visit was asked for with an address several people have",
      body: (count, address) =>
        `${count} people have ${address}. Merge them, then give it by hand.`,
      dedupeKey: `free_visit.several_people:${email}`,
    },
    create: {
      givenName: typed.firstName,
      familyName: typed.lastName,
      phone: typed.mobile.slice(0, 50),
    },
  });
  if (!found.personId) throw firstVisitOnly();
  if (!found.created) {
    const held = await birthDateOf(db, found.personId);
    if (held && held.birthDate !== birthDate) throw firstVisitOnly();
    if (isMinor(await personFacts(db, found.personId, ctx.now))) throw firstVisitOnly();
  } else {
    const as = await asPersonCreator(ctx, null);
    await queueSetBirthDate(ctx, as.recordChange, {
      personId: found.personId,
      before: null,
      after: birthDate,
      birthday: null,
      givenBy: "person",
      setBy: null,
    });
  }
  const granted = await grantItem(host, pass, {
    personId: found.personId,
    email: null,
    free: true,
  });
  if (!granted) throw refuse("over", "This visit isn't given any more. Ask us at the desk.");
  const held = planSources().find((s) => !s.recurring && s.plan.name === pass.object)?.held;
  const { firstName } = typed;
  ctx.write(
    sql`SELECT pg_advisory_xact_lock(hashtextextended('free_visit', 0))`.compile(db),
    // Two at once with one link, or one friend with two: the second finds it used, and nothing is kept.
    sql`INSERT INTO core_limit_guard (object_type, record_id, rule, most, others)
      SELECT 'person', ${found.personId}, 'at_once', 1, count(*) FROM core_free_visit f
      WHERE f.used_at IS NOT NULL AND (f.id = ${visit.id} OR ${had})`.compile(db),
    db
      .updateTable("core_free_visit")
      .set({
        used_at: ctx.now,
        first_name: firstName,
        person_id: found.personId,
        codes: JSON.stringify(codes),
        held_type: held?.name ?? null,
        held_id: held ? granted : null,
      })
      .where("id", "=", visit.id)
      .where("used_at", "is", null),
  );
  const inviter = await creatorFor(db, email);
  if (inviter) {
    ctx.write((await inviteCustomerStatement(db, email, inviter.id, ctx.now)).statement);
  }
  queueRewardMail(ctx, { what: "visit", aboutId: visit.id, personId: found.personId, to: [email] });
  // If they join after it, whoever gave it is who brought them.
  if (visit.member_id) {
    await useLink(
      ctx,
      visit.member_id,
      { firstName, email, mobile: typed.mobile },
      { quiet: true },
    );
  }
}
