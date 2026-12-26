// The location a person calls home (stage 168, ADR 2282), and what the business lets members do
// with it. Nothing here is asked while a business has one location.
//
//   me.location.get / .set          a signed-in customer's own, or someone they act for
//   person.location.get / .set      staff, for one Person
//   location.settings.get / .set    whether members move it, how often, and when the price follows
import { z } from "zod";
import { ForbiddenError, ValidationError } from "../errors.ts";
import { homeOf, homesOf, loadHomeSettings, mayMoveHome } from "../locations/home.ts";
import { type AgreedPrices, moveHome, paidBy, pricesWithHome } from "../locations/home-move.ts";
import { HOME_DEFAULTS, HOME_SETTING, homeSettingsSchema } from "../locations/home-settings.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { rowUserId } from "../users.ts";
import { isChild } from "../visibility/guardians.ts";
import { ownOrDependant, requireSeen } from "./ages.ts";
import { locationSeen } from "./location.ts";

const personId = z.string().min(1).max(64).describe("The Person (per_…)");
const forPerson = personId.optional().describe("Someone you act for; leave out for yourself");
const locationId = z.string().min(1).max(64).describe("A location's id (loc_…)");

const pricesOut = z
  .array(
    z.object({
      subscriptionId: z.string(),
      title: z.string().describe("The plan"),
      was: z.number().int().describe("One payment now, in minor units"),
      amount: z.number().int().describe("One payment there, in minor units"),
      currency: z.string(),
      every: z.object({ interval: z.enum(["week", "month", "year"]), count: z.number().int() }),
      from: z.string().describe("The first payment at the new price"),
    }),
  )
  .describe("What they pay that changes with it; empty: nothing does");

const homeOut = z.object({
  location: z.string().nullable().describe("The home location; the main one until they choose"),
  chosen: z.boolean().describe("Whether anyone has said it for them, or it is only the main one"),
  prices: pricesOut,
});

async function homeFor(ctx: HandlerContext, person: string, to: string | undefined) {
  const chosen = (await homesOf(ctx.db, [person])).has(person);
  const location = await homeOf(ctx.db, person);
  const planned =
    to && to !== location
      ? await pricesWithHome(ctx, person, to, await loadHomeSettings(ctx.db))
      : [];
  return { location, chosen, planned };
}

const shown = (p: Awaited<ReturnType<typeof pricesWithHome>>[number]) => ({
  subscriptionId: p.subscriptionId,
  title: p.title,
  was: p.was,
  amount: p.amount,
  currency: p.currency,
  every: p.every,
  from: p.from,
});

