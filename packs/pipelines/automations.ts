// The Pipelines automations (stage 103, ADR 1370). Two keep a card's follow-ups in step with the
// card however it was written (a tool, the admin's own record page, an enquiry form): they tell
// the host which card reached which step, and nothing else. The rest are what moves a card by
// itself: a booking, a check-in, a membership. Those wait for Bookings or Memberships
// (`onlyWith`), so the pack installs without them.
//
// What moves a card (ADR 1370, decision 3): each step names one thing. When it happens to a
// person, their open card on that pipeline goes forward to the next step that names it, never
// back. A person with no card there gets one only when the pipeline's first step names it, and a
// card that ended comes back only to that first step.
import { type AutomationEvent, defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import type { MovesOn } from "./starters.ts";
import { followStep, inOrder, listAll, placeCard, type Rec, stepOf } from "./tools.ts";

const CARD = "pipelines.card";
const STEP = "pipelines.step";

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Moves the person's cards on for something that happened to them. Returns the cards it moved. */
export async function advance(
  ctx: ExtensionContext,
  personId: string,
  trigger: Exclude<MovesOn, "hand">,
  why: string,
): Promise<string[]> {
  const named = await listAll(ctx, STEP, { field: "movesOn", op: "eq", value: trigger }, 200);
  const pipelineIds = [
    ...new Set(named.items.map((s) => text(s.values.pipeline)).filter((id): id is string => !!id)),
  ];
  const moved: string[] = [];
  for (const pipelineId of pipelineIds) {
    const all = await listAll(ctx, STEP, { field: "pipeline", op: "eq", value: pipelineId }, 200);
    const byId = new Map(all.items.map((s) => [s.id, s]));
    const steps = inOrder(all.items.map(stepOf));
    const found = await ctx.ops.call<{ items: Rec[] }>("record.list", {
      object: CARD,
      filter: {
        and: [
          { field: "person", op: "eq", value: personId },
          { field: "pipeline", op: "eq", value: pipelineId },
        ],
      },
      limit: 1,
    });
    const card = found.items[0];
    const first = steps[0];
    let target = null;
    if (card?.values.status !== "open") {
      // No card, or one that ended: only the pipeline's first step takes them.
      if (first && first.type === "open" && first.movesOn === trigger) target = first;
    } else {
      const at = steps.findIndex((s) => s.id === text(card.values.step));
      target = steps.find((s, i) => i > at && s.movesOn === trigger) ?? null;
    }
    const step = target ? byId.get(target.id) : null;
    if (!step) continue;
    const placed = await placeCard(ctx, { personId, step, movedBy: trigger, movedWhy: why });
    if (placed.moved) {
      await followStep(ctx, placed.id);
      moved.push(placed.id);
    }
  }
  return moved;
}

const FOLLOW = {
  reads: [CARD, STEP, "pipelines.pipeline"],
  writes: [{ object: CARD }],
  calls: ["followUp.start", "followUp.stop"],
};
const MOVE = {
  reads: [CARD, STEP, "pipelines.pipeline"],
  writes: [{ object: CARD }],
  calls: ["followUp.start", "followUp.stop"],
};

export const cardAdded = defineAutomation({
  label: "Start a new card's follow-ups",
  description:
    "When a card is made, by a person, an enquiry form or a booking, lines up the follow-ups of " +
    "the step it starts on.",
  trigger: { type: "record", object: CARD, on: ["created"] },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "follow", label: "Line up the step's follow-ups", ...FOLLOW }],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { followed: false };
    return step.do("follow", async () => ({ followed: await followStep(ctx, id) }));
  },
});

export const cardMoved = defineAutomation({
  label: "Change a moved card's follow-ups",
  description:
    "When a card moves to another step, stops what was still due from the step it left and " +
    "lines up the new step's follow-ups. An ending stops them.",
  trigger: { type: "fieldChanged", object: CARD, field: "step" },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "follow", label: "Stop the old follow-ups and line up the new", ...FOLLOW }],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { followed: false };
    const diff = event.change?.diff ?? {};
    return step.do("follow", async () => {
      // A move made on the record itself (not by a tool) did not say when, or that a card which
      // ended is open again: said here, before the follow-ups are lined up.
      if (!("stepSince" in diff)) {
        const record = await ctx.ops.call<Rec>("record.get", { object: CARD, id });
        const reopened =
          diff.status?.before !== undefined &&
          diff.status.before !== "open" &&
          record.values.status === "open";
        const round = typeof record.values.round === "number" ? record.values.round : 1;
        await ctx.ops.call("record.update", {
          object: CARD,
          id,
          values: {
            stepSince: new Date().toISOString(),
            movedBy: "hand",
            movedWhy: null,
            ...(reopened && !("round" in diff) ? { round: round + 1 } : {}),
          },
        });
      }
      return { followed: await followStep(ctx, id) };
    });
  },
});

