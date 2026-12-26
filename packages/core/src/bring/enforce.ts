// The gear asked for, settled wherever something is booked (stage 179, ADR 2390). One call beside
// the ages' and the agreements' in the lifecycle, so the web, an app, a pack's tool and an AI get one
// answer. The host writes what is kept: which way each thing, its name and its price, whatever the
// caller sent. Nobody can name a price.
//
// A customer's own booking is refused (`gear`) while something they must have is not answered.
// "I have some" always is an answer. Staff and the host are never refused: the front desk may not
// know yet, so it is kept as not said, the class list says so and the reminder asks.
import {
  type GearChoice,
  type GearWay,
  gearChoicesOf,
  inSentence,
  listWords,
} from "@composable-os/sdk";
import { ConflictError, ValidationError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import type { Mover } from "../records/transitions.ts";
import { pathReader } from "../records/windows.ts";
import { orgReader } from "../visibility/index.ts";
import {
  type AskedGear,
  choiceOf,
  documentIn,
  dueOf,
  gearAsked,
  lastAnswers,
  startFrom,
  storedChoices,
} from "./gear.ts";

type Values = Record<string, unknown>;
const NOTHING: Values = {};

const idIn = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Refuses a way that is not offered, and, for whoever must answer, a must-have with no answer. */
function judge(
  asked: readonly AskedGear[],
  said: ReadonlyMap<string, GearWay | null>,
  mustAnswer: boolean,
): void {
  const gone = asked.filter((a) => {
    const way = said.get(a.id);
    return way && !a.ways.some((w) => w.way === way);
  });
  if (gone.length) {
    throw new ConflictError(
      `That is no longer offered for ${listWords(gone.map((a) => inSentence(a.name)))}: choose again.`,
      { rule: "gear", changed: true, items: gone.map((a) => a.id) },
    );
  }
  const open = asked.filter((a) => a.must && !said.get(a.id));
  if (mustAnswer && open.length) {
    throw new ValidationError(
      `Choose an option for ${listWords(open.map((a) => inSentence(a.name)))} first.`,
      { rule: "gear", items: open.map((a) => a.id), names: open.map((a) => a.name) },
    );
  }
}

const saidIn = (value: unknown): Map<string, GearWay | null> =>
  new Map(gearChoicesOf(documentIn(value)).map((c) => [c.item, c.way]));

/**
 * What is kept on a repeat (`repeats.gear`) of what somebody said when they set it, for every one it
 * makes: a must-have is answered now, once, or it is refused. Null: nothing is asked for.
 */
export async function gearForRepeat(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Values,
  mustAnswer: boolean,
): Promise<Values | null> {
  const asked = await gearAsked(ctx, object, values);
  if (!asked.length || !object.bringOf) return null;
  const said = saidIn(values[object.bringOf.choices]);
  judge(asked, said, mustAnswer);
  return storedChoices(asked.map((a) => choiceOf(a, said.get(a.id) ?? null)));
}

/** The same, with what was bought theirs from then on: one is bought once, not every week. */
export const boughtOnce = (choices: unknown): Values =>
  storedChoices(
    gearChoicesOf(documentIn(choices)).map((c) =>
      c.way === "buy" ? { ...c, way: "own", price: 0 } : c,
    ),
  );

/** What was paid for a booking itself, without the gear paid for on the same order. */
export function withoutGear(object: ObjectDefinition, record: Values, paid: unknown): unknown {
  const spec = object.bringOf;
  if (!spec || record[spec.paid] !== "with_booking") return paid;
  return Math.round((Number(paid ?? 0) - Number(record[spec.due] ?? 0)) * 1000) / 1000;
}

/** The three values kept on a record for `choices`. */
function kept(
  object: ObjectDefinition,
  choices: readonly GearChoice[],
  paid: string | null,
): Values {
  const spec = object.bringOf;
  if (!spec) return NOTHING;
  return {
    [spec.choices]: choices.length ? storedChoices(choices) : null,
    [spec.due]: choices.length ? dueOf(choices) : null,
    [spec.paid]: paid,
  };
}

/**
 * What a place held while it is paid for adds to its price (`orders/moves.ts`), and the values kept
 * on it: the gear is paid with the booking, on its one order. `mustBeSaid` refuses a must-have with
 * no answer: called last, since what they need first and must agree to is said before it.
 */
export async function gearForHeld(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Values,
): Promise<{ values: Values; due: number; names: string[]; mustBeSaid: () => void }> {
  const spec = object.bringOf;
  if (!spec) return { values: NOTHING, due: 0, names: [], mustBeSaid: () => {} };
  const asked = await gearAsked(ctx, object, values);
  const said = saidIn(values[spec.choices]);
  judge(asked, said, false);
  const choices = asked.map((a) => choiceOf(a, said.get(a.id) ?? null));
  const due = dueOf(choices);
  return {
    values: kept(object, choices, due > 0 ? "with_booking" : null),
    due,
    // What the order's line says was paid for with it.
    names: choices.filter((c) => c.price > 0).map((c) => inSentence(c.name)),
    mustBeSaid: () => judge(asked, said, true),
  };
}

/**
 * Settles the gear of a record that declares `bringOf`, as it is written. Returns the values the
 * host sets with the write; empty when nothing about it changes.
 *
 * Made: what was said (for the same class every week, when it was set), else what the one it
 * replaces said (a move), else, for one the host makes, what they said last time. Changed: only while it can still change.
 * What was paid for does not change by anyone's hand.
 */
export async function settleGear(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Values | null,
  after: Values,
  by: Mover,
  options: { id: string; written: Values; imported?: boolean },
): Promise<Values> {
  const spec = object.bringOf;
  if (!spec) return NOTHING;
  const { written } = options;
  const customer = by === "customer";
  const personId = idIn(after[spec.person]);
  const state = idIn(after[object.states?.field ?? ""]);
  const counts = state === null || spec.enter.includes(state);

  if (before === null) {
    if (options.imported) return NOTHING;
    // Held with its order: priced a moment ago, by the same call (`gearForHeld`).
    if (by === "host" && Object.hasOwn(written, spec.due)) return NOTHING;
    const link =
      object.allowance?.kind === "spender" ? object.allowance.movedFrom?.field : undefined;
    const oldId = link ? idIn(after[link]) : null;
    const asked = await gearAsked(ctx, object, after, undefined, { ids: [oldId] });
    if (!asked.length) {
      return Object.hasOwn(written, spec.choices) ? kept(object, [], null) : NOTHING;
    }
    const old = oldId ? await loadRecord(orgReader(ctx.db), object, oldId) : null;
    const carried = new Map(
      gearChoicesOf(documentIn(old?.values[spec.choices])).map((c) => [c.item, c]),
    );
    const said = saidIn(written[spec.choices]);
    if (by === "host") {
      // Said weeks ago for every week, and no longer offered: kept as not said, never refused.
      for (const a of asked) {
        if (!a.ways.some((w) => w.way === said.get(a.id))) said.delete(a.id);
      }
    }
    judge(asked, said, customer && counts && !old);
    const last =
      by === "host" && personId && !old
        ? await lastAnswers(ctx.db, object, personId)
        : new Map<string, GearWay>();
    const choices = asked.map((a) => {
      const now = said.get(a.id);
      if (now) return choiceOf(a, now);
      // Moved with the booking at the price it was agreed at, paid or not.
      const was = carried.get(a.id);
      if (was) return { ...was, name: a.name, must: a.must };
      const again = startFrom(a, last);
      return choiceOf(a, again.last ? again.start : null);
    });
    const paid = idIn(old?.values[spec.paid]);
    return kept(object, choices, paid && dueOf(choices) > 0 ? paid : null);
  }

  const changed = (name: string | undefined) =>
    name !== undefined &&
    Object.hasOwn(written, name) &&
    (idIn(before[name]) ?? "") !== (idIn(after[name]) ?? "");
  const rewritten = Object.hasOwn(written, spec.choices);
  // The thing itself changed (another class, another room), or whose it is.
  const moved = changed(spec.person) || spec.of.some((path) => changed(path.split(".")[0]));
  const from = idIn(before[object.states?.field ?? ""]);
  const waiting = object.claims?.waitlist?.state;
  // Somebody waiting takes a free place themselves: asked again, as something may be needed now.
  const takes = customer && counts && from !== state && from === waiting;
  if (!rewritten && !moved && !takes) return NOTHING;
  const paid = idIn(before[spec.paid]);
  if (rewritten) {
    if (paid) {
      throw new ConflictError("That is paid for already: ask the front desk to change it.", {
        rule: "gear_paid",
      });
    }
    if (customer) {
      const at = spec.at ? await pathReader(orgReader(ctx.db), object, after).read(spec.at) : null;
      if (!counts || (typeof at === "string" && at <= ctx.now)) {
        throw new ConflictError("It is too late to change what you need for this one.", {
          rule: "gear_closed",
        });
      }
    }
  }
  const asked = await gearAsked(ctx, object, after, undefined, {
    ids: [options.id],
    said: saidIn(before[spec.choices]),
  });
  const was = new Map(gearChoicesOf(documentIn(before[spec.choices])).map((c) => [c.item, c]));
  const said = saidIn(after[spec.choices]);
  judge(asked, rewritten ? said : new Map(), false);
  if (customer && (rewritten || takes)) judge(asked, said, true);
  const choices = asked.map((a) => {
    const way = said.get(a.id) ?? null;
    const same = was.get(a.id);
    // Not said again: what was agreed stays as it was, its price too.
    return same && same.way === way && !changed(spec.person)
      ? { ...same, name: a.name, must: a.must }
      : choiceOf(a, way);
  });
  return kept(object, choices, paid && dueOf(choices) > 0 ? paid : null);
}
