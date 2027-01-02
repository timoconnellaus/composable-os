// What a member holds, asked again when what they pay for changes. A pause, a cancel or a payment
// is the payment provider's to say, and the membership follows its answer a moment later: read
// once with the subscription, the page would go on saying "Paused" of one they have come back to.

/** The part of React it runs on. */
interface ReactEffect {
  useEffect(effect: () => (() => void) | undefined, deps: readonly unknown[]): void;
}

/** How long after a change the holdings are asked again: at once, then once it has settled. */
const AGAIN_MS = [0, 2_000, 6_000];

/** Reads them again after something was done here: at once, then once it has settled. */
export function rereadSoon(...reads: readonly { refetch?: () => unknown }[]): void {
  for (const ms of AGAIN_MS) {
    setTimeout(() => {
      for (const read of reads) void read.refetch?.();
    }, ms);
  }
}

/** Asks for the holdings again each time a subscription's state or its last day changes. */
export function useHoldingsFollow(
  { useEffect }: ReactEffect,
  mine: { refetch?: () => unknown },
  subs: readonly { id: string; state: string; cancelAt: string | null }[] | undefined,
): void {
  const states = subs?.map((sub) => `${sub.id}:${sub.state}:${sub.cancelAt ?? ""}`).join(" ");
  // Asked again when the states change, not when the query's object does.
  useEffect(() => {
    if (!states) return;
    const timers = AGAIN_MS.map((ms) => setTimeout(() => void mine.refetch?.(), ms));
    return () => timers.forEach(clearTimeout);
  }, [states]);
}
