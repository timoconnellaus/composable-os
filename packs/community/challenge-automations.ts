// What follows someone joining a challenge or leaving it (stage 184): its group, and the program
// that goes with it. How they are doing needs nothing run: the host counts it when it is asked.
import {
  BUSINESS_ZONE_OPERATION,
  businessDay,
  defineAutomation,
  type ExtensionContext,
} from "@composable-os/sdk";
import { add, FILL } from "./automations.ts";
import { CHALLENGE, ENTRY, type HostRecord, MEMBER, type Page } from "./names.ts";
import { is, text } from "./tools.ts";

const ASSIGNMENT = "programs.assignment";

const challengeIn = (ctx: ExtensionContext, id: string) =>
  ctx.ops.call<HostRecord>("record.get", { object: CHALLENGE, id });

/** Sets a person's place in a group, where they have one. */
async function setPlace(ctx: ExtensionContext, group: string, person: string, state: string) {
  const { items } = await ctx.ops.call<Page>("record.list", {
    object: MEMBER,
    filter: { and: [is("group", group), is("person", person)] },
    limit: 1,
  });
  const [place] = items;
  if (!place || place.values.state === state) return false;
  await ctx.ops.call("record.update", { object: MEMBER, id: place.id, values: { state } });
  return true;
}

export const challengeEntered = defineAutomation({
  label: "Keep a challenge's group to who is in it",
  description:
    "When someone joins a challenge that has a group, puts them in the group; when they leave " +
    "the challenge or are taken out, takes them out of the group. Someone who left only the " +
    "group is not put back.",
  trigger: { type: "record", object: ENTRY, on: ["created", "updated"] },
  steps: [
    {
      name: "place",
      label: "Put them in the group, or take them out",
      reads: [CHALLENGE, ENTRY, MEMBER],
      writes: [{ object: MEMBER, action: "create" }, { object: MEMBER }],
    },
  ],
  async run(event, step, ctx) {
    const entryId = event.record?.id;
    const moved = event.change?.action === "created" || event.change?.diff.state !== undefined;
    if (!entryId || !moved) return { skipped: "their place didn't change" };
    const back = event.change?.diff.state?.before === "left";
    return step.do("place", async () => {
      // As it is now, not as it was: someone may have joined and left in between.
      const { values } = await ctx.ops.call<HostRecord>("record.get", {
        object: ENTRY,
        id: entryId,
      });
      const person = text(values.person);
      const group = text((await challengeIn(ctx, String(values.challenge))).values.group);
      if (!person || !group) return { changed: false };
      if (values.state === "in") {
        const added = await add(ctx, group, person);
        return { changed: added || (back && (await setPlace(ctx, group, person, "in"))) };
      }
      if (values.state === "left" || values.state === "removed") {
        return { changed: await setPlace(ctx, group, person, "left") };
      }
      return { changed: false };
    });
  },
});

export const fillChallengeGroup = defineAutomation({
  label: "Fill a challenge's new group",
  description: `When a challenge is given a group after people joined, puts in up to ${FILL} of them.`,
  trigger: { type: "fieldChanged", object: CHALLENGE, field: "group", from: null },
  steps: [
    {
      name: "fill",
      label: "Put in the people in the challenge",
      reads: [ENTRY, MEMBER],
      writes: [{ object: MEMBER, action: "create", count: FILL }],
    },
  ],
  async run(event, step, ctx) {
    const challenge = event.record?.id;
    const group = text(event.record?.data?.group);
    if (!challenge || !group) return { added: 0 };
    return step.do("fill", async () => {
      let added = 0;
      let cursor: string | null = null;
      for (let read = 0; read < FILL; read += 100) {
        const page: Page = await ctx.ops.call("record.list", {
          object: ENTRY,
          filter: { and: [is("challenge", challenge), is("state", "in")] },
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        for (const one of page.items) {
          const person = text(one.values.person);
          if (person && (await add(ctx, group, person))) added++;
        }
        cursor = page.nextCursor;
        if (!cursor) break;
      }
      return { added };
    });
  },
});

export const giveProgram = defineAutomation({
  label: "Give the program that goes with a challenge",
  description:
    "When someone joins a challenge that comes with a program, gives it to them from that day, " +
    "or from the challenge's first day. Someone given it for this challenge already is left as " +
    "they are.",
  trigger: { type: "record", object: ENTRY, on: ["created", "updated"] },
  steps: [
    {
      name: "find",
      label: "Find the challenge's program and whether they have it",
      reads: [CHALLENGE, ENTRY, ASSIGNMENT],
      calls: [BUSINESS_ZONE_OPERATION],
    },
    {
      name: "give",
      label: "Give it to them",
      writes: [{ object: ASSIGNMENT }, { object: "programs.session" }],
      calls: ["x.programs.assign"],
    },
  ],
  async run(event, step, ctx) {
    const entryId = event.record?.id;
    const moved = event.change?.action === "created" || event.change?.diff.state !== undefined;
    if (!entryId || !moved) return { skipped: "their place didn't change" };
    const wanted = await step.do("find", async () => {
      const { values } = await ctx.ops.call<HostRecord>("record.get", {
        object: ENTRY,
        id: entryId,
      });
      const personId = text(values.person);
      if (!personId || values.state !== "in") return null;
      const { values: c } = await challengeIn(ctx, String(values.challenge));
      const programId = text(c.program);
      if (!programId) return null;
      const today = await businessDay(ctx);
      const from = text(c.from) ?? today;
      const { items } = await ctx.ops.call<Page>("record.list", {
        object: ASSIGNMENT,
        filter: {
          and: [
            is("person", personId),
            is("program", programId),
            { field: "startDate", op: "gte", value: from },
          ],
        },
        limit: 1,
      });
      const startDate = [today, from].sort().at(-1) as string;
      return items.length ? null : { programId, personId, startDate };
    });
    if (!wanted) return { given: false };
    await step.do("give", () => ctx.ops.call("x.programs.assign", wanted));
    return { given: true };
  },
});
