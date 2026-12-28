// A group for an event (stage 183), in the part that needs Ticketing: its people are whoever holds a
// ticket to it, or for a child their parents. Giving the ticket up takes them out, going after all puts
// them back, and someone who left by themselves is never put back. The night after the event is over
// the group closes: what was said in it stays for the business.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { addAll, FILL, is } from "./automations.ts";
import { GROUP, type HostRecord, MEMBER, type Page } from "./names.ts";
import { joinsFor } from "./people.ts";
import { childrenOf, codeOf, text } from "./tools.ts";

const TICKET = "ticketing.ticket";
const EVENT = "ticketing.event";
/** Tickets whose holder is going, or went. */
const GOING = ["valid", "used"];

const eventGroups = (event: string) => ({
  and: [is("people", "rule"), is("state", "active"), is("event", event)],
});

/** The holders of the tickets still good for the event, whatever order each is on: `only` of these. */
async function stillGoing(
  ctx: ExtensionContext,
  event: string,
  only?: readonly string[],
): Promise<string[]> {
  const holders = new Set<string>();
  let cursor: string | null = null;
  do {
    const page: Page = await ctx.ops.call("record.list", {
      object: TICKET,
      filter: {
        and: [
          is("event", event),
          { field: "state", op: "in", value: GOING },
          ...(only ? [{ field: "holder", op: "in", value: only }] : []),
        ],
      },
      sort: { field: "createdAt", direction: "asc" },
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    for (const one of page.items) {
      const holder = text(one.values.holder);
      if (holder) holders.add(holder);
    }
    cursor = page.nextCursor;
  } while (cursor);
  return [...holders];
}

/** The children still going whose parent this is, over everybody's tickets to the event. */
async function childrenGoing(
  ctx: ExtensionContext,
  event: string,
  parent: string,
): Promise<string[]> {
  const going = await stillGoing(ctx, event);
  const children: string[] = [];
  for (let i = 0; i < going.length; i += 50) {
    for (const one of await joinsFor(ctx, going.slice(i, i + 50))) {
      if (one.child && one.join.includes(parent)) children.push(one.person);
    }
  }
  return children;
}

/**
 * Takes the holder of a ticket given up out of the event's group. Whoever holds a ticket of their own
 * stays, and so does a parent while a child of theirs is going.
 */
async function takeOutOf(
  ctx: ExtensionContext,
  group: string,
  event: string,
  gone: string,
): Promise<number> {
  // Nobody is answered for someone in the Trash: then there is nobody to take out.
  const who = (await joinsFor(ctx, [gone])).find((one) => one.person === gone);
  if (!who) return 0;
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
    const going = await stillGoing(ctx, event, [person, ...(before ?? [])]);
    const own = going.includes(person);
    if (own && !before) continue;
    const children = own
      ? []
      : before
        ? before.filter((child) => going.includes(child))
        : await childrenGoing(ctx, event, person);
    const stays = own || children.length > 0;
    await ctx.ops.call("record.update", {
      object: MEMBER,
      id: place.id,
      values: {
        ...(stays ? {} : { state: "gone" }),
        forChild: children.length ? children : null,
      },
    });
    if (!stays) out += 1;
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
      for (const group of items) {
        if (GOING.includes(state)) added += await addAll(ctx, group.id, [holder]);
        else out += await takeOutOf(ctx, group.id, at, holder);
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

/** The most groups closed in one night; the rest go the next. */
const CLOSED = 100;

/** When an event is over; null when it can't be read (it is in the Trash). */
async function overAt(ctx: ExtensionContext, id: string): Promise<string | null> {
  try {
    const { values } = await ctx.ops.call<HostRecord>("record.get", { object: EVENT, id });
    return text(values.endsAt) ?? text(values.startsAt);
  } catch (error) {
    if (codeOf(error) === "not_found") return null;
    throw error;
  }
}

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
      writes: [{ object: GROUP, action: "update", count: CLOSED }],
    },
  ],
  async run(_event, step, ctx) {
    return step.do("close", async () => {
      // All of them first: closing one while paging would move the pages.
      const groups: { id: string; event: string }[] = [];
      let cursor: string | null = null;
      do {
        const page: Page = await ctx.ops.call("record.list", {
          object: GROUP,
          filter: { and: [is("state", "active"), { field: "event", op: "is_not_null" }] },
          sort: { field: "createdAt", direction: "asc" },
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        for (const group of page.items) {
          const event = text(group.values.event);
          if (event) groups.push({ id: group.id, event });
        }
        cursor = page.nextCursor;
      } while (cursor);
      let closed = 0;
      for (const group of groups) {
        if (closed === CLOSED) break;
        const over = await overAt(ctx, group.event);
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
