// Asking for a place (stage 157, ADR 2172): a class type set to "Ask first" is booked by nobody
// themselves. A member asks for a place in one of its classes, which spends nothing and holds
// nothing; staff read it on Today and say yes, which books them as the front desk would, or no,
// which tells them. What stops a booking stops an ask too: the class's ages and what it needs, the
// person on hold, booking having closed, and a class that is off. All of it is the host's, from this
// declaration; one ask per person per class, and one that was answered no is not asked again.
import { type ExtensionContext, type ObjectSpec, type WindowBound, z } from "@composable-os/sdk";

export const ASK = "bookings.ask";

const ASK_STATES = [
  { value: "asked", label: "Asked" },
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "withdrawn", label: "Taken back" },
  { value: "ended", label: "Not answered" },
];

/** The object, with the moment asking closes: the pack's own rule. */
export function askObject(until: WindowBound): ObjectSpec {
  return {
    label: "Ask for a place",
    plural: "Asks for a place",
    icon: "hand",
    titleField: "title",
    titleDefault: { from: ["person"] },
    description:
      "One person asking for a place in one class of a class type that is asked for first. Staff " +
      "answer it on Today.",
    place: { key: "bookings", order: 34 },
    fields: {
      title: { type: "text", label: "Title" },
      class: { type: "relation", label: "Class", to: "bookings.class", required: true },
      person: { type: "relation", label: "Person", to: "person", required: true },
      state: { type: "select", label: "Answer", track: "timeline", options: ASK_STATES },
      madeBy: {
        type: "relation",
        label: "Asked by ({term:customer})",
        to: "person",
        readOnly: true,
        description:
          "The {term:customer} who asked, set by the host: the person themselves, or the parent or " +
          "guardian who asked for them.",
      },
      answeredAt: { type: "datetime", label: "Answered", readOnly: true },
      answeredBy: {
        type: "user",
        label: "Answered by",
        readOnly: true,
        description: "The staff account that said yes or no.",
      },
    },
    states: {
      field: "state",
      initial: "asked",
      create: { window: { until }, closed: "class.closed" },
      follows: { relation: "class", when: { cancelled: "ended" }, from: ["asked"] },
      moves: [
        { from: "asked", to: "yes", by: ["staff"] },
        { from: "asked", to: "no", by: ["staff"] },
        { from: "asked", to: "withdrawn", by: ["staff", "customer"], final: true },
        { from: "asked", to: "ended", by: ["host"], final: true },
      ],
      // Nobody answered before it started.
      after: [{ from: "asked", to: "ended", at: "class.startsAt", minutesAfter: 0 }],
    },
    agesOf: {
      person: "person",
      of: "class.classType",
      on: "class.startsAt",
      zone: "class.timezone",
      enter: ["asked"],
    },
    personRules: {
      person: "person",
      enter: ["asked"],
      at: "class.startsAt",
      zone: "class.timezone",
      what: ["class.classType"],
    },
    unique: [{ fields: ["person", "class"], states: ["asked", "no"] }],
    customer: {
      field: "person",
      read: ["person", "class", "state"],
      write: ["class", "state"],
      createOnly: ["class"],
      guardians: { write: true, madeBy: "madeBy" },
    },
    timelineLinks: ["person"],
    indexes: [["class", "state"], ["person", "state"], ["state"]],
  };
}

/** Where somebody's ask for a place in a class stands, as they read it beside the class. */
export const askOf = z
  .object({
    id: z.string(),
    state: z.enum(["asked", "no"]).describe("asked: staff have not answered. no: they said no"),
  })
  .nullable()
  .describe("Their ask for a place in it, or their child's; null when there is none to show");
export type AskOf = NonNullable<z.infer<typeof askOf>>;

/** Somebody's asks for places in some classes, by class: those waiting, and those told no. */
export async function asksOf(
  ctx: ExtensionContext,
  classes: readonly { id: string }[],
  person: string | null,
): Promise<Map<string, AskOf>> {
  const out = new Map<string, AskOf>();
  if (!person || !classes.length) return out;
  const { items } = await ctx.ops.call<{
    items: { id: string; values: Record<string, unknown> }[];
  }>("my.list", {
    object: ASK,
    filter: {
      and: [
        { field: "class", op: "in", value: classes.map((one) => one.id) },
        { field: "person", op: "eq", value: person },
        { field: "state", op: "in", value: ["asked", "no"] },
      ],
    },
    limit: 200,
  });
  for (const { id, values } of items) {
    out.set(String(values.class), { id, state: values.state === "no" ? "no" : "asked" });
  }
  return out;
}
