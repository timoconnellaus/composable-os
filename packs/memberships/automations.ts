// What a member is told before a pass ends (stages 170 and 182): every morning, passes with 14 days
// left and with 3, and with 3 the plan the business picked on the pass type to follow it. The words
// and who is written to are the host's (routine-mail.ts); this only decides whether there is
// anything to say, and writes no record.
import { defineAutomation, type ExtensionContext, momentAt, todayIn } from "@composable-os/sdk";

const PASS = "memberships.pass";
const PASS_TYPE = "memberships.passtype";
const MEMBERSHIP = "memberships.membership";
const PLAN = "memberships.plan";

const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Email {term:customers} about what comes after their pass",
} as const;

const DAY_MS = 86_400_000;
/** How many days before its last one a pass is told of. */
const TOLD_AT = [14, 3] as const;
/** The most passes one morning's run reads for each: more than any gym ends in a day. */
const PAGE = 100;
const PAGES = 20;

interface RecordShape {
  id: string;
  values: Record<string, unknown>;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

async function read(ctx: ExtensionContext, object: string, id: string) {
  return (await ctx.ops.call<RecordShape>("record.get", { object, id })).values;
}

/** What each pass has left, as the host counts it; null: as many as they like. */
async function leftOf(ctx: ExtensionContext, passes: readonly RecordShape[]) {
  const items = new Map<string, number | null>();
  for (let at = 0; at < passes.length; at += PAGE) {
    const counted = await ctx.ops.call<{
      items: { id: string; period?: { left?: number | null } | null }[];
    }>("allowance.list", { object: PASS, ids: passes.slice(at, at + PAGE).map((p) => p.id) });
    for (const one of counted.items) items.set(one.id, one.period?.left ?? null);
  }
  return items;
}

async function some(ctx: ExtensionContext, object: string, and: Record<string, unknown>[]) {
  const { items } = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
    object,
    filter: { and },
    limit: 1,
  });
  return items.length > 0;
}

/** Whether to suggest the plan its pass type names, three days before it ends. */
async function suggests(ctx: ExtensionContext, pass: Record<string, unknown>): Promise<boolean> {
  const type = text(pass.passtype);
  const planId = type ? text((await read(ctx, PASS_TYPE, type)).suggestPlan) : null;
  if (!planId) return false;
  if (text((await read(ctx, PLAN, planId)).status) !== "on_sale") return false;
  const about = { object: PLAN, ids: [planId], personId: text(pass.person) };
  const who = await ctx.ops.call<{ items: { fits: boolean }[] }>("person.whoFits", about);
  const ages = await ctx.ops.call<{ items: { fits: boolean | null }[] }>("person.agesFit", about);
  return who.items.every((one) => one.fits) && ages.items.every((one) => one.fits !== false);
}

/** Whether they have something that goes on longer: a membership, or another pass. */
async function hasMore(ctx: ExtensionContext, pass: Record<string, unknown>): Promise<boolean> {
  const theirs = { field: "person", op: "eq", value: text(pass.person) };
  return (
    (await some(ctx, MEMBERSHIP, [
      theirs,
      { field: "status", op: "in", value: ["trialing", "active", "past_due", "paused"] },
    ])) ||
    (await some(ctx, PASS, [
      theirs,
      { field: "status", op: "eq", value: "active" },
      { field: "until", op: "gt", value: text(pass.until) },
    ]))
  );
}

type Message = { record: string; kind: "passEnding" | "passRunningOut"; message?: string };