export const meLocationGet = defineOperation({
  name: "me.location.get",
  description:
    "Your home location, or that of someone you act for, as a signed-in customer: which it is, " +
    "whether you may change it yourself and from when, and, with `to`, what you would pay there. " +
    "What someone else pays is never said: where it would change, `canChange` is false. " +
    "Read-only.",
  input: z
    .object({
      personId: forPerson,
      to: locationId.optional().describe("Also say what moving here would change"),
    })
    .strict(),
  output: homeOut.extend({
    canChange: z.boolean(),
    from: z.string().nullable().describe("The first day it can be changed (YYYY-MM-DD)"),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const { personId: id, self } = await ownOrDependant(ctx, input.personId);
    if (input.to) await requireShown(ctx, input.to);
    const may = await mayMoveHome(ctx, id);
    const child = self && (await isChild(ctx.db, id));
    const { planned, ...home } = await homeFor(ctx, id, input.to);
    // An amount is for whoever pays it, as `subscription.list` has it.
    const { own, others } = paidBy(ctx, planned);
    return {
      ...home,
      prices: own.map(shown),
      canChange: may.can && !child && !others.length,
      from: may.from,
    };
  },
});

/** A location the public is shown, or nothing at all. */
async function requireShown(ctx: HandlerContext, id: string): Promise<void> {
  if (await locationSeen(ctx, id)) return;
  throw new ValidationError("There is no such location", { field: "location" });
}

export const meLocationSet = defineOperation({
  name: "me.location.set",
  description:
    "Change your home location, or that of someone you act for, as a signed-in customer. What " +
    "you pay moves to the new location's price when the business says; pass `prices` as " +
    "me.location.get showed them, or it is refused with rule home_prices. Refused while the " +
    "business does not let customers change it, or too soon after the last time.",
  input: z
    .object({
      location: locationId,
      personId: forPerson,
      prices: z
        .array(z.object({ subscriptionId: z.string().max(64), amount: z.number().int() }))
        .max(20)
        .default([])
        .describe("The new prices you were shown"),
    })
    .strict(),
  output: homeOut,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const { personId: id, self } = await ownOrDependant(ctx, input.personId);
    await requireShown(ctx, input.location);
    // What a child's place costs is their parent's to change.
    if (self && (await isChild(ctx.db, id))) {
      throw new ForbiddenError("Your parent or guardian changes your home location.", {
        rule: "home_guardian",
      });
    }
    const agreed: AgreedPrices = input.prices;
    const { prices } = await moveHome(ctx, id, input.location, "member", agreed);
    return { location: input.location, chosen: true, prices: prices.map(shown) };
  },
});

export const personLocationGet = defineOperation({
  name: "person.location.get",
  description:
    "A person's home location, and, with `to`, what they would pay with it there. Staff only. " +
    "Read-only.",
  input: z.object({ personId, to: locationId.optional() }),
  output: homeOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    const { planned, ...home } = await homeFor(ctx, input.personId, input.to);
    return { ...home, prices: planned.map(shown) };
  },
});

export const personLocationSet = defineOperation({
  name: "person.location.set",
  description:
    "Change a person's home location for them, whatever the business lets customers do. What they " +
    "pay moves to the new location's price when the business says (person.location.get with `to` " +
    "shows it first). An AI's request waits for a person.",
  input: z.object({ personId, location: locationId }),
  output: homeOut,
  permission: "records:write",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // It can change what somebody is charged: an AI drafts, a person applies.
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    const { prices } = await moveHome(ctx, input.personId, input.location, "staff");
    return { location: input.location, chosen: true, prices: prices.map(shown) };
  },
});

export const locationSettingsGet = defineOperation({
  name: "location.settings.get",
  description:
    "What the business chose about home locations: whether customers change theirs, how long they " +
    "wait, and when they start paying the new location's price. Read-only.",
  input: z.object({}),
  output: homeSettingsSchema,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return loadHomeSettings(ctx.db);
  },
});

export const locationSettingsSet = defineOperation({
  name: "location.settings.set",
  description:
    "Change what the business lets customers do with their home location: change it themselves or " +
    "not, days after joining before the first time, weeks between changes, and which payment " +
    "starts the new location's price. Left out: as it is. An AI's request waits for a person.",
  input: homeSettingsSchema.partial(),
  output: homeSettingsSchema,
  permission: "settings:manage",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const before = await loadHomeSettings(ctx.db);
    const after = homeSettingsSchema.parse({
      ...HOME_DEFAULTS,
      ...before,
      ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)),
    });
    const row = {
      value: JSON.stringify(after),
      updated_at: ctx.now,
      updated_by: rowUserId(ctx.user),
    };
    ctx.write(
      ctx.db
        .insertInto("core_settings")
        .values({ key: HOME_SETTING, ...row })
        .onConflict((oc) => oc.column("key").doUpdateSet(row)),
    );
    ctx.recordChange({ object: "settings", id: HOME_SETTING, action: "update", before, after });
    return after;
  },
});

export const homeLocationOperations = [
  meLocationGet,
  meLocationSet,
  personLocationGet,
  personLocationSet,
  locationSettingsGet,
  locationSettingsSet,
] as const;
