// Bring a friend, a visit to give away, milestones and perks as a customer reads them, and the page a
// friend opens (stage 189, ADRs 2490 and 2493). What the business sets and staff do is in rewards.ts.
//
//   me.friends          a signed-in customer    what each gets, my link, my friends, a visit to give
//   me.friends.link     a signed-in customer    my link, made the first time
//   me.friends.use      a signed-in customer    I came through somebody's link
//   me.friends.visit    a signed-in customer    a link that gives a friend a visit
//   me.rewards          a signed-in customer    what I was given, and a milestone just reached
//   me.rewards.seen     a signed-in customer    close that milestone's card
//   me.perks            a signed-in customer    the perks I may use
//   me.perks.code       a signed-in customer    one perk's code
//   friend.page         whoever has the link    who sent it, and what it gives
//   friend.join         whoever has the link    leave a name and an email, to join later
//   friend.visit        whoever has the link    take the visit
import { z } from "zod";
import { birthDateSchema } from "../ages/dates.ts";
import { businessName, firstNameOf } from "../agreements/copy.ts";
import { usableAddress } from "../customers/address-person.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { hasWebAddress } from "../family/names.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { friendUrl, linkOf, makeLink, useLink, useSignedIn, whoseLink } from "../rewards/link.ts";
import { nameIn } from "../rewards/mail.ts";
import { perksFor } from "../rewards/perks.ts";
import { hadThisYear } from "../rewards/referral.ts";
import { type FriendTerms, loadRewards } from "../rewards/settings.ts";
import { invitesOf, rewardsOf } from "../rewards/shown.ts";
import {
  bringsFriends,
  makeVisit,
  passOf,
  takeVisit,
  toGive,
  visitByCode,
} from "../rewards/visits.ts";
import { bothGet } from "../rewards/words.ts";
import { loadTimezone } from "../settings.ts";
import { onLink } from "./link-signing.ts";
import { givenOut, inviteOut } from "./rewards.ts";

const MINE = {
  audiences: ["customer"] as ["customer"],
  hostInternal: true,
  mcp: { expose: false },
};
const code = z.string().min(1).max(40).describe("The code in the link");
/** What a friend typed is on their row, never in the audit. */
const TYPED = ["code", "firstName", "lastName", "email", "mobile", "birthDate"];
/** A milestone's card is on Home for this long. */
const CARD_MS = 14 * 24 * 3_600_000;

function me(ctx: HandlerContext): string {
  if (ctx.principal.kind !== "customer") {
    throw new ForbiddenError("This is for a signed-in customer");
  }
  return ctx.principal.personId;
}

const origin = async (ctx: HandlerContext) => (await ctx.integrations?.appOrigin?.()) ?? "";

const termsOut = z.object({
  words: z.string().describe("You both get $30.00 off your next payment."),
  stay: z.object({ unit: z.enum(["days", "payments"]), count: z.number() }),
  joinWithin: z.number().describe("Days to join after using the link"),
});
const termsOf = (terms: FriendTerms, words: string) => ({
  words,
  stay: terms.stay,
  joinWithin: terms.joinWithin,
});

const visitOut = z.object({
  title: z.string().describe("The pass a friend gets"),
  left: z.number(),
  url: z.string().nullable().describe("The link made and not used yet"),
  until: z.string().nullable(),
  every: z.enum(["month", "once"]),
});

