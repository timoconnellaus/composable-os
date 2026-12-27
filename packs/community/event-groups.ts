// A group for an event (stage 183), in the part that needs Ticketing: its people are whoever holds a
// ticket to it, or for a child their parents. Giving the ticket up takes them out, going after all puts
// them back, and someone who left by themselves is never put back. The night after the event is over
// the group closes: what was said in it stays for the business.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { addAll, FILL, is } from "./automations.ts";
import { GROUP, type HostRecord, MEMBER, type Page } from "./names.ts";
import { joinsFor } from "./people.ts";
import { childrenOf, text } from "./tools.ts";

const TICKET = "ticketing.ticket";
const EVENT = "ticketing.event";
/** Tickets whose holder is going, or went. */
const GOING = ["valid", "used"];

const eventGroups = (event: string) => ({
  and: [is("people", "rule"), is("state", "active"), is("event", event)],
});

/** Who still holds a ticket to the event among those on the same order: a buyer and their children. */
async function stillGoing(ctx: ExtensionContext, event: string, order: string | null) {
  if (!order) return [];
  const { items } = await ctx.ops.call<Page>("record.list", {
    object: TICKET,
    filter: {
      and: [is("event", event), is("order", order), { field: "state", op: "in", value: GOING }],
    },
    limit: 100,
  });
  return items.flatMap((one) => text(one.values.holder) ?? []);
}

/** Takes the holder of a ticket given up out of the event's group, unless they are there for more. */
async function takeOutOf(
  ctx: ExtensionContext,
  group: string,
  gone: string,
  going: readonly string[],
): Promise<number> {
  const [who, ...others] = await joinsFor(ctx, [gone, ...going.filter((one) => one !== gone)]);
  if (!who || going.includes(gone)) return 0;
  let out = 0;
  for (const person of who.join) {
    const { items } = await ctx.ops.call<Page>("record.list", {
      object: MEMBER,
      filter: { and: [is("group", group), is("person", person), is("state", "in")] },
      limit: 1,
    });
    const place = items[0];
    if (!place) continue;
    const before = childrenOf(place);
    // There for themselves, a child's ticket given up changes nothing.
    if (who.child && !before) continue;
    const children = who.child
      ? (before ?? []).filter((child) => child !== gone)
      : others.filter((one) => one.child && one.join.includes(person)).map((one) => one.person);
    await ctx.ops.call("record.update", {
      object: MEMBER,
      id: place.id,
      values: children.length ? { forChild: children } : { state: "gone", forChild: null },
    });
    if (!children.length) out += 1;
  }
  return out;
}

export const eventGoing = defineAutomation({
  label: "Keep an event's group to who is going",
  description:
    "When someone gets a ticket, puts them in the event's groups; for a child, their parents and " +
    "never the child. When the ticket is given up, takes them out. Someone who left a group is not " +
    "put back.",
  trigger: { type: "record", object: TICKET, on: ["created", "updated"] },
  steps: [
    {
      name: "keep",
      label: "Put them in the event's groups, or take them out",
      reads: [GROUP, MEMBER, TICKET],
      writes: [
        { object: MEMBER, action: "create", count: 40 },
        { object: MEMBER, action: "update", count: 40 },
      ],
      calls: ["circle.whoJoins"],
    },
  ],
  async run(event, step, ctx) {
    const data = event.record?.data ?? {};
    const holder = text(data.holder);
    const at = text(data.event);
    const state = text(data.state);
    if (!holder || !at || !state) return { added: 0, out: 0 };
    return step.do("keep", async () => {
      const { items } = await ctx.ops.call<Page>("record.list", {
        object: GROUP,
        filter: eventGroups(at),
        limit: 10,
      });
      let added = 0;
      let out = 0;
      if (!items.length) return { added, out };
      const going = GOING.includes(state) ? null : await stillGoing(ctx, at, text(data.order));
      for (const group of items) {
        if (going) out += await takeOutOf(ctx, group.id, holder, going);
        else added += await addAll(ctx, group.id, [holder]);
      }
      return { added, out };
    });
  },
});

export const fillEventGroup = defineAutomation({
  label: "Fill an event's new group",
  description: `When a group is made for an event, puts in the people who have a ticket, up to ${FILL}, and for a child their parents.`,
  trigger: { type: "record", object: GROUP, on: ["created"] },
  steps: [
    {
      name: "fill",
      label: "Put in the people who are going",
      reads: [TICKET, MEMBER],
      writes: [
        { object: MEMBER, action: "create", count: FILL * 2 },
        { object: MEMBER, action: "update", count: FILL },
      ],
      calls: ["circle.whoJoins"],
    },
  ],
  async run(event, step, ctx) {
    const group = event.record?.id;
    const at = text(event.record?.data?.event);
    if (!group || !at || event.record?.data?.people !== "rule") return { added: 0 };
    return step.do("fill", async () => {
      const people = new Set<string>();
      let cursor: string | null = null;
      do {
        const found: Page = await ctx.ops.call("record.list", {
          object: TICKET,
          filter: { and: [is("event", at), { field: "state", op: "in", value: GOING }] },
          sort: { field: "createdAt", direction: "asc" },
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        for (const ticket of found.items) {
          const holder = text(ticket.values.holder);
          if (holder && people.size < FILL) people.add(holder);
        }
        cursor = found.nextCursor;
      } while (cursor && people.size < FILL);
      return { added: await addAll(ctx, group, [...people]) };
    });
  },
});

export const closeEventGroups = defineAutomation({
  label: "Close an event's group once it is over",
  description:
    "Each night, closes the groups of events that are over. What was said stays for the business.",
  trigger: { type: "schedule", cron: "45 3 * * *" },
  steps: [
    {
      name: "close",
      label: "Close the groups of events that are over",
      reads: [GROUP, EVENT],
      writes: [{ object: GROUP, action: "update", count: 100 }],
    },
  ],
  async run(_event, step, ctx) {
    return step.do("close", async () => {
      const { items } = await ctx.ops.call<Page>("record.list", {
        object: GROUP,
        filter: { and: [is("state", "active"), { field: "event", op: "is_not_null" }] },
        limit: 100,
      });
      let closed = 0;
      for (const group of items) {
        const event = text(group.values.event);
        if (!event) continue;
        const found = await ctx.ops.call<HostRecord>("record.get", { object: EVENT, id: event });
        const over = text(found.values.endsAt) ?? text(found.values.startsAt);
        if (!over || Date.parse(over) > Date.now()) continue;
        await ctx.ops.call("record.update", {
          object: GROUP,
          id: group.id,
          values: { state: "archived" },
        });
        closed += 1;
      }
      return { closed };
    });
  },
});