export const passEnding = defineAutomation({
  label: "Tell people their pass is running out",
  description:
    "Every morning, emails each {term:customer} whose pass ends in 14 days or in 3, with a link to " +
    "book. With 3 days left, when the pass type says which plan to suggest, it suggests that plan " +
    "instead. Not when the pass is used up or was never that long, nor when they have a membership " +
    "or a pass that goes on longer. Routine email: A pass running out, and What comes after an intro.",
  trigger: { type: "schedule", cron: "0 9 * * *" },
  connections: [MAIL],
  steps: [
    {
      name: "decide",
      label: "Find the passes ending in 14 days or 3, and what to say",
      reads: [PASS, PASS_TYPE, MEMBERSHIP, PLAN],
      calls: ["settings.timezone", "allowance.list", "person.whoFits", "person.agesFit"],
    },
    { name: "send", label: "Email each {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const messages = await step.do("decide", async () => {
      const { timezone } = await ctx.ops.call<{ timezone: string }>("settings.timezone", {});
      const today = event.period?.slice(0, 10) ?? todayIn(timezone);
      const midnight = (days: number) =>
        momentAt(
          new Date(Date.parse(`${today}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10),
          0,
          0,
          timezone,
        );
      const found: Message[] = [];
      for (const days of TOLD_AT) {
        const ending: RecordShape[] = [];
        let cursor: string | null = null;
        for (let page = 0; page < PAGES; page += 1) {
          const list: { items: RecordShape[]; nextCursor?: string | null } = await ctx.ops.call(
            "record.list",
            {
              object: PASS,
              filter: {
                and: [
                  { field: "status", op: "eq", value: "active" },
                  { field: "until", op: "gte", value: midnight(days) },
                  { field: "until", op: "lt", value: midnight(days + 1) },
                ],
              },
              sort: { field: "until", direction: "asc" },
              limit: PAGE,
              ...(cursor ? { cursor } : {}),
            },
          );
          ending.push(...list.items);
          cursor = list.nextCursor ?? null;
          if (!cursor) break;
        }
        const counts = await leftOf(ctx, ending);
        for (const { id, values } of ending) {
          if (!text(values.person) || counts.get(id) === 0) continue;
          if (await hasMore(ctx, values)) continue;
          if (days === 3 && (await suggests(ctx, values))) {
            found.push({ record: id, kind: "passEnding" });
            continue;
          }
          const waits = !text(values.from) && Boolean(text(values.starts));
          // One of 14 days is not told on its first day that it has 14 left.
          const from = text(values.from);
          const until = text(values.until);
          const lasts = from && until ? (Date.parse(until) - Date.parse(from)) / DAY_MS : null;
          if (!waits && lasts !== null && lasts <= days * 2) continue;
          found.push({
            record: id,
            kind: "passRunningOut",
            message: waits ? "notStarted" : "ends",
          });
        }
      }
      return found;
    });
    if (!messages.length) return { sent: 0 };
    return step.do("send", async () => {
      let sent = 0;
      for (const message of messages) sent += (await ctx.routineMail.send(message)).sent;
      return { sent };
    });
  },
});

export const handOver = defineAutomation({
  label: "Give new {term:customers} what comes with their plan",
  description:
    "When someone joins a plan that comes with something you hand over (a T-shirt), makes a task to " +
    "give it to them. Not when they have been on that plan before.",
  trigger: { type: "record", object: MEMBERSHIP, on: ["created"] },
  steps: [
    {
      name: "give",
      label: "Make a task to hand it over",
      reads: [MEMBERSHIP, PLAN],
      writes: [{ object: "task", action: "create", count: 1, titles: ["Give a new member"] }],
    },
  ],
  async run(event, step, ctx) {
    const data = event.record?.data;
    const [person, planId] = [text(data?.person), text(data?.plan)];
    if (!person || !planId) return { made: false };
    return step.do("give", async () => {
      const plan = await read(ctx, PLAN, planId);
      const thing = text(plan.comesWithThing);
      if (!thing) return { made: false };
      const { items } = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
        object: MEMBERSHIP,
        filter: {
          and: [
            { field: "person", op: "eq", value: person },
            { field: "plan", op: "eq", value: planId },
          ],
        },
        limit: 2,
      });
      if (items.length > 1) return { made: false };
      await ctx.ops.call("task.create", {
        title: `Give a new member: ${thing}`,
        notes: `It comes with ${text(plan.title) ?? "their plan"}.`,
        assigneeId: null,
        links: [{ object: "person", id: person }],
      });
      return { made: true };
    });
  },
});

export const membershipsAutomations = { passEnding, handOver };
