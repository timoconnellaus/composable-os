// The Ticketing automations (stage 27, step 4). The buyer's and the holder's emails are routine
// mail (ADR 0590): fixed emails this pack declares (routine-mail.ts), which the host composes and
// sends to the order's own address or the ticket's holder without a person's approval, unless an
// admin turned the kind off or the host holds one for a person. They go out from the email-send
// connection an admin binds when the pack is installed. One automation moves an event to ended.
// They add no rule of their own: what is paid, what is owed and when is the host's. Each declares
// its steps, so the host renders the summary from them.
import {
  defineAutomation,
  type ExtensionContext,
  formatMoment,
  OpsCallError,
} from "@composable-os/sdk";
import { everyPage } from "./events.ts";
import { ASK, ASKING, EVENT, type HostPage, isConflict, TICKET, TICKET_TYPE } from "./tools.ts";

const DAY_MS = 86_400_000;
/** Orders read by one query of the daily balance reminders; a run asks until none are left. */
export const BALANCE_BATCH = 200;
/**
 * Most queries in one run (20,000 orders). A day's reminders are sent on that day or not at all:
 * tomorrow's run asks about other days, so nothing may be left for it.
 */
export const BALANCE_QUERIES = 100;

/** The email-send connection the host sends from (the binding is a person's consent). */
const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Send buyers their tickets and reminders",
} as const;

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

/**
 * When an event starts, as its holders read it: the day and time in the event's own zone, and
 * the zone, so a camp in Bangkok sold from Sydney says Bangkok's time (ADR 0460). The emails
 * write it the same way (the host's `datetime` with the year).
 */
export function eventTimeText(iso: string | null, zone: string | null): string | null {
  if (!iso) return null;
  return formatMoment(iso, zone, "datetime", true) ?? iso;
}

// --- Tickets by email ---------------------------------------------------------------------------

export const ticketsByEmail = defineAutomation({
  label: "Tickets by email",
  description:
    "When an order is first paid (in full, or its deposit), emails the buyer their tickets: " +
    "one line per ticket with its code, and the page where they can show them. Routine email: " +
    "Tickets by email.",
  trigger: {
    type: "fieldChanged",
    object: "order",
    field: "state",
    from: { in: ["pending", "expired"] },
    to: { in: ["paid", "part_paid"] },
  },
  connections: [MAIL],
  steps: [
    {
      name: "findTickets",
      label: "Find the order's tickets",
      reads: [TICKET],
    },
    { name: "sendTickets", label: "Email the buyer their tickets" },
  ],
  async run(event, step, ctx) {
    const orderId = event.record?.id;
    if (!orderId) return { skipped: "no order" };
    const found = await step.do("findTickets", async () => {
      const tickets = await ctx.ops.call<HostPage>("record.list", {
        object: TICKET,
        filter: { field: "order", op: "eq", value: orderId },
        limit: 100,
      });
      return { tickets: tickets.items.length };
    });
    // An order of something else: nothing to send. The host sends to the order's own address.
    if (!found.tickets) return { sent: false, tickets: 0 };
    return step.do("sendTickets", async () => {
      const result = await ctx.routineMail.send({
        kind: "tickets",
        record: orderId,
        message: found.tickets === 1 ? "one" : "many",
      });
      return { sent: result.sent > 0, held: result.held > 0, tickets: found.tickets };
    });
  },
});

// --- The day before ------------------------------------------------------------------------------

