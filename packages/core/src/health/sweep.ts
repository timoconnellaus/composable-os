// What the host's crons do for health forms (stage 177). Each reads once, cheaply, and runs an
// operation only when something is due.
import type { CrmDb } from "@composable-os/db";
import type { GateFloor } from "../gate.ts";
import { healthSweepDue } from "../operations/health.ts";
import { SYSTEM_USER } from "../users.ts";
import { healthPurgeDue } from "./people.ts";

interface CronOptions {
  floor?: GateFloor;
  clock?: () => Date;
}

const host = (db: CrmDb, { floor, clock }: CronOptions) => ({
  actor: "automation" as const,
  user: SYSTEM_USER,
  origin: { surface: "system" as const, automationId: "system.health" },
  db,
  ...(floor ? { floor } : {}),
  ...(clock ? { clock } : {}),
});

const nowOf = (options: CronOptions) => (options.clock?.() ?? new Date()).toISOString();

/** Each quarter of an hour: what has waited more than a day, and who is due a reminder. */
export async function runHealthSweep(
  db: CrmDb,
  options: CronOptions = {},
): Promise<{ told: number; reminded: number }> {
  if (!(await healthSweepDue(db.query, nowOf(options)))) return { told: 0, reminded: 0 };
  // Loaded lazily: invoke.ts imports every operation.
  const { invokeByName } = await import("../invoke.ts");
  return (await invokeByName("health.sweep", {}, host(db, options))) as {
    told: number;
    reminded: number;
  };
}

/** The daily step: what was kept after an erase and is past its date. */
export async function runHealthRetention(
  db: CrmDb,
  options: CronOptions & { maxRounds?: number } = {},
): Promise<{ purged: number }> {
  let purged = 0;
  for (let round = 0; round < (options.maxRounds ?? 10); round++) {
    if (!(await healthPurgeDue(db.query, nowOf(options), 1)).length) break;
    const { invokeByName } = await import("../invoke.ts");
    const done = (await invokeByName("health.purgeKept", {}, host(db, options))) as {
      purged: number;
      more: boolean;
    };
    purged += done.purged;
    if (!done.more) break;
  }
  return { purged };
}
