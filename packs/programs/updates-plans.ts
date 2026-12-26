// Weekly updates for everyone on a membership plan (stage 176), on whenever Memberships is: one
// set-up asks each person on the plan who has a coach. Somebody whose coach asks them for updates
// of their own is asked those instead. Who has the plan is read each day, so joining it or
// leaving it needs nobody to do anything.
import { defineAutomation, defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import { dateInZone } from "./timetable.ts";
import { all, and, type Filter, gymZone, id, list, type RecordShape, text } from "./tools.ts";
import { READY_QUESTIONS } from "./updates.ts";
import { type Asked, MAKES, makeNext, ownSetUps } from "./updates-automations.ts";
import {
  saveSetUp,
  setUpInput,
  setUpOut,
  setUpShape,
  UPDATE,
  updateSettings,
} from "./updates-tools.ts";

const PLAN = "memberships.plan";
const MEMBERSHIP = "memberships.membership";

/** Everyone on the plans asked about, each once and by the oldest set-up, but not who has their own. */
async function onPlans(ctx: ExtensionContext, setUps: readonly RecordShape[]): Promise<Asked[]> {
  if (!setUps.length) return [];
  const taken = new Set((await ownSetUps(ctx)).map((a) => a.person));
  const out: Asked[] = [];
  for (const setUp of setUps) {
    const { items } = await all(
      ctx,
      MEMBERSHIP,
      and(
        { field: "plan", op: "eq", value: text(setUp.values.plan) },
        { field: "status", op: "in", value: ["trialing", "active", "past_due"] },
      ) as Filter,
      { field: "createdAt", direction: "asc" },
      5000,
    );
    for (const membership of items) {
      const person = text(membership.values.person);
      if (!person || taken.has(person)) continue;
      taken.add(person);
      out.push({ setUp, person });
    }
  }
  return out;
}

const plansAsked = async (ctx: ExtensionContext) =>
  (
    await all(
      ctx,
      UPDATE,
      and({ field: "on", op: "eq", value: true }, { field: "plan", op: "is_not_null" }) as Filter,
      { field: "createdAt", direction: "asc" },
      200,
    )
  ).items;

const makePlans = async (ctx: ExtensionContext) =>
  (await updateSettings(ctx)).on
    ? makeNext(ctx, await onPlans(ctx, await plansAsked(ctx)))
    : { made: 0 };

const READS = { ...MAKES, reads: [...MAKES.reads, MEMBERSHIP] };

export const planUpdatesDaily = defineAutomation({
  label: "Make the next updates for whole plans",
  description:
    "Once a day, makes the updates to be asked for in the next day of everyone on a membership plan whose " +
    "{term:customers} are asked for them, each for their own coach. Someone with no coach, or with " +
    "updates of their own, is not asked.",
  trigger: { type: "schedule", cron: "10 3 * * *" },
  steps: [{ name: "make", label: "Make the next ones", ...READS }],
  async run(_event, step, ctx) {
    return step.do("make", () => makePlans(ctx));
  },
});

export const planUpdateSetUp = defineAutomation({
  label: "Ask a plan, when its update is set up",
  description:
    "When updates are set up or changed for everyone on a membership plan, makes the next ones.",
  trigger: { type: "record", object: UPDATE, on: ["created", "updated"] },
  conditions: { field: "plan", op: "is_not_null" },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "make", label: "Make the next ones", ...READS }],
  async run(_event, step, ctx) {
    return step.do("make", () => makePlans(ctx));
  },
});

export const updatePlans = defineTool({
  description:
    "The membership plans, and the updates asked of everyone on each: the questions, how often, " +
    "by when, whether it is on. With what a new one starts with. Read-only.",
  input: z.object({}),
  output: z.object({
    allowed: z.boolean(),
    today: z.string(),
    plans: z.array(
      z.object({
        planId: z.string(),
        plan: z.string().nullable(),
        setUp: setUpOut.nullable(),
      }),
    ),
    start: z.object({
      every: setUpInput.every,
      day: setUpInput.day,
      hour: z.number(),
      questions: setUpInput.questions,
    }),
  }),
  risk: "read",
  permission: "programs:clients",
  async handler(_input, ctx) {
    const [settings, zone, plans, setUps] = await Promise.all([
      updateSettings(ctx),
      gymZone(ctx),
      list(ctx, PLAN, { sort: { field: "title", direction: "asc" }, limit: 200 }),
      all(
        ctx,
        UPDATE,
        { field: "plan", op: "is_not_null" },
        { field: "createdAt", direction: "asc" },
        200,
      ),
    ]);
    const today = dateInZone(new Date(), zone);
    return {
      allowed: settings.on,
      today,
      plans: plans.items.map((p) => {
        const setUp = setUps.items.find((s) => text(s.values.plan) === p.id);
        return {
          planId: p.id,
          plan: text(p.values.title) ?? p.title ?? null,
          setUp: setUp ? setUpShape(setUp, today) : null,
        };
      }),
      start: {
        every: settings.every,
        day: settings.day,
        hour: settings.hour,
        questions: READY_QUESTIONS.map((q) => ({ ...q })),
      },
    };
  },
});

export const updatePlanSave = defineTool({
  description:
    "Ask everyone on a membership plan for an update, as updateSave does for one client: each " +
    "person on the plan who has a coach, sent to that coach. Someone whose coach asks them for " +
    "updates of their own is asked those instead. Turned off, no more are asked for.",
  input: z.object({ planId: id, ...setUpInput }),
  output: setUpOut,
  risk: "write",
  permission: "programs:clients",
  humanOnly: true,
  async handler({ planId, ...input }, ctx) {
    return saveSetUp(ctx, input, { plan: planId });
  },
});
