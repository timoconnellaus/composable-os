// What someone holds that pays for a class, before they book it (stage 182): the one the host would
// spend, whose uses would lapse first, then the others they may pick instead. The host's answer,
// passed on; `book` takes the one they picked as holderId.
import { defineTool, OpsCallError, z } from "@composable-os/sdk";

const id = z.string().min(1).max(64);

interface Options {
  items: {
    id: string;
    title: string | null;
    reason: string | null;
    left: number | null;
    until: string | null;
  }[];
}

export const payWith = defineTool({
  description:
    "What the signed-in customer, or a child linked to them, holds that can pay for a class: the " +
    "one the host would use first, then the others, each with the classes left on it and when it " +
    "ends. Pass the one they pick to `book` as holderId. Empty when nothing they hold pays for " +
    "it: booking it says why. Read-only.",
  input: z.object({ classId: id, forPersonId: id.optional().describe("A child linked to them") }),
  output: z.object({
    options: z.array(
      z.object({
        id: z.string(),
        title: z.string().nullable(),
        left: z.number().nullable().describe("Classes left on it; null is unlimited"),
        until: z.string().nullable().describe("When it ends; null: it goes on"),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      const { items } = await ctx.ops.call<Options>("allowance.options", {
        object: "bookings.booking",
        values: { class: input.classId },
        ...(input.forPersonId ? { personId: input.forPersonId } : {}),
      });
      return {
        options: items
          .filter((one) => one.reason === null)
          .map(({ id: holder, title, left, until }) => ({ id: holder, title, left, until })),
      };
    } catch (error) {
      // Not known here: the booking itself says what stops it.
      if (error instanceof OpsCallError) return { options: [] };
      throw error;
    }
  },
});
