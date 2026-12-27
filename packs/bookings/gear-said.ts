// What somebody says about the gear a booking needs (stage 179, ADR 2390), as every booking tool
// takes it and every class list shows it. The host prices it and holds the rules.
import { GEAR_WAYS, gearChoicesOf, gearCountWords, z } from "@composable-os/sdk";

export const way = z
  .enum(GEAR_WAYS)
  .describe("own (they have some), borrow, buy, or none (go without, only for nice to have)");

/** What somebody says about each thing a booking needs, as the booking tools take it. */
export const gearIn = z
  .array(
    z.object({ item: z.string().min(1).max(64).describe("The thing's id (see whatToBring)"), way }),
  )
  .max(20)
  .optional()
  .describe(
    "How they have each thing it needs (see whatToBring). Nobody books themselves without saying " +
      "so for each must-have; `own` is always enough.",
  );

/** Those as they are written on a booking; nothing when nothing was said. */
export const gearValues = (gear: z.infer<typeof gearIn>) => (gear ? { gear: { items: gear } } : {});

/** What was said before, to say again: on a booking, or for every week. Nothing said, nothing. */
export const gearAgain = (value: unknown): z.infer<typeof gearIn> => {
  const said = gearChoicesOf(value).flatMap(({ item, way: how }) =>
    how ? [{ item, way: how }] : [],
  );
  return said.length ? said : undefined;
};

/** The same once what they buy is theirs: one is bought with the first date, not with each. */
export const gearAfter = (gear: z.infer<typeof gearIn>): z.infer<typeof gearIn> =>
  gear?.map((one) => (one.way === "buy" ? { ...one, way: "own" as const } : one));

/** What someone on a class's list said about each thing, for whoever runs it. */
export const listedGear = z.array(
  z.object({
    item: z.string(),
    name: z.string(),
    must: z.boolean(),
    way: way.nullable().describe("Null: they have not said"),
    price: z.number(),
  }),
);

/** The same for a list a coach reads: what to hand over, and no price. */
export const listedGearOnly = z.array(listedGear.element.omit({ price: true }));

/** What a booking on a class's list says of its gear; nothing once it is cancelled. */
export const gearOn = (values: Record<string, unknown>) =>
  ["booked", "pending", "waiting", "attended"].includes(String(values.state))
    ? gearChoicesOf(values.gear)
    : [];

/** The same without what it costs. */
export const gearOnlyOn = (values: Record<string, unknown>) =>
  gearOn(values).map(({ price: _price, ...said }) => said);

/** The class's people in one line, for its list. */
export const gearLine = z
  .string()
  .nullable()
  .describe("What the class needs handed over: 3 to borrow, 1 to buy. Null: nothing");

export const gearLineOf = (bookings: readonly { values: Record<string, unknown> }[]) =>
  gearCountWords(bookings.filter((b) => b.values.state !== "waiting").map((b) => gearOn(b.values)));

/** How a booking's gear was paid for; null while it is not. */
export const paidHow = (value: unknown): "with_booking" | "at_desk" | null =>
  value === "with_booking" || value === "at_desk" ? value : null;