export const eventReminder = defineAutomation({
  label: "Event reminder",
  description:
    "The day before an event on sale starts, counted in the event's own time zone, emails each " +
    "holder of a valid ticket a reminder with the time (in that zone) and the venue. Routine " +
    "email: Event reminders.",
  trigger: {
    type: "dateRelative",
    object: EVENT,
    field: "startsAt",
    offsetDays: -1,
    zoneField: "timezone",
  },
  conditions: { field: "status", op: "eq", value: "on_sale" },
  connections: [MAIL],
  steps: [
    {
      name: "findHolders",
      label: "Find the holders of valid tickets",
      reads: [TICKET],
    },
    { name: "sendReminders", label: "Email each holder" },
  ],
  async run(event, step, ctx) {
    const eventId = event.record?.id;
    if (!eventId) return { skipped: "no event" };
    const holders = await step.do("findHolders", async () => {
      // One email per holder however many tickets they hold: about their first ticket.
      const byHolder = new Map<string, { ticket: string; count: number }>();
      let cursor: string | null | undefined = null;
      do {
        const page: HostPage = await ctx.ops.call("record.list", {
          object: TICKET,
          filter: {
            and: [
              { field: "event", op: "eq", value: eventId },
              { field: "state", op: "eq", value: "valid" },
            ],
          },
          limit: 200,
          ...(cursor ? { cursor } : {}),
        });
        for (const ticket of page.items) {
          const holder = text(ticket.values.holder);
          if (!holder) continue;
          const held = byHolder.get(holder);
          if (held) held.count += 1;
          else byHolder.set(holder, { ticket: ticket.id, count: 1 });
        }
        cursor = page.nextCursor;
      } while (cursor);
      return [...byHolder.values()];
    });
    if (!holders.length) return { sent: 0 };
    return step.do("sendReminders", async () => {
      let sent = 0;
      for (const holder of holders) {
        const result = await ctx.routineMail.send({
          kind: "eventReminder",
          record: holder.ticket,
          message: holder.count === 1 ? "one" : "many",
          values: { count: holder.count },
        });
        sent += result.sent;
      }
      return { sent };
    });
  },
});

// --- Tell me --------------------------------------------------------------------------------------

export const canBookNow = defineAutomation({
  label: "Tickets to be had",
  description:
    "When somebody who asked to be told can have a ticket, because a place came free or it went on " +
    "sale, tells them once. Routine message: Tickets to be had.",
  trigger: {
    type: "fieldChanged",
    object: ASK,
    field: "state",
    from: { in: ASKING },
    to: "told",
    includeBulk: true,
  },
  connections: [MAIL],
  steps: [{ name: "tell", label: "Tell them there are places" }],
  async run(event, step, ctx) {
    const record = event.record?.id;
    if (!record) return { skipped: "nobody" };
    return step.do("tell", async () => {
      const { sent } = await ctx.routineMail.send({ kind: "canBook", record, message: "told" });
      return { sent };
    });
  },
});

// --- Everyone going -------------------------------------------------------------------------------

/** A ticket somebody has: still to use, or ticked in at the door. */
const HELD = ["valid", "used"];

/** The most tickets one event's messages go to. */
const GOING_MOST = 5000;

/** Somebody with a ticket, and one of theirs. */
interface Going {
  holder: string;
  ticket: string;
}

/** One ticket for each person who has one, in any of `states`. */
async function ticketEach(
  ctx: ExtensionContext,
  eventId: string,
  states: string[],
): Promise<Going[]> {
  const tickets = await everyPage(
    ctx,
    {
      object: TICKET,
      filter: {
        and: [
          { field: "event", op: "eq", value: eventId },
          { field: "state", op: "in", value: states },
        ],
      },
    },
    GOING_MOST,
  );
  const each = new Map<string, Going>();
  for (const ticket of tickets) {
    const holder = text(ticket.values.holder);
    if (holder && !each.has(holder)) each.set(holder, { holder, ticket: ticket.id });
  }
  return [...each.values()];
}

export const eventMessage = defineAutomation({
  label: "Message to everyone going",
  description:
    "When staff write to everyone going to an event, sends their words to each person with a ticket " +
    "that is still good, once each. Routine message: Messages to everyone going.",
  trigger: { type: "fieldChanged", object: EVENT, field: "messageAt" },
  conditions: { field: "status", op: "eq", value: "on_sale" },
  connections: [MAIL],
  steps: [
    { name: "findPeople", label: "Find everyone going", reads: [TICKET] },
    { name: "send", label: "Send it to each person" },
  ],
  async run(event, step, ctx) {
    const eventId = event.record?.id;
    if (!eventId) return { skipped: "no event" };
    const tickets = await step.do("findPeople", () => ticketEach(ctx, eventId, HELD));
    if (!tickets.length) return { sent: 0 };
    return step.do("send", async () => {
      let sent = 0;
      for (const { ticket: record } of tickets) {
        const result = await ctx.routineMail.send({
          kind: "eventMessage",
          record,
          message: "message",
        });
        sent += result.sent;
      }
      return { sent };
    });
  },
});

/** How long after calling it off a payment that was on its way may still make a ticket. */
const LATE_PAYMENTS = "2 hours";