export const meFriends = defineOperation({
  name: "me.friends",
  description:
    "Bringing a friend, as a signed-in customer: what each of you gets and when, your link, how " +
    "far each friend has got (a first name only), and a visit you can give away. Read-only.",
  input: z.object({}),
  output: z.object({
    on: z.boolean(),
    terms: termsOut.nullable(),
    url: z.string().nullable().describe("Null until me.friends.link makes it"),
    most: z.number().nullable().describe("The most rewards in 12 months"),
    had: z.number().describe("Those you had in the last 12 months"),
    invites: z.array(inviteOut),
    visit: visitOut.nullable().describe("Null when there is none to give"),
    timezone: z.string(),
  }),
  permission: "records:read",
  risk: "read",
  ...MINE,
  redactResult: ["url", "name"],
  async handler(_input, ctx) {
    const mine = me(ctx);
    const [settings, currency, link, invites, had, visit, at, member, { timezone }] =
      await Promise.all([
        loadRewards(ctx.db),
        loadOrderCurrency(ctx.db),
        linkOf(ctx, mine),
        invitesOf(ctx.db, mine),
        hadThisYear(ctx.db, mine, ctx.now),
        toGive(ctx, mine),
        origin(ctx),
        loadRewards(ctx.db).then((set) => bringsFriends(ctx, mine, set)),
        loadTimezone(ctx.db),
      ]);
    const { friends } = settings;
    const on = friends.on && member;
    return {
      on,
      terms: on ? termsOf(friends, bothGet(friends, currency, "member", "Your friend")) : null,
      url: on && link ? friendUrl(at, link) : null,
      most: on ? friends.most : null,
      had,
      // Never that somebody was a customer before: a link could be used to ask who is one.
      invites: invites.map((one) =>
        one.state === "not_new"
          ? { ...one, state: one.joinBy > ctx.now ? ("invited" as const) : ("late" as const) }
          : one,
      ),
      timezone,
      visit: visit && {
        title: visit.title,
        left: visit.left,
        url: visit.open ? friendUrl(at, visit.open.code) : null,
        until: visit.open?.until ?? null,
        every: settings.visit.every,
      },
    };
  },
});

export const meFriendsLink = defineOperation({
  name: "me.friends.link",
  description:
    "Your own link to send a friend, as a signed-in customer: made the first time, the same one " +
    "after that.",
  input: z.object({}),
  output: z.object({ url: z.string() }),
  permission: "records:write",
  risk: "write",
  ...MINE,
  redactResult: ["url"],
  auditSummary: () => ({}),
  async handler(_input, ctx) {
    const mine = me(ctx);
    const set = await loadRewards(ctx.db);
    if (!set.friends.on) {
      throw new ConflictError("There is no reward for bringing a friend just now.", {
        rule: "friend_off",
      });
    }
    if (!(await bringsFriends(ctx, mine, set))) {
      throw new ConflictError("Join first, then you can bring a friend.", { rule: "friend_off" });
    }
    return { url: friendUrl(await origin(ctx), await makeLink(ctx, mine)) };
  },
});

