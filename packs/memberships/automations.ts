// What a member is told before an intro ends (stage 170, piece 30 of the gym app plan): the plan the
// business picked on the pass type, suggested once, three days before. The words and who is written
// to are the host's (routine-mail.ts); this only decides whether there is anything to say, and
// writes no record.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";

const PASS = "memberships.pass";
const PASS_TYPE = "memberships.passtype";
const MEMBERSHIP = "memberships.membership";
const PLAN = "memberships.plan";

const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Email {term:customers} about what comes after their pass",
} as const;

/** Three days, in minutes. */
const BEFORE = 3 * 24 * 60;

interface RecordShape {
  id: string;
  values: Record<string, unknown>;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

async function read(ctx: ExtensionContext, object: string, id: string) {
  return (await ctx.ops.call<RecordShape>("record.get", { object, id })).values;
}

async function some(ctx: ExtensionContext, object: string, and: Record<string, unknown>[]) {
  const { items } = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
    object,
    filter: { and },
    limit: 1,
  });
  return items.length > 0;
}

export const passEnding = defineAutomation({
  label: "Suggest a plan before an intro ends",
  description:
    "Three days before a pass ends, when its pass type says which plan to suggest, emails its " +
    "{term:customer} that plan. Once for each pass, and not when they have a membership, a pass " +
    "that goes on longer, or the plan is not for them. Routine email: What comes after an intro.",
  trigger: { type: "dateRelative", object: PASS, field: "until", minutesBefore: BEFORE },
  conditions: { field: "status", op: "eq", value: "active" },
  connections: [MAIL],
  steps: [
    {
      name: "decide",
      label: "Read what they have and the plan to suggest",
      reads: [PASS, PASS_TYPE, MEMBERSHIP, PLAN],
    },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const passId = event.record?.id;
    if (!passId) return { skipped: "no pass" };
    const suggest = await step.do("decide", async () => {
      const pass = await read(ctx, PASS, passId);
      const person = text(pass.person);
      const until = text(pass.until);
      const type = text(pass.passtype);
      if (text(pass.status) !== "active" || !person || !until || !type) return false;
      // Run late for one already over: nothing to say.
      if (Date.parse(until) <= Date.now()) return false;
      const planId = text((await read(ctx, PASS_TYPE, type)).suggestPlan);
      if (!planId) return false;
      if (text((await read(ctx, PLAN, planId)).status) !== "on_sale") return false;
      const theirs = { field: "person", op: "eq", value: person };
      if (
        await some(ctx, MEMBERSHIP, [
          theirs,
          { field: "status", op: "in", value: ["trialing", "active", "past_due", "paused"] },
        ])
      ) {
        return false;
      }
      if (
        await some(ctx, PASS, [
          theirs,
          { field: "status", op: "eq", value: "active" },
          { field: "until", op: "gt", value: until },
        ])
      ) {
        return false;
      }
      const about = { object: PLAN, ids: [planId], personId: person };
      const who = await ctx.ops.call<{ items: { fits: boolean }[] }>("person.whoFits", about);
      const ages = await ctx.ops.call<{ items: { fits: boolean | null }[] }>(
        "person.agesFit",
        about,
      );
      return who.items.every((one) => one.fits) && ages.items.every((one) => one.fits !== false);
    });
    if (!suggest) return { sent: 0 };
    return step.do("send", async () => {
      const { sent, held } = await ctx.routineMail.send({ kind: "passEnding", record: passId });
      return { sent, held };
    });
  },
});

export const membershipsAutomations = { passEnding };