export const eventCalledOff = defineAutomation({
  label: "Event called off",
  description:
    "When staff call an event off, tells everyone with a ticket, cancels each ticket and gives back " +
    "what was paid for it. Looks again two hours later, for a payment that was on its way. Card " +
    "refunds wait for a person's yes. Routine message: Events called off.",
  trigger: {
    type: "fieldChanged",
    object: EVENT,
    field: "status",
    from: "on_sale",
    to: "cancelled",
  },
  conditions: { field: "offRefunds", op: "eq", value: true },
  connections: [MAIL],
  steps: [
    { name: "findPeople", label: "Find everyone with a ticket", reads: [TICKET] },
    { name: "tell", label: "Tell each person" },
    {
      name: "giveBack",
      label: "Cancel each ticket and give back what was paid",
      calls: ["order.pullOut"],
      writes: [{ object: TICKET, action: "update" }],
    },
    { name: "wait", kind: "sleep", duration: LATE_PAYMENTS },
    {
      name: "late",
      label: "Tell and pay back anybody whose payment came late",
      reads: [TICKET],
      calls: ["order.pullOut"],
      writes: [{ object: TICKET, action: "update" }],
    },
    {
      name: "left",
      label: "Tell admins of any that need a person",
      notifies: [
        {
          to: "admins",
          message: "Some tickets to {record} need you",
          body: "Tickets with a balance still to pay, which could not be paid back by themselves.",
        },
      ],
    },
  ],
  async run(event, step, ctx) {
    const eventId = event.record?.id;
    if (!eventId) return { skipped: "no event" };
    const tell = async (people: Going[]) => {
      let sent = 0;
      for (const { ticket: record } of people) {
        const result = await ctx.routineMail.send({ kind: "eventOff", record, message: "off" });
        sent += result.sent;
      }
      return sent;
    };
    const going = await step.do("findPeople", () => ticketEach(ctx, eventId, HELD));
    const sent = await step.do("tell", () => tell(going));
    await step.do("giveBack", () => giveBack(ctx, eventId));
    await step.sleep("wait", LATE_PAYMENTS);
    const left = await step.do("late", async () => {
      const late = await ticketEach(ctx, eventId, HELD);
      const told = new Set(going.map((one) => one.holder));
      await tell(late.filter((one) => !told.has(one.holder)));
      return giveBack(ctx, eventId);
    });
    await step.do("left", async () => {
      if (!left) return;
      await ctx.notify("admins", {
        title: "Some tickets to {record} need you",
        body:
          `The event is off, and ${left} ${left === 1 ? "ticket has" : "tickets have"} a balance ` +
          "still to pay. Cancel each one's order to give back what was paid.",
        link: "record",
      });
    });
    return { sent, left };
  },
});

async function voidGiven(ctx: ExtensionContext, id: string, from: string): Promise<void> {
  try {
    await ctx.ops.call("record.update", {
      object: TICKET,
      id,
      from,
      values: { state: "void" },
    });
  } catch (error) {
    if (!isConflict(error)) throw error;
  }
}

/** Gives every ticket back, those ticked in too, one at a time. Says how many are left for a person. */
async function giveBack(ctx: ExtensionContext, eventId: string): Promise<number> {
  const tickets = await everyPage(
    ctx,
    {
      object: TICKET,
      filter: {
        and: [
          { field: "event", op: "eq", value: eventId },
          { field: "state", op: "in", value: HELD },
        ],
      },
    },
    GOING_MOST,
  );
  let left = 0;
  for (const ticket of tickets) {
    try {
      await ctx.ops.call("order.pullOut", { object: TICKET, id: ticket.id, calledOff: true });
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") {
        // Given by hand: nothing was paid for it.
        await voidGiven(ctx, ticket.id, String(ticket.values.state));
      } else if (isConflict(error)) {
        // Not paid in full, so a person cancels its order.
        left += 1;
      } else throw error;
    }
  }
  return left;
}

// --- The day after -------------------------------------------------------------------------------

