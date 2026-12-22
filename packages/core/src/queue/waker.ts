// What wakes a client's work in the worker (stage 68 step 5): a notice (a commit that enqueued
// jobs), a timer for work due within the minute (a retry's delay, a sleep, a wake-up), and the
// minute tick, which is the floor. `wake(client)` runs `runDue` for the client, one run at a time
// per client: a wake during a run runs it once more after, and a run that left work (its budget
// spent) runs again. After a run, a timer is set for the client's earliest due job if it is within
// the next minute; later ones wait for the tick. `stop()` takes no more work, clears the timers
// and waits for the runs in flight (SIGTERM; a job cut off is claimed again once its claim lapses).
import type { RunDueResult } from "./jobs.ts";

export interface WakerOptions {
  /** Runs one client's due jobs. */
  run(clientId: string): Promise<RunDueResult>;
  /** Timers are set for work due within this long (default a minute: the tick takes the rest). */
  horizonMs?: number;
  /** The clock (tests). */
  now?: () => number;
  /** A run that threw. */
  onError?: (clientId: string, error: unknown) => void;
}

export interface Waker {
  /** Runs the client's due jobs now, or once more after the run in flight. */
  wake(clientId: string): void;
  /** Resolves when no run is in flight or queued (tests). */
  idle(): Promise<void>;
  /** Takes no more work, clears the timers and waits for the runs in flight. */
  stop(): Promise<void>;
}

export function createWaker(options: WakerOptions): Waker {
  const horizon = options.horizonMs ?? 60_000;
  const clock = options.now ?? Date.now;
  const running = new Map<string, Promise<void>>();
  const again = new Set<string>();
  const timers = new Map<string, { at: number; timer: ReturnType<typeof setTimeout> }>();
  let stopped = false;

  const setTimer = (clientId: string, nextDueAt: string | null) => {
    if (stopped || nextDueAt === null) return;
    const at = Date.parse(nextDueAt);
    const wait = Math.max(0, at - clock());
    if (wait > horizon) return;
    const current = timers.get(clientId);
    if (current && current.at <= at) return;
    if (current) clearTimeout(current.timer);
    const timer = setTimeout(() => {
      timers.delete(clientId);
      wake(clientId);
    }, wait);
    timers.set(clientId, { at, timer });
  };

  const loop = async (clientId: string) => {
    for (;;) {
      again.delete(clientId);
      let result: RunDueResult | undefined;
      try {
        result = await options.run(clientId);
      } catch (error) {
        options.onError?.(clientId, error);
      }
      if (stopped) return;
      if (again.has(clientId) || result?.more) continue;
      if (result) setTimer(clientId, result.nextDueAt);
      return;
    }
  };

  function wake(clientId: string) {
    if (stopped) return;
    if (running.has(clientId)) {
      again.add(clientId);
      return;
    }
    const run = loop(clientId).finally(() => running.delete(clientId));
    running.set(clientId, run);
  }

  return {
    wake,
    async idle() {
      while (running.size > 0) await Promise.all(running.values());
    },
    async stop() {
      stopped = true;
      for (const { timer } of timers.values()) clearTimeout(timer);
      timers.clear();
      await Promise.all(running.values());
    },
  };
}