export const meFriendsUse = defineOperation({
  name: "me.friends.use",
  description:
    "Say whose link you came through, as a signed-in customer who has not joined yet. Refused with " +
    "the reason when you are a customer already, were one in the last two years, or used another " +
    "friend's link first.",
  input: z.object({ code }).strict(),
  output: z.object({ used: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  ...MINE,
  redact: ["code"],
  async handler(input, ctx) {
    await useSignedIn(ctx, input.code, me(ctx));
    return { used: true as const };
  },
});

export const meFriendsVisit = defineOperation({
  name: "me.friends.visit",
  description:
    "A link that gives a friend their own free visit, as a signed-in customer: the one not used " +
    "yet, or a new one when you have one to give. It is for somebody new, and runs out.",
  input: z.object({}),
  output: z.object({ url: z.string(), until: z.string() }),
  permission: "records:write",
  risk: "write",
  ...MINE,
  redactResult: ["url"],
  auditSummary: (output) => ({ until: output.until }),
  async handler(_input, ctx) {
    const made = await makeVisit(ctx, me(ctx));
    return { url: friendUrl(await origin(ctx), made.code), until: made.until };
  },
});

export const meRewards = defineOperation({
  name: "me.rewards",
  description:
    "What you were given for a friend or a milestone, as a signed-in customer, newest first, and " +
    "the milestone you just reached, until you close it. Read-only.",
  input: z.object({}),
  output: z.object({
    rewards: z.array(givenOut),
    reached: z
      .object({
        id: z.string(),
        unit: z.enum(["visits", "years"]),
        reached: z.number(),
        gives: z.string().nullable().describe("What came with it"),
        what: givenOut.shape.what.nullable(),
      })
      .nullable(),
  }),
  permission: "records:read",
  risk: "read",
  ...MINE,
  async handler(_input, ctx) {
    const mine = me(ctx);
    const [given, last] = await Promise.all([
      rewardsOf(ctx.db, mine),
      ctx.db
        .selectFrom("core_milestone")
        .select(["id", "unit", "reached"])
        .where("person_id", "=", mine)
        .where("seen_at", "is", null)
        .where("created_at", ">", new Date(Date.parse(ctx.now) - CARD_MS).toISOString())
        .orderBy("created_at", "desc")
        .limit(1)
        .executeTakeFirst(),
    ]);
    // Taken back is between staff and them, and is not said here.
    const rewards = given.filter((one) => one.state !== "taken_back");
    const reached = last && { id: last.id, unit: last.unit, reached: Number(last.reached) };
    const gave = rewards.find(
      (one) => one.milestone?.unit === reached?.unit && one.milestone?.reached === reached?.reached,
    );
    return {
      rewards: rewards.map(({ left: _l, movedTo: _m, takenWhy: _t, ...one }) => one),
      reached: reached
        ? { ...reached, gives: gave?.words ?? null, what: gave?.what ?? null }
        : null,
    };
  },
});

export const meRewardsSeen = defineOperation({
  name: "me.rewards.seen",
  description: "Close the card about a milestone you reached, as a signed-in customer.",
  input: z.object({ id: z.string().min(1).max(64).describe("The milestone (mst_…)") }),
  output: z.object({ seen: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  ...MINE,
  async handler(input, ctx) {
    const mine = me(ctx);
    const row = await ctx.db
      .selectFrom("core_milestone")
      .select("id")
      .where("id", "=", input.id)
      .where("person_id", "=", mine)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("milestone", input.id);
    ctx.write(
      ctx.db
        .updateTable("core_milestone")
        .set({ seen_at: ctx.now })
        .where("id", "=", row.id)
        .where("seen_at", "is", null),
    );
    return { seen: true as const };
  },
});

export const mePerks = defineOperation({
  name: "me.perks",
  description:
    "The offers from other businesses you may use, as a signed-in customer: by your plan, your " +
    "location and how long you have been one. A code is not here: me.perks.code gives it. " +
    "Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string().describe("The business that gives it"),
        words: z.string(),
        picture: z.string().nullable().describe("A picture (med_…)"),
        code: z.boolean().describe("There is a code; else they show the screen"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  ...MINE,
  async handler(_input, ctx) {
    const perks = await perksFor(ctx.db, me(ctx), ctx.now);
    return {
      items: perks.map((perk) => ({
        id: perk.id,
        name: perk.name,
        words: perk.words,
        picture: perk.picture,
        code: perk.code !== null,
      })),
    };
  },
});

export const mePerksCode = defineOperation({
  name: "me.perks.code",
  description:
    "The code of one offer you may use, as a signed-in customer; null for one that is used by " +
    "showing the screen. Judged afresh, and each showing is recorded.",
  input: z.object({ id: z.string().min(1).max(40) }),
  output: z.object({ code: z.string().nullable() }),
  permission: "records:read",
  risk: "write",
  ...MINE,
  redactResult: ["code"],
  auditSummary: (output) => ({ shown: output.code !== null }),
  async handler(input, ctx) {
    const perk = (await perksFor(ctx.db, me(ctx), ctx.now)).find((one) => one.id === input.id);
    if (!perk) throw new NotFoundError("perk", input.id);
    return { code: perk.code };
  },
});

// --- The friend's page -----------------------------------------------------------------------------

const wrong = async (ctx: HandlerContext) => {
  await ctx.refused?.();
  return new NotFoundError("link", "");
};

export const friendPage = defineOperation({
  ...onLink,
  name: "friend.page",
  description:
    "The page a friend opens from a customer's link: the first name of who sent it, the business, " +
    "and what it gives. Either for joining, or a free visit of their own. A wrong code is not " +
    "found. Read-only.",
  input: z.object({ code }).strict(),
  output: z.object({
    business: z.string(),
    member: z.string().nullable().describe("The first name of who sent it"),
    join: termsOut.nullable().describe("What joining through it gives; null when that is off"),
    visit: z
      .object({
        title: z.string(),
        until: z.string(),
        state: z.enum(["open", "used", "over"]),
      })
      .nullable(),
  }),
  permission: "records:read",
  risk: "read",
  publicLimit: { tier: "read", addressCounts: "invalid" },
  redact: ["code"],
  redactResult: ["member"],
  auditSummary: (output) => ({ visit: output.visit?.state ?? null }),
  async handler(input, ctx) {
    const visit = await visitByCode(ctx, input.code);
    const memberId = visit ? visit.member_id : await whoseLink(ctx, input.code);
    if (!visit && !memberId) throw await wrong(ctx);
    const [{ friends }, currency, business, first, pass] = await Promise.all([
      loadRewards(ctx.db),
      loadOrderCurrency(ctx.db),
      businessName(ctx.db),
      memberId ? firstNameOf(ctx.db, memberId) : null,
      visit ? passOf(ctx, visit.pass) : null,
    ]);
    const member = nameIn(first, "") || null;
    return {
      business: business.name,
      member,
      join:
        friends.on && !visit
          ? termsOf(friends, bothGet(friends, currency, "friend", member ?? "Your friend"))
          : null,
      visit: visit && {
        title: pass?.title ?? "",
        until: visit.until,
        state: visit.used_at
          ? ("used" as const)
          : visit.until <= ctx.now || !pass
            ? ("over" as const)
            : ("open" as const),
      },
    };
  },
});

const mobile = z
  .string()
  .trim()
  .max(40)
  .regex(/^\+?[\d\s().-]{6,}$/, "A phone number");

/** It goes into an email to the address beside it. */
function plainName(name: string, field: string): string {
  if (hasWebAddress(name)) {
    throw new ValidationError("A name can't have a web address in it.", {
      rule: "name_web_address",
      field,
    });
  }
  return name;
}

export const friendJoin = defineOperation({
  ...onLink,
  name: "friend.join",
  description:
    "Leave your first name and email from a customer's link, so that joining later counts for you " +
    "both. The answer is the same for everybody: an email to that address says what is true.",
  input: z
    .object({
      code,
      firstName: z.string().trim().min(1).max(60),
      email: z.string().trim().min(3).max(200),
      mobile: mobile.nullish(),
    })
    .strict(),
  output: z.object({ sent: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  publicLimit: { tier: "write", perCaller: { by: "email" }, addressCounts: "invalid" },
  redact: TYPED,
  async handler(input, ctx) {
    const memberId = await whoseLink(ctx, input.code);
    if (!memberId) throw await wrong(ctx);
    const { friends } = await loadRewards(ctx.db);
    if (!friends.on) {
      throw new ConflictError("This offer has ended. You can still join.", { rule: "friend_off" });
    }
    await useLink(ctx, memberId, {
      firstName: plainName(input.firstName, "firstName"),
      email: await usableAddress(ctx, input.email),
      mobile: input.mobile ?? null,
    });
    return { sent: true as const };
  },
});

export const friendVisit = defineOperation({
  ...onLink,
  name: "friend.visit",
  description:
    "Take the free visit a customer's link gives, for somebody who has not been before: it goes on " +
    "a record of your own, and an email says how to use it. Under 18, a parent or guardian " +
    "arranges it at the desk.",
  input: z
    .object({
      code,
      firstName: z.string().trim().min(1).max(60),
      lastName: z.string().trim().min(1).max(60),
      email: z.string().trim().min(3).max(200),
      mobile,
      birthDate: birthDateSchema,
    })
    .strict(),
  output: z.object({ given: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  publicLimit: { tier: "write", perCaller: { by: "email" }, addressCounts: "invalid" },
  redact: TYPED,
  async handler(input, ctx) {
    const visit = await visitByCode(ctx, input.code);
    if (!visit) throw await wrong(ctx);
    const { code: _, ...typed } = input;
    await takeVisit(ctx, visit, {
      ...typed,
      firstName: plainName(typed.firstName, "firstName"),
      lastName: plainName(typed.lastName, "lastName"),
    });
    return { given: true as const };
  },
});

export const friendOperations = [
  meFriends,
  meFriendsLink,
  meFriendsUse,
  meFriendsVisit,
  meRewards,
  meRewardsSeen,
  mePerks,
  mePerksCode,
  friendPage,
  friendJoin,
  friendVisit,
] as const;
