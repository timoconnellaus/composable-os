// How Today lays out the slices a person sees (stage 86 Part D, ADR 1080 decision 4): a group for
// each slice where something waits, or that has numbers of its own ("sold this week"), in the
// product's order; the slices with neither are named in one line. Nothing `today.get` answers is
// lost: an item of a slice the person does not see, or of none, is across the business. Pure, so
// the layout is tested without a browser.

/** What a group is drawn from: a slice's key, and an item's slice. */
interface SliceKey {
  key: string;
}
interface SlicedItem {
  slice: string | null;
}

export interface TodayGroups<S extends SliceKey, I extends SlicedItem> {
  /** The slices drawn as a group, in the product's order. */
  shown: S[];
  /** The slices with nothing waiting and no numbers: named in one line. */
  quiet: S[];
  /** The items of no slice the person sees: the host's own figures, across the business. */
  across: I[];
}

/** Today's groups for `slices` (in the product's order), with what waits in each and the items. */
export function todayGroups<S extends SliceKey, I extends SlicedItem>(
  slices: readonly S[],
  waiting: ReadonlyMap<string, number>,
  items: readonly I[],
): TodayGroups<S, I> {
  const hasItems = new Set(items.map((i) => i.slice));
  const shown = slices.filter((s) => (waiting.get(s.key) ?? 0) > 0 || hasItems.has(s.key));
  const mine = new Set(slices.map((s) => s.key));
  return {
    shown,
    quiet: slices.filter((s) => !shown.includes(s)),
    across: items.filter((i) => !i.slice || !mine.has(i.slice)),
  };
}
