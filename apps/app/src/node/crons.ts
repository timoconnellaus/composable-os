// The `worker` role's clock until stage 68 step 8 (stage 68 step 7): the three cron triggers the
// Workers declared, fired at the start of each minute they match (UTC, the matcher of
// automations/cron.ts), through the same handlers the Workers' `scheduled` entries called. Step 8
// replaces them with the schedule list, fired once per client and minute through a firing row.

import { cronMatches, zonedTime } from "@composable-os/core/cron";

/** The Workers' cron triggers: the runner's minute tick and the app's two. */
export const CRONS = ["* * * * *", "*/10 * * * *", "17 3 * * *"] as const;
export type Cron = (typeof CRONS)[number];

/** Which crons fire at the minute `at` falls in. */
export function cronsDue(at: Date): Cron[] {
  const time = zonedTime(at, "UTC");
  return CRONS.filter((cron) => cronMatches(cron, time));
}

export interface Schedule {
  start(): void;
  stop(): void;
}

/**
 * Fires `run` for each cron due at the start of every minute, from the next one, until stopped.
 * A run that fails is logged; it does not stop the clock or the other crons.
 */
export function createSchedule(options: {
  run: (cron: Cron, at: Date) => Promise<unknown>;
  now?: () => number;
  log?: (message: string, error: unknown) => void;
}): Schedule {
  const now = options.now ?? Date.now;
  const log = options.log ?? ((message, error) => console.error(`cos-host: ${message}:`, error));
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = true;
  const next = () => {
    if (stopped) return;
    const at = now();
    const wait = 60_000 - (at % 60_000);
    timer = setTimeout(() => {
      const minute = new Date(Math.floor(now() / 60_000) * 60_000);
      for (const cron of cronsDue(minute)) {
        options.run(cron, minute).catch((error: unknown) => log(`cron ${cron} failed`, error));
      }
      next();
    }, wait);
    // The clock alone does not keep the process up.
    (timer as { unref?: () => void }).unref?.();
  };
  return {
    start() {
      if (!stopped) return;
      stopped = false;
      next();
    },
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