const personOf = (event: AutomationEvent) => text(event.record?.data?.person);

export const classBooked = defineAutomation({
  label: "Move a card when its person books a class",
  description:
    "When someone is booked into a class, moves their card to the next step that waits for a " +
    "class booking. A step that waits for a trial booking counts a person's first booking.",
  onlyWith: ["bookings"],
  trigger: { type: "record", object: "bookings.booking", on: ["created"] },
  conditions: {
    and: [
      { field: "state", op: "eq", value: "booked" },
      { field: "person", op: "is_not_null" },
    ],
  },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "move", label: "Move the person's card", ...MOVE }],
  async run(event, step, ctx) {
    const personId = personOf(event);
    if (!personId) return { moved: [] };
    return step.do("move", async () => ({
      moved: [
        ...(await advance(ctx, personId, "trialBooked", "Booked a class")),
        ...(await advance(ctx, personId, "classBooked", "Booked a class")),
      ],
    }));
  },
});

export const classAttended = defineAutomation({
  label: "Move a card when its person comes to their trial class",
  description:
    "When someone is ticked off at a class, moves their card to the next step that waits for " +
    "them to come to their trial.",
  onlyWith: ["bookings"],
  trigger: { type: "fieldChanged", object: "bookings.booking", field: "state", to: "attended" },
  conditions: { field: "person", op: "is_not_null" },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "move", label: "Move the person's card", ...MOVE }],
  async run(event, step, ctx) {
    const personId = personOf(event);
    if (!personId) return { moved: [] };
    return step.do("move", async () => ({
      moved: await advance(ctx, personId, "trialAttended", "Came to a class"),
    }));
  },
});

export const appointmentBooked = defineAutomation({
  label: "Move a card when its person books an appointment",
  description:
    "When an appointment is booked for someone, moves their card to the next step that waits " +
    "for an appointment.",
  onlyWith: ["bookings"],
  trigger: { type: "record", object: "bookings.appointment", on: ["created"] },
  conditions: {
    and: [
      { field: "state", op: "eq", value: "booked" },
      { field: "person", op: "is_not_null" },
    ],
  },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "move", label: "Move the person's card", ...MOVE }],
  async run(event, step, ctx) {
    const personId = personOf(event);
    if (!personId) return { moved: [] };
    return step.do("move", async () => ({
      moved: await advance(ctx, personId, "appointmentBooked", "Booked an appointment"),
    }));
  },
});

export const membershipStarted = defineAutomation({
  label: "Move a card when its person starts a membership",
  description:
    "When a membership starts for someone, moves their card to the next step or ending that " +
    "waits for them to join.",
  onlyWith: ["memberships"],
  trigger: { type: "record", object: "memberships.membership", on: ["created"] },
  conditions: { field: "person", op: "is_not_null" },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "move", label: "Move the person's card", ...MOVE }],
  async run(event, step, ctx) {
    const personId = personOf(event);
    if (!personId) return { moved: [] };
    return step.do("move", async () => ({
      moved: await advance(ctx, personId, "joined", "Started a membership"),
    }));
  },
});

export const passBought = defineAutomation({
  label: "Move a card when its person gets a pass",
  description:
    "When someone buys or is given a pass, moves their card to the next step or ending that " +
    "waits for them to join.",
  onlyWith: ["memberships"],
  trigger: { type: "record", object: "memberships.pass", on: ["created"] },
  conditions: { field: "person", op: "is_not_null" },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "move", label: "Move the person's card", ...MOVE }],
  async run(event, step, ctx) {
    const personId = personOf(event);
    if (!personId) return { moved: [] };
    return step.do("move", async () => ({
      moved: await advance(ctx, personId, "joined", "Got a pass"),
    }));
  },
});

export const membershipEnded = defineAutomation({
  label: "Move a card when its person's membership ends",
  description:
    "When someone's membership ends, moves their card to the next step that waits for that, or " +
    "starts one on a pipeline whose first step does.",
  onlyWith: ["memberships"],
  trigger: {
    type: "fieldChanged",
    object: "memberships.membership",
    field: "status",
    to: "ended",
  },
  conditions: { field: "person", op: "is_not_null" },
  rails: { debounceSeconds: 0 },
  steps: [{ name: "move", label: "Move or start the person's card", ...MOVE }],
  async run(event, step, ctx) {
    const personId = personOf(event);
    if (!personId) return { moved: [] };
    return step.do("move", async () => ({
      moved: await advance(ctx, personId, "membershipEnded", "Membership ended"),
    }));
  },
});

export const pipelineAutomations = {
  cardAdded,
  cardMoved,
  classBooked,
  classAttended,
  appointmentBooked,
  membershipStarted,
  passBought,
  membershipEnded,
};
