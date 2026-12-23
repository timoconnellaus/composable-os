// The Pipelines automations (stage 103, ADR 1370 as amended 2026-12-22). Two keep a card's
// follow-ups in step with the card however it was written (a tool, the admin's own record page,
// an enquiry form): they tell the host which card reached which step, and nothing else. The third
// is what moves a card by itself: it hears every signal an installed pack declares (a
// booking made, a quote accepted) and moves the person's cards whose next step
// waits for it. It names no pack and no object, so a pack that declares a signal can move a card
// without this pack changing.
//
// What moves a card (ADR 1370, decision 3): each step names one thing, a record of the
// business's (`pipelines.move`) that lists the signals counting as it. When one happens to a
// person, their open card on that pipeline goes forward to the next step that names it, never
// back. A person with no card there gets one only when the pipeline's first step names it, and a
// card that ended comes back only that way. They start on the first step, or on a later one whose
// move is the narrower of the two (it lists only some of the first's signals). A pipeline may instead have a card for each
// record (each quote): then what happens by that record moves its own card and no other.
import { type AutomationEvent, defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import {
  cardFor,
  followStep,
  inOrder,
  listAll,
  movesList,
  oneCardFor,
  placeCard,
  placing,
  type Rec,
  type RecordRef,
  type StepOut,
  stepOf,
} from "./tools.ts";

const CARD = "pipelines.card";
const STEP = "pipelines.step";

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** The record that made a signal, and the one it takes the place of (a revised quote's old one). */
export interface SignalRecord extends RecordRef {
  replaces?: string | undefined;
}

/**
 * Moves the person's cards on for a signal they had. Returns the cards it moved. `why` is what
 * the card's history says happened; `record` is what it happened by. On a pipeline with a card
 * for each record only that record's card moves, never another of the same person's.
 * `startsOver` is the signal's own word that each record is a matter of its own: a person's card
 * already on the step that waits for it starts that step again, for the new record. `sameRecord` is
 * its word that it is only about its own record: a card another of them brought stays.
 */
export async function advance(
  ctx: ExtensionContext,
  personId: string,
  signal: string,
  why: string,
  record: SignalRecord | null = null,
  { startsOver = false, sameRecord = false }: { startsOver?: boolean; sameRecord?: boolean } = {},
): Promise<string[]> {
  const heard = (await movesList(ctx)).filter((move) => move.signals.includes(signal));
  if (!heard.length) return [];
  const waiting = new Map(heard.map((move) => [move.id, move.signals]));
  const named = (
    await Promise.all(
      [...waiting.keys()].map((id) =>
        listAll(ctx, STEP, { field: "movesOn", op: "eq", value: id }, 200),
      ),
    )
  ).flatMap((page) => page.items);
  const pipelineIds = [
    ...new Set(named.map((s) => text(s.values.pipeline)).filter((id): id is string => !!id)),
  ];
  const moved: string[] = [];
  for (const pipelineId of pipelineIds) {
    const [pipeline, all] = await Promise.all([
      ctx.ops.call<Rec>("record.get", { object: "pipelines.pipeline", id: pipelineId }),
      listAll(ctx, STEP, { field: "pipeline", op: "eq", value: pipelineId }, 200),
    ]);
    const byRecord = oneCardFor(pipeline) === "record";
    if (byRecord && !record) continue;
    const byId = new Map(all.items.map((s) => [s.id, s]));
    const steps = inOrder(all.items.map(stepOf));
    const waits = (s: StepOut | undefined) => !!s?.movesOn && waiting.has(s.movesOn);
    // Read and moved in one go, again if the card moved in between: a signal that lost the race
    // looks at where the card is now, so it never takes it back.
    const placed = await placing(async () => {
      let card = await cardFor(ctx, pipelineId, byRecord && record ? { record } : { personId });
      // A revised quote is the same piece of work: the card of the one it replaces starts over
      // on the step that waits for it, wherever it had got to.
      let restart = false;
      if (!card && byRecord && record?.replaces) {
        card = await cardFor(ctx, pipelineId, {
          record: { object: record.object, id: record.replaces },
        });
        restart = card !== null;
      }
      const first = steps[0];
      let target: StepOut | null = null;
      if (restart) {
        target = steps.find((s) => s.type === "open" && waits(s)) ?? null;
      } else if (card?.values.status !== "open") {
        // No card, or one that ended: only a signal the pipeline's first step waits for takes
        // them in. The first step may wait for several things, one of which a later step waits
        // for alone (a service due, on a board that starts at a finished job): then that step
        // says where they are. Two steps that wait for the same things start at the first.
        if (first?.type === "open" && waits(first)) {
          const firsts = waiting.get(first.movesOn ?? "") ?? [];
          const narrower = (s: StepOut) => {
            const its = waiting.get(s.movesOn ?? "") ?? [];
            return its.length < firsts.length && its.every((id) => firsts.includes(id));
          };
          target = steps.find((s) => s.type === "open" && waits(s) && narrower(s)) ?? first;
        }
      } else {
        const at = steps.findIndex((s) => s.id === text(card?.values.step));
        // The hot water service booked while the card is about the gutter clean: not this card's.
        const anothers =
          sameRecord &&
          !byRecord &&
          !!record &&
          text(card.values.aboutObject) === record.object &&
          text(card.values.aboutId) !== record.id;
        target = anothers ? null : (steps.find((s, i) => i > at && waits(s)) ?? null);
        // A gutter clean due while the card still waits on the hot water service.
        const here = steps[at];
        if (!target && startsOver && !byRecord && record && here && waits(here)) {
          if (text(card?.values.aboutId) !== record.id) {
            target = here;
            restart = true;
          }
        }
      }
      const step = target ? byId.get(target.id) : null;
      if (!step) {
        // Already on the step that waits for it: a try that put the card there and failed before
        // its follow-ups were lined up is finished here. Lined up already, nothing happens.
        const here = steps.find((s) => s.id === text(card?.values.step));
        const forThis = byRecord || (!!record && text(card?.values.aboutId) === record.id);
        return card && forThis && waits(here) ? { id: card.id, moved: false } : null;
      }
      return placeCard(ctx, {
        existing: card,
        personId,
        step,
        movedBy: "itself",
        movedWhy: why,
        about: record,
        record: byRecord ? record : null,
        restart,
      });
    });
    if (placed) {
      const followed = await followStep(ctx, placed.id);
      if (placed.moved || followed) moved.push(placed.id);
    }
  }
  return moved;
}

const FOLLOW = {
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

export const cardRemoved = defineAutomation({
  label: "Stop a deleted card's follow-ups",
  description:
    "When a card is deleted, stops everything still lined up for it, so nobody is texted or " +
    "chased about a card that is gone.",
  trigger: { type: "record", object: CARD, on: ["deleted"] },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "stop",
      label: "Stop what was lined up for the card",
      reads: [CARD],
      writes: [],
      calls: ["followUp.stop"],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { stopped: 0 };
    return step.do("stop", async () =>
      ctx.ops.call<{ stopped: number }>("followUp.stop", {
        record: { object: CARD, id },
        reason: "ended",
        detail: "Card deleted",
      }),
    );
  },
});

interface Declared {
  id: string;
  /** What the card's history says, when the record has no words of its own. */
  label: string;
  startsOver?: boolean;
  sameRecord?: boolean;
}

/** A signal as the pack that makes it declares it. */
async function declaredSignal(ctx: ExtensionContext, signal: string): Promise<Declared | null> {
  const { items } = await ctx.ops.call<{ items: Declared[] }>("journey.signals", {});
  return items.find((s) => s.id === signal) ?? null;
}

export const signalled = defineAutomation({
  label: "Move a card when something happens to its person",
  description:
    "When something an installed pack names happens to a person (a booking made, a quote " +
    "accepted), moves their card to the next step that waits for it, or " +
    "starts one on a pipeline whose first step does.",
  trigger: { type: "signal" },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "move",
      label: "Move the person's card",
      reads: [CARD, STEP, "pipelines.pipeline", "pipelines.move"],
      writes: [{ object: CARD }],
      calls: ["followUp.start", "followUp.stop", "journey.signals"],
    },
  ],
  async run(event: AutomationEvent, step, ctx) {
    const personId = text(event.record?.id);
    const signal = text(event.signal?.id);
    const by = event.signal?.record;
    if (!personId || !signal) return { moved: [] };
    return step.do("move", async () => {
      // Read only when a step waits for this signal: most signals move nothing.
      const waits = (await movesList(ctx)).some((move) => move.signals.includes(signal));
      if (!waits) return { moved: [] };
      // The record's own words where it has them ("Hot water service due"), else the signal's.
      const declared = await declaredSignal(ctx, signal);
      const why = text(event.signal?.words) ?? declared?.label ?? "Moved by itself";
      return {
        moved: await advance(ctx, personId, signal, why, by ?? null, {
          startsOver: declared?.startsOver === true,
          sameRecord: declared?.sameRecord === true,
        }),
      };
    });
  },
});

export const pipelineAutomations = {
  cardAdded,
  cardMoved,
  cardRemoved,
  signalled,
};
