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
import { joinsFor } from "./people.ts";
import { childrenOf, is, text } from "./tools.ts";

const challengeIn = (ctx: ExtensionContext, id: string) =>
  ctx.ops.call<HostRecord>("record.get", { object: CHALLENGE, id });

/** Puts someone's place in a group with them in the challenge, or not. Whether anything changed. */
async function keepPlace(
  ctx: ExtensionContext,
  group: string,
  person: string,
  joined: { in: boolean; back: boolean },
): Promise<boolean> {
  // A child is in no group (ADR 2191): their parents are, for them.
  const [joins] = await joinsFor(ctx, [person]);
  if (!joins) return false;
  const child = joins.child ? person : null;
  let changed = false;
  for (const one of joins.join) {
    if (joined.in && (await add(ctx, group, one, child))) {
      changed = true;
      continue;
    }
    const { items } = await ctx.ops.call<Page>("record.list", {
      object: MEMBER,
      filter: { and: [is("group", group), is("person", one)] },
      limit: 1,
    });
    const [place] = items;
    const values = place ? placeNow(place, child, joined) : null;
    if (!place || !values) continue;
    await ctx.ops.call("record.update", { object: MEMBER, id: place.id, values });
    changed = true;
  }
  return changed;
}

/** What changes of a place somebody has already; null for nothing. */
function placeNow(
  place: HostRecord,
  child: string | null,
  joined: { in: boolean; back: boolean },
): Record<string, unknown> | null {
  const children = childrenOf(place);
  const there = place.values.state === "in";
  if (joined.in) {
    if (!there) return joined.back ? { state: "in", forChild: child ? [child] : null } : null;
    // There for a child until now, and in the challenge themselves.
    return !child && children ? { forChild: null } : null;
  }
  // A place for a child ends with that child's; one's own ends with one's own.
  if (!there || Boolean(child) !== Boolean(children)) return null;
  if (child && !children?.includes(child)) return null;
  const left = children?.filter((one) => one !== child) ?? [];
  return left.length ? { forChild: left } : { state: "left" };
}

export const challengeEntered = defineAutomation({
  label: "Keep a challenge's group to who is in it",
  description:
    "When someone joins a challenge that has a group, puts them in the group; when they leave " +
    "the challenge or are taken out, takes them out of the group. For a child it is their " +
    "parents, never the child. Someone who left only the group is not put back.",
  trigger: { type: "record", object: ENTRY, on: ["created", "updated"] },
  steps: [
    {
      name: "place",
      label: "Put them in the group, or take them out",
      reads: [CHALLENGE, ENTRY, MEMBER],
      writes: [
        { object: MEMBER, action: "create", count: 10 },
        { object: MEMBER, action: "update", count: 10 },
      ],
      calls: ["circle.whoJoins"],
    },
  ],
  async run(event, step, ctx) {
    const entryId = event.record?.id;
    const moved = event.change?.action === "created" || event.change?.diff.state !== undefined;
    if (!entryId || !moved) return { skipped: "their place didn't change" };
    const rejoined = event.change?.diff.state?.before === "left";
    return step.do("place", async () => {
      // As it is now, not as it was: someone may have joined and left in between.
      const { values } = await ctx.ops.call<HostRecord>("record.get", {
        object: ENTRY,
        id: entryId,
      });
      const person = text(values.person);
      const group = text((await challengeIn(ctx, String(values.challenge))).values.group);
      if (!person || !group || values.state === "pending") return { changed: false };
      // Taken out and added again, they have a second place: the old one took them out of the group.
      const { items } = await ctx.ops.call<Page>("record.list", {
        object: ENTRY,
        filter: { and: [is("challenge", String(values.challenge)), is("person", person)] },
        limit: 100,
      });
      const states = items.map((one) => one.values.state);
      const back = rejoined || states.includes("removed");
      return {
        changed: await keepPlace(ctx, group, person, { in: states.includes("in"), back }),
      };
    });
  },
});

export const fillChallengeGroup = defineAutomation({
  label: "Fill a challenge's new group",
  description: `When a challenge is given a group after people joined, puts in up to ${FILL} of them, and for a child their parents.`,
  trigger: { type: "fieldChanged", object: CHALLENGE, field: "group", from: null },
  steps: [
    {
      name: "fill",
      label: "Put in the people in the challenge",
      reads: [ENTRY, MEMBER],
      writes: [
        { object: MEMBER, action: "create", count: FILL * 2 },
        { object: MEMBER, action: "update", count: FILL },
      ],
      calls: ["circle.whoJoins"],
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
        const people = page.items.flatMap((one) => text(one.values.person) ?? []);
        for (let i = 0; i < people.length; i += 50) {
          for (const joins of await joinsFor(ctx, people.slice(i, i + 50))) {
            for (const one of joins.join) {
              if (await add(ctx, group, one, joins.child ? joins.person : null)) added++;
            }
          }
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
      reads: [CHALLENGE, ENTRY],
      calls: [BUSINESS_ZONE_OPERATION],
    },
    {
      name: "give",
      label: "Give it to them",
      calls: ["x.programs.assign"],
    },
    { name: "keep", label: "Keep that they have it", writes: [{ object: ENTRY }] },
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
      if (!personId || values.state !== "in" || text(values.programFrom)) return null;
      const { values: c } = await challengeIn(ctx, String(values.challenge));
      const programId = text(c.program);
      if (!programId) return null;
      const today = await businessDay(ctx);
      const from = text(c.from) ?? today;
      const startDate = [today, from].sort().at(-1) as string;
      return { programId, personId, startDate };
    });
    if (!wanted) return { given: false };
    // The same program, person and day again finishes what was begun, so a retry gives it once.
    await step.do("give", () => ctx.ops.call("x.programs.assign", wanted));
    await step.do("keep", () =>
      ctx.ops.call("record.update", {
        object: ENTRY,
        id: entryId,
        values: { programFrom: wanted.startDate },
      }),
    );
    return { given: true };
  },
});
