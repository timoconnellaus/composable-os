// Whether a record that declares `agesOf` (a booking, a pass) is being asked about the person it is
// for in this write (stage 144, ADR 2041; stage 157, ADR 2171): their age, and what it needs first.
// One answer for every such rule, so they are all asked at the same moments:
//
// - a caller's own: made in a state it lists, moved into one, or in one while its person, what it
//   is for or its day changes;
// - the host's own only where a person is still being told: a place held while they pay
//   (`sellable.moves.held`, before any money moves), and a place given to the next on a waitlist
//   (they were asked when they joined it; what changed since is caught, and the next is tried).
//   What a paid order books or grants was asked when the order started, and is never refused after.
//
// A record the import makes is someone moving over, and is not asked.
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { anywayCleared, assertPersonLetsPast, rulesIn } from "./anyway.ts";
import type { Mover } from "./transitions.ts";

/** A related record's id, from a stored value or a loaded one. */
export const idIn = (value: unknown): string | null => {
  if (typeof value === "string") return value || null;
  if (value && typeof value === "object" && "id" in value) {
    return String((value as { id: unknown }).id) || null;
  }
  return null;
};

export const textIn = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const NOTHING_SET: Record<string, unknown> = {};

export interface EntryAsked {
  asked: boolean;
  /** The rules a person on the staff let them past. */
  past: ReadonlySet<string>;
  /** What the host sets with the write: what someone was let past, emptied once the record is for
   * someone or something else. */
  cleared: Record<string, unknown>;
  /** Whether it is in a state that counts after the write, and whether it was before. */
  counts: boolean;
  counted: boolean;
  /** The next on a waitlist, moved in by the host. */
  promoted: boolean;
}

export function entryAsked(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
  /** `asPerson`: the host makes it for its Person, who is asked what their own press would be. */
  options: { written: Record<string, unknown>; imported?: boolean; asPerson?: boolean },
): EntryAsked {
  const none = { asked: false, past: new Set<string>(), promoted: false };
  const spec = object.agesOf;
  const states = object.states;
  if (!spec || !states || (options.imported && before === null)) {
    return { ...none, cleared: NOTHING_SET, counts: false, counted: false };
  }
  // Someone let past was let past for one thing on one day. When who it is for, what it is for or
  // its day changes, what was kept no longer counts and is taken off the record, unless this very
  // write is a person letting them past again.
  const moved =
    before !== null &&
    [spec.person, spec.of.split(".")[0], spec.on?.split(".")[0]].some(
      (name) => name && String(idIn(before[name]) ?? "") !== String(idIn(after[name]) ?? ""),
    );
  const again = rulesIn(spec.anyway ? options.written[spec.anyway] : null).size > 0;
  const stale = moved && !again;
  const cleared = stale ? anywayCleared(object, spec.anyway) : NOTHING_SET;
  const to = textIn(after[states.field]);
  const from = textIn(before?.[states.field]);
  const held = object.sellable?.moves?.held;
  const waiting = object.claims?.waitlist?.state;
  const counts = (state: string | null) =>
    state !== null &&
    (spec.enter.includes(state) ||
      object.claims?.held.includes(state) === true ||
      object.claims?.confirmed.includes(state) === true);
  const counted = before !== null && counts(from);
  if (to === null || !counts(to)) return { ...none, cleared, counts: false, counted };
  const created = before === null;
  const past = rulesIn(spec.anyway && !stale ? after[spec.anyway] : null);
  // Who was let past, and by whom, is a person's word: checked whenever the record says so anew.
  const had = rulesIn(spec.anyway ? before?.[spec.anyway] : null);
  if ((moved && again) || [...past].some((rule) => !had.has(rule))) assertPersonLetsPast(ctx);
  const promoted = by === "host" && !created && from !== null && from === waiting && to !== from;
  const not = { asked: false, past, cleared, counts: true, counted, promoted };
  if (by === "host") {
    const paying = created && (to === held || options.asPerson === true);
    if (!paying && !promoted) return not;
  } else if (!created) {
    // Between two states that both hold the place it is the same booking, unless who it is for,
    // what it is for or its day moved.
    const entered = from !== to && spec.enter.includes(to) && (!counts(from) || from === waiting);
    if (!entered && !moved) return not;
  }
  // Only a visitor's held place has nobody yet; anything else with no person is refused elsewhere.
  if (!idIn(after[spec.person]) && to !== held) return not;
  return { ...not, asked: true };
}
