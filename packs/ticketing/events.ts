// Running an event for people who book by name (stage 183): who is coming, ticking them in, writing
// to everyone going, calling it off, and "Tell me" for somebody who can't have a place yet. As the
// other tools, none holds a rule: who may see whom, what goes back and when somebody is told are
// the host's.
import { defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import {
  ASK,
  ASKING,
  EVENT,
  type HostPage,
  type HostRecord,
  isConflict,
  TICKET,
  TICKET_TYPE,
} from "./tools.ts";

/** The longest message to everyone going: one line of an email, a text or a push. */
export const MESSAGE_MAX = 300;

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

/** One person's place, as the host answers it (order.people). */
interface HostComing {
  kind: "self" | "child" | "guest";
  personId: string | null;
  name: string | null;
  record: { object: string; id: string } | null;
  link: "none" | "to_share" | "emailed" | "signed";
}

/** Every page of a list, up to `most` records. */
export async function everyPage(
  ctx: ExtensionContext,
  input: Record<string, unknown>,
  most: number,
): Promise<HostRecord[]> {
  const out: HostRecord[] = [];
  let cursor: string | null | undefined = null;
  do {
    const page: HostPage = await ctx.ops.call("record.list", {
      ...input,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && out.length < most);
  return out.slice(0, most);
}

export const LIST_MOST = 2000;

export const whoIsComing = defineTool({
  description:
    "Everybody with a ticket to one event, by name: which ticket, whether they are ticked in, and " +
    "for a guest somebody booked for, whether they have signed. For the list at the door and for " +
    "'who is coming'. Tickets given up or cancelled are counted, not listed. Read-only.",
  input: z.object({ eventId: z.string().min(1).max(64) }),
  output: z.object({
    event: z.object({
      id: z.string(),
      name: z.string().nullable(),
      startsAt: z.string().nullable(),
      endsAt: z.string().nullable(),
      timeZone: z.string().nullable(),
      venue: z.string().nullable(),
      status: z.string().nullable(),
      places: z.number().nullable(),
      message: z.string().nullable().describe("What everyone going was last told"),
      messageAt: z.string().nullable(),
    }),
    people: z.array(
      z.object({
        ticketId: z.string(),
        personId: z.string().nullable(),
        name: z.string(),
        ticketType: z.string().nullable(),
        kind: z.enum(["self", "child", "guest"]).nullable().describe("Null: not booked by name"),
        toSign: z.boolean().describe("A guest who has not signed from their link yet"),
        cameAt: z.string().nullable().describe("When they were ticked in"),
      }),
    ),
    waiting: z.number().describe("People who asked to be told"),
    more: z.boolean().describe("There are more than the list shows"),
  }),
  risk: "read",
  async handler(input, ctx) {
    const event = await ctx.ops.call<HostRecord>("record.get", {
      object: EVENT,
      id: input.eventId,
    });
    const [tickets, types, named, asks] = await Promise.all([
      everyPage(
        ctx,
        {
          object: TICKET,
          filter: {
            and: [
              { field: "event", op: "eq", value: event.id },
              { field: "state", op: "in", value: ["valid", "used"] },
            ],
          },
        },
        LIST_MOST + 1,
      ),
      ctx.ops.call<HostPage>("record.list", {
        object: TICKET_TYPE,
        filter: { field: "event", op: "eq", value: event.id },
        limit: 200,
      }),
      ctx.ops.call<{ people: HostComing[] }>("order.people", {
        of: { object: EVENT, id: event.id },
      }),
      everyPage(
        ctx,
        {
          object: ASK,
          filter: {
            and: [
              { field: "event", op: "eq", value: event.id },
              { field: "state", op: "in", value: ASKING },
            ],
          },
        },
        LIST_MOST,
      ),
    ]);
    const typeNames = new Map(types.items.map((type) => [type.id, text(type.values.name)]));
    const byTicket = new Map(
      named.people.flatMap((one) => (one.record ? [[one.record.id, one] as const] : [])),
    );
    const v = event.values;
    const people = tickets.slice(0, LIST_MOST).map((ticket) => {
      const one = byTicket.get(ticket.id);
      return {
        ticketId: ticket.id,
        personId: text(ticket.values.holder),
        name: one?.name ?? text(ticket.values.name) ?? "",
        ticketType: typeNames.get(text(ticket.values.tickettype) ?? "") ?? null,
        kind: one?.kind ?? null,
        toSign: one?.kind === "guest" && one.link !== "signed",
        cameAt: ticket.values.state === "used" ? (text(ticket.values.usedAt) ?? "") : null,
      };
    });
    return {
      event: {
        id: event.id,
        name: text(v.name),
        startsAt: text(v.startsAt),
        endsAt: text(v.endsAt),
        timeZone: text(v.timezone),
        venue: text(v.venue),
        status: text(v.status),
        places: v.places == null ? null : Number(v.places),
        message: text(v.message),
        messageAt: text(v.messageAt),
      },
      people: people.sort((a, b) => a.name.localeCompare(b.name)),
      waiting: asks.length,
      more: tickets.length > LIST_MOST,
    };
  },
});

export const messageEveryone = defineTool({
  description:
    "Tell everybody going to one event something: a gate that moved, what to bring. One short line " +
    "in your words, with the event's name and time around it, by email, text or app alert as each " +
    "person has them. To everybody with a ticket that is still good.",
  input: z.object({
    eventId: z.string().min(1).max(64),
    message: z.string().trim().min(1).max(MESSAGE_MAX),
  }),
  output: z.object({ sent: z.literal(true) }),
  risk: "destructive",
  async handler(input, ctx) {
    const event = await ctx.ops.call<HostRecord>("record.get", {
      object: EVENT,
      id: input.eventId,
    });
    if (event.values.status !== "on_sale") {
      throw new Error("Nobody is told about an event that isn't on sale.");
    }
    // The automation that sends it starts from the time, so the same words can go twice.
    await ctx.ops.call("record.update", {
      object: EVENT,
      id: event.id,
      values: { message: input.message, messageAt: new Date().toISOString() },
    });
    return { sent: true as const };
  },
});

export const callOff = defineTool({
  description:
    "Call an event off. Everybody with a ticket is told why, their tickets stop working, and all " +
    "that was paid goes back to who paid it, whatever the event's own steps say. Card refunds wait " +
    "for a person's approval, as every refund does. It can't be undone.",
  input: z.object({
    eventId: z.string().min(1).max(64),
    reason: z
      .string()
      .trim()
      .min(1)
      .max(MESSAGE_MAX)
      .describe("Why, in words the people going read"),
  }),
  output: z.object({ calledOff: z.literal(true) }),
  risk: "destructive",
  async handler(input, ctx) {
    await ctx.ops.call("record.update", {
      object: EVENT,
      id: input.eventId,
      from: "on_sale",
      values: { status: "cancelled", offReason: input.reason, offRefunds: true },
    });
    return { calledOff: true as const };
  },
});

export const tellMe = defineTool({
  description:
    "Ask to be told once when a ticket can be had: when a place comes free, or when it goes on sale. " +
    "It keeps no place. `on` false takes it back. For the signed-in customer.",
  input: z.object({
    ticketTypeId: z.string().min(1).max(64),
    on: z.boolean().default(true),
  }),
  output: z.object({ asked: z.boolean() }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const mine = await ctx.ops.call<HostPage>("my.list", {
      object: ASK,
      filter: {
        and: [
          { field: "tickettype", op: "eq", value: input.ticketTypeId },
          { field: "state", op: "in", value: ASKING },
        ],
      },
      limit: 5,
    });
    if (!input.on) {
      for (const one of mine.items) {
        await ctx.ops.call("my.update", {
          object: ASK,
          id: one.id,
          values: { state: "stopped" },
        });
      }
      return { asked: false };
    }
    if (mine.items.length) return { asked: true };
    // Only what the public may read: an event that is not on sale has nothing to wait for.
    const type = await ctx.ops.call<HostPage>("public.list", {
      object: TICKET_TYPE,
      filter: { field: "id", op: "eq", value: input.ticketTypeId },
      limit: 1,
    });
    const found = type.items[0]?.values;
    const event = text(found?.event);
    if (!event) return { asked: false };
    const { items } = await ctx.ops.call<{
      items: { opensAt: string | null; over: boolean }[];
    }>("order.prices", { object: TICKET_TYPE, ids: [input.ticketTypeId] });
    if (items[0]?.over) return { asked: false };
    const opens = items[0]?.opensAt;
    const sooner = opens && Date.parse(opens) === Date.parse(text(found?.membersFrom) ?? "");
    try {
      await ctx.ops.call("my.create", {
        object: ASK,
        values: {
          event,
          tickettype: input.ticketTypeId,
          // When it goes on sale for them, and once it has, when there is a place.
          state: sooner ? "sooner" : opens ? "soon" : "waiting",
        },
      });
    } catch (error) {
      // Pressed twice: the first press asked.
      if (!isConflict(error)) throw error;
    }
    return { asked: true };
  },
});
