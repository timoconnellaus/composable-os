// me.calendar (stage 142, ADR 2020): everything booked for the signed-in customer and the children
// they act for, across every pack that declares a calendar entry, worked out in core
// (customers/calendar.ts). Open to customers only, outside MCP and the assistant. `hostInternal`:
// it reads the installed packs' declarations; records only through the seam, as the caller (taken
// from the principal, never from input).
import { CALENDAR_WORDS } from "@composable-os/sdk";
import { z } from "zod";
import { CALENDAR_MAX_DAYS, customerCalendar } from "../customers/calendar.ts";
import { OperationError } from "../errors.ts";
import { defineOperation } from "../operation.ts";

const entry = z.object({
  kind: z.string().describe("What it is a record of (bookings.booking, ticketing.ticket)"),
  label: z.string().describe("What that is called (Booking, Ticket)"),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  timeZone: z.string().describe("The time zone its times are read in"),
  place: z.string().nullable(),
  who: z.string().nullable().describe("Who runs it, where the pack says"),
  person: z.object({
    id: z.string(),
    self: z.boolean().describe("Yours; otherwise a child's you act for"),
    name: z.string().nullable().describe("The child's first name; null for yours"),
  }),
  with: z
    .object({
      self: z.boolean().describe("You"),
      name: z.string().describe("Their first name"),
    })
    .nullable()
    .describe("Who comes with them, the adult with a child; null when nobody has to"),
  state: z
    .enum(CALENDAR_WORDS)
    .describe(
      "booked; waiting (on the waitlist); to_pay (held until paid); came; missed; cancelled (by " +
        "you, shown once its time has passed); called_off (by the business)",
    ),
  section: z.string().nullable().describe("The section of your account it is under (me.portal)"),
});

export const meCalendar = defineOperation({
  name: "me.calendar",
  description:
    "Everything booked for you and the children you act for, as a signed-in customer, in time " +
    "order: classes, one to ones, event tickets and whatever else can be booked, with whose each " +
    "is, when, where and how it stands. Past ones say whether you came. From one date to " +
    `another, both included, at most ${CALENDAR_MAX_DAYS} days. Read-only.`,
  input: z.object({
    from: z.iso.date().describe("The first day, YYYY-MM-DD"),
    until: z.iso.date().describe("The last day, included, YYYY-MM-DD"),
  }),
  output: z.object({
    entries: z.array(entry),
    more: z.boolean().describe("There were more than one answer holds: ask for fewer days"),
    children: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("The children you act for, by first name"),
    timeZone: z.string().describe("The business's time zone"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  handler(input, ctx) {
    if (ctx.principal.kind !== "customer") {
      throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
    }
    return customerCalendar(ctx, input);
  },
});

export const meCalendarOperations = [meCalendar] as const;
