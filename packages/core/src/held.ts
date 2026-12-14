// What a Node process holds (stage 68 step 7): work a request or a job started and did not wait
// for (`waitUntil`), and the requests in flight. On SIGTERM the process stops taking work, waits
// for what it holds for up to the grace (30 s), then exits; a job cut off is claimed again once
// its claim lapses (stage 68 step 5's queue).

export interface Held {
  /** Keeps `work` alive past its request: shutdown waits for it. A failure is logged. */
  waitUntil(work: unknown): void;
  /** Runs `run` as held work, e.g. one request. */
  hold<T>(run: () => Promise<T>): Promise<T>;
  /** How many are held now. */
  readonly size: number;
  /**
   * Waits for everything held now and everything it starts, up to `graceMs`. True when all of it
   * settled; false when the grace ran out first.
   */
  drain(graceMs: number): Promise<boolean>;
}

/** A process's held work. */
export function createHeld(log: (message: string, error: unknown) => void = logFailure): Held {
  const pending = new Set<Promise<unknown>>();
  const track = (work: Promise<unknown>) => {
    const settled = work.then(
      () => {},
      (error: unknown) => log("held work failed", error),
    );
    pending.add(settled);
    void settled.finally(() => pending.delete(settled));
  };
  return {
    waitUntil(work) {
      if (work && typeof (work as Promise<unknown>).then === "function") {
        track(Promise.resolve(work as Promise<unknown>));
      }
    },
    hold(run) {
      const work = run();
      track(work);
      return work;
    },
    get size() {
      return pending.size;
    },
    async drain(graceMs) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), graceMs);
      });
      const all = (async () => {
        // What settles may have started more: wait until nothing is left.
        while (pending.size) await Promise.all([...pending]);
        return true as const;
      })();
      try {
        return await Promise.race([all, timeout]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

function logFailure(message: string, error: unknown): void {
  console.error(`cos-host: ${message}:`, error);
}

/**
 * The process's own held work, for what is handed no context of its own: work an operation, the
 * assistant or an extension's model call starts and does not wait for, and the `waitUntil` of the
 * `cloudflare:workers` stand-in (apps/app/src/node/workers-shim.ts) for the parts stages 69 to 74
 * replace. The Node host's shutdown drains it (apps/app/src/node/host.ts).
 */
let process_: Held | null = null;

export function processHeld(): Held {
  process_ ??= createHeld();
  return process_;
}
