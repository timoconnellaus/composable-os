// Minimums and what is moving (stage 105, ADR 1890): the sums a list of stock below minimum and a
// transfer share. Nothing here reads or writes: the tools hold the rules with these (a transfer
// that leaves its place below a minimum is refused unless asked for anyway), and the screens
// suggest with them.

/** One part at one place. */
export interface PlaceStock {
  /** What the place holds now. */
  onHand: number;
  /** The fewest it should hold; 0: no minimum. */
  minimum: number;
  /** Asked for or sent to this place and not received yet. */
  in: number;
  /** Asked to leave this place and not sent yet. */
  out: number;
}

export const NO_STOCK: PlaceStock = { onHand: 0, minimum: 0, in: 0, out: 0 };

/** What the place will hold once what is moving has moved. */
export const willHave = (s: PlaceStock) => s.onHand + s.in - s.out;

/** Below its minimum now, or once what is asked to leave has left. */
export const isBelow = (s: PlaceStock) =>
  s.minimum > 0 && (s.onHand < s.minimum || willHave(s) < s.minimum);

/** How many more the place needs to reach its minimum, counting what is on its way. */
export const needs = (s: PlaceStock) => Math.max(0, s.minimum - willHave(s));

/** How many the place has to give: what it holds less what is already asked to leave. */
export const canGive = (s: PlaceStock) => Math.max(0, s.onHand - s.out);

/** How many the place can give and stay at its minimum. */
export const spare = (s: PlaceStock) => Math.max(0, canGive(s) - s.minimum);

/** Whether giving `quantity` leaves the place below its minimum. */
export const leavesBelow = (s: PlaceStock, quantity: number) =>
  s.minimum > 0 && canGive(s) - quantity < s.minimum;

/**
 * The places that have any to give to `to`, the one that can spare most first (then as given),
 * and what to suggest: the first that can spare any, and as many as the place needs or the other
 * can spare, whichever is fewer. No place can spare any: no place, and what the place needs.
 */
export function suggestMove<P extends { placeId: string; stock: PlaceStock }>(
  to: PlaceStock,
  others: readonly P[],
): { sources: P[]; from: string | null; quantity: number } {
  const sources = others
    .filter((p) => canGive(p.stock) > 0)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => spare(b.p.stock) - spare(a.p.stock) || a.i - b.i)
    .map(({ p }) => p);
  const best = sources[0];
  const need = needs(to);
  if (!best || spare(best.stock) === 0) return { sources, from: null, quantity: Math.max(1, need) };
  return {
    sources,
    from: best.placeId,
    quantity: Math.max(1, Math.min(need, spare(best.stock))),
  };
}