export const eventEnded = defineAutomation({
  label: "Event ended",
  description:
    "The day after an event on sale ends, counted in the event's own time zone, moves it to ended.",
  trigger: {
    type: "dateRelative",
    object: EVENT,
    field: "endsAt",
    offsetDays: 1,
    zoneField: "timezone",
  },
  conditions: { field: "status", op: "eq", value: "on_sale" },
  steps: [
    {
      name: "markEnded",
      label: "Move the event to ended",
      writes: [{ object: EVENT, action: "update", count: 1 }],
    },
  ],
  async run(event, step, ctx) {
    const eventId = event.record?.id;
    if (!eventId) return { skipped: "no event" };
    return step.do("markEnded", async () => {
      // Only out of on_sale: if staff moved it meanwhile, the host refuses and nothing changes.
      try {
        await ctx.ops.call("record.update", {
          object: EVENT,
          id: eventId,
          from: "on_sale",
          values: { status: "ended" },
        });
        return { ended: true };
      } catch (error) {
        if (isConflict(error)) return { ended: false };
        throw error;
      }
    });
  },
});

// --- Balance reminders ---------------------------------------------------------------------------

/**
 * Part-paid orders with a ticket on them whose balance falls due in exactly 7 or 1 days, counted
 * in UTC days from the run's period. Read over the host's order views. Each day is the instants
 * `[?1, ?2)` and `[?3, ?4)` (ISO 8601 UTC), a form both databases compare as instants (an
 * instant is text on SQLite and `timestamptz` on Postgres). In id order, after the order `?5`
 * (empty for the first), so a run reads every one however many there are.
 */
export const BALANCE_SQL = `
SELECT o.id AS id, o.email AS email, o.balance AS balance, o.currency AS currency,
  o.balance_due_at AS due
FROM rec_order o
WHERE o.state = 'part_paid' AND o.balance > 0 AND o.email IS NOT NULL
  AND ((o.balance_due_at >= ?1 AND o.balance_due_at < ?2)
    OR (o.balance_due_at >= ?3 AND o.balance_due_at < ?4))
  AND EXISTS (SELECT 1 FROM rec_order_line l WHERE l.order_id = o.id AND l.object_type = '${TICKET_TYPE}')
  AND o.id > ?5
ORDER BY o.id
LIMIT ${BALANCE_BATCH}`;

/** The UTC day `ms` falls in, as its first instant and the next day's (ISO 8601). */
const dayInstants = (ms: number): [string, string] => {
  const start = Date.parse(`${new Date(ms).toISOString().slice(0, 10)}T00:00:00.000Z`);
  return [new Date(start).toISOString(), new Date(start + DAY_MS).toISOString()];
};

/** The day a schedule run is for (`2026-11-05` or `2026-11-05T09:00`) as epoch ms. */
function periodMs(period: string | undefined): number {
  const parsed = period ? Date.parse(period.length === 10 ? `${period}T00:00:00Z` : period) : NaN;
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

export const balanceReminders = defineAutomation({
  label: "Balance reminders",
  description:
    "Every morning, emails the buyer of a part-paid ticket order whose balance is due in a week " +
    "or tomorrow: how much is owed, when, and the link to pay. Routine email: Balance reminders.",
  trigger: { type: "schedule", cron: "0 9 * * *" },
  connections: [MAIL],
  steps: [
    {
      name: "findDue",
      label: "Find part-paid orders due in a week or tomorrow",
      calls: ["query.sql"],
    },
    { name: "sendReminders", label: "Email each buyer the balance and the link to pay" },
  ],
  async run(event, step, ctx) {
    const due = await step.do("findDue", async () => {
      const today = periodMs(event.period);
      const days = [...dayInstants(today + 7 * DAY_MS), ...dayInstants(today + DAY_MS)];
      const ids: string[] = [];
      for (let query = 0; query < BALANCE_QUERIES; query += 1) {
        const { rows } = await ctx.ops.call<{ rows: { id: string }[] }>("query.sql", {
          sql: BALANCE_SQL,
          params: [...days, ids.at(-1) ?? ""],
          maxRows: BALANCE_BATCH,
        });
        ids.push(...rows.map((row) => row.id));
        if (rows.length < BALANCE_BATCH) break;
      }
      return ids;
    });
    if (!due.length) return { sent: 0 };
    return step.do("sendReminders", async () => {
      let sent = 0;
      for (const orderId of due) {
        const result = await ctx.routineMail.send({ kind: "balance", record: orderId });
        sent += result.sent;
      }
      return { sent };
    });
  },
});

export const ticketingAutomations = {
  ticketsByEmail,
  eventReminder,
  canBookNow,
  eventMessage,
  eventCalledOff,
  eventEnded,
  balanceReminders,
};
