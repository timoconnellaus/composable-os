// Late cancels and no-shows for the desk, and a member's own count (stage 164, ADRs 2240 to 2242):
// what has been missed lately and what it cost, letting someone off, and "1 of 2 free ones used".
import { defineTool, OpsCallError, z } from "@composable-os/sdk";
import type { CancelCost } from "./cancel-cost.ts";
import { missOf, missOut } from "./misses-read.ts";
import { byIds, detailsOf, familyOf, text } from "./tools.ts";

const BOOKING = "bookings.booking";
const CLASS = "bookings.class";
const DAY = 86_400_000;
/** The front desk: any member of staff, or a coach granted it. */
const DESK = "bookings:desk";

type Counts = Pick<CancelCost, "free" | "tooMany">;
interface MineShape {
  late: Counts["free"];
  missed: Counts["free"];
  tooMany: Counts["tooMany"];
}

const free = z
  .object({ allowed: z.number(), used: z.number(), year: z.string() })
  .nullable()
  .describe("Null when the business has no free ones");

const tooMany = z
  .object({ most: z.number(), days: z.number(), stopDays: z.number(), count: z.number() })
  .nullable()
  .describe("This many in this many days stops them booking ahead; null when nothing does");

export const missed = defineTool({
  description:
    "The late cancels and no-shows of the last days, the newest first: who, which class, and what " +
    "it came to (charged, a free one, the class used, or nothing and why). With personId, one " +
    "person's; with classId, one class's, however long ago. Staff let someone off with letOff. Read-only.",
  input: z.object({
    personId: z.string().min(1).max(64).optional(),
    classId: z.string().min(1).max(64).optional(),
    days: z.number().int().min(1).max(365).default(7),
  }),
  output: z.object({
    currency: z.string().nullable(),
    items: z.array(
      z.object({
        bookingId: z.string(),
        personId: z.string().nullable(),
        name: z.string().nullable(),
        classId: z.string().nullable(),
        classTitle: z.string().nullable(),
        startsAt: z.string().nullable(),
        timeZone: z.string().nullable(),
        miss: missOut,
      }),
    ),
    more: z.boolean().describe("There are more than the newest shown here"),
  }),
  risk: "read",
  permission: DESK,
  async handler(input, ctx) {
    const since = new Date(Date.now() - input.days * DAY).toISOString();
    const [page, currency] = await Promise.all([
      ctx.ops.call<{
        items: { id: string; values: Record<string, unknown> }[];
        nextCursor?: string | null;
      }>("record.list", {
        object: BOOKING,
        filter: {
          and: [
            input.classId
              ? { field: "class", op: "eq", value: input.classId }
              : { field: "missedAt", op: "gte", value: since },
            { field: "missedAt", op: "is_not_null" },
            ...(input.personId ? [{ field: "person", op: "eq", value: input.personId }] : []),
          ],
        },
        sort: { field: "missedAt", direction: "desc" },
        limit: 100,
      }),
      ctx.ops
        .call<{ currency: string | null }>("order.settings.get", {})
        .then((set) => set.currency),
    ]);
    const [people, classes] = await Promise.all([
      byIds(
        ctx,
        "record.list",
        "person",
        page.items.map((b) => text(b.values.person)),
      ),
      byIds(
        ctx,
        "record.list",
        CLASS,
        page.items.map((b) => text(b.values.class)),
      ),
    ]);
    return {
      currency,
      items: page.items.map((booking) => {
        const personId = text(booking.values.person);
        const classId = text(booking.values.class);
        const klass = classId ? classes.get(classId) : undefined;
        return {
          bookingId: booking.id,
          personId,
          name: personId ? text(people.get(personId)?.displayName) : null,
          classId,
          classTitle: text(klass?.title),
          startsAt: text(klass?.startsAt),
          timeZone: text(klass?.timezone),
          miss: missOf(booking.values),
        };
      }),
      more: Boolean(page.nextCursor),
    };
  },
});

export const letOff = defineTool({
  description:
    "A person on the staff lets someone off a late cancel or a no-show, with a reason. The fee " +
    "comes off their next payment, or comes back as credit when it was already paid; the class " +
    "goes back on their membership or pass; it stops counting; and a stop on booking ahead it led " +
    "to ends. A person's own act: the assistant, MCP clients, automations and other code cannot " +
    "call it. It can't be undone.",
  input: z.object({
    bookingId: z.string().min(1).max(64),
    reason: z.string().trim().min(1).max(300),
  }),
  output: z.union([
    z.object({
      result: z.literal("let_off"),
      bookingId: z.string(),
      fee: z.number().nullable().describe("The fee taken back, in the business's currency"),
      classBack: z.boolean().describe("The class went back on their membership or pass"),
      canBook: z.boolean().describe("They were stopped booking ahead, and can again"),
    }),
    z.object({ result: z.literal("refused"), message: z.string() }),
  ]),
  risk: "write",
  humanOnly: true,
  permission: DESK,
  async handler(input, ctx) {
    try {
      const done = await ctx.ops.call<{ fee: number | null; visit: boolean; lifted: boolean }>(
        "misses.letOff",
        { object: BOOKING, id: input.bookingId, reason: input.reason },
      );
      return {
        result: "let_off" as const,
        bookingId: input.bookingId,
        fee: done.fee,
        classBack: done.visit,
        canBook: done.lifted,
      };
    } catch (error) {
      if (!(error instanceof OpsCallError)) throw error;
      const { rule } = detailsOf(error);
      if (error.code === "not_found" || rule === "miss_not_there") {
        return {
          result: "refused" as const,
          message: "There is nothing to let them off: it was sorted out already.",
        };
      }
      if (error.code === "conflict") {
        return { result: "refused" as const, message: "It changed just now. Look again." };
      }
      throw error;
    }
  },
});

export const myMisses = defineTool({
  description:
    "How many of the year's free late cancels the signed-in customer has used, and, where the " +
    "business stops people booking ahead after too many missed classes, how many they have now. " +
    "With personId, a child's (see family). Read-only.",
  input: z.object({ personId: z.string().min(1).max(64).optional() }),
  output: z.object({
    late: free,
    missed: free.describe("Free no-shows, where the business counts them apart"),
    tooMany,
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const personId = input.personId ?? (await familyOf(ctx)).self.personId;
    return ctx.ops.call<MineShape>("misses.mine", { object: BOOKING, personId });
  },
});

export const missTools = { missed, letOff, myMisses };
