// A live staff screen's refetches (stage 74 step 3, src/lib/live.ts): at most one a second per
// query, after a short random delay; none while the tab is hidden, and one when it is shown again.
import { describe, expect, it } from "vitest";
import { LIVE_JITTER_MS, LIVE_REFETCH_MS, liveRefetcher } from "../src/lib/live.ts";

/** A clock and timers the test moves by hand. */
function clock() {
  let now = 0;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let next = 1;
  return {
    now: () => now,
    setTimeout: (fn: () => void, ms: number) => {
      const id = next++;
      timers.push({ at: now + ms, fn, id });
      return id;
    },
    clearTimeout: (id: unknown) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
    advance(ms: number) {
      const until = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const due = timers[0];
        if (!due || due.at > until) break;
        timers.shift();
        now = due.at;
        due.fn();
      }
      now = until;
    },
  };
}

describe("a live screen's refetches (stage 74)", () => {
  it("fifty changes in a second are at most one read in that second", () => {
    const time = clock();
    let reads = 0;
    const refetcher = liveRefetcher(() => reads++, {
      ...time,
      random: () => 0.5,
      hidden: () => false,
    });
    for (let i = 0; i < 50; i++) {
      refetcher.changed();
      time.advance(20);
    }
    // 50 × 20 ms = one second: the first read after the jitter, the next a second after it.
    expect(reads).toBeLessThanOrEqual(1);
    time.advance(LIVE_REFETCH_MS + LIVE_JITTER_MS);
    expect(reads).toBe(2);
    time.advance(5_000);
    expect(reads).toBe(2);
  });

  it("waits a short random time before reading", () => {
    const time = clock();
    let reads = 0;
    const refetcher = liveRefetcher(() => reads++, {
      ...time,
      random: () => 0.8,
      hidden: () => false,
    });
    refetcher.changed();
    time.advance(0.8 * LIVE_JITTER_MS - 1);
    expect(reads).toBe(0);
    time.advance(2);
    expect(reads).toBe(1);
  });

  it("a hidden tab reads nothing, and once when it is shown again", () => {
    const time = clock();
    let reads = 0;
    let hidden = true;
    const refetcher = liveRefetcher(() => reads++, {
      ...time,
      random: () => 0,
      hidden: () => hidden,
    });
    refetcher.changed();
    refetcher.changed();
    time.advance(5_000);
    expect(reads).toBe(0);
    hidden = false;
    refetcher.shown();
    time.advance(10);
    expect(reads).toBe(1);
    // Shown again with nothing changed meanwhile: no read.
    refetcher.shown();
    time.advance(5_000);
    expect(reads).toBe(1);
  });
});
