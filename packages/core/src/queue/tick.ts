// The minute tick (stage 68 step 5): the floor under the notices. Each minute, for each client
// served, it fires the schedules due and runs the client's due jobs. A paused, moving or behind
// client is not served (the caller's list, from the registry, leaves it out): its work waits in its
// schema and runs at the first tick after it is served again. A client whose schedules or jobs fail
// delays no other: each client runs apart, and one's failure is reported, not thrown.
import type { CrmDb } from "@composable-os/db";
import { type JobKind, type RunBudget, type RunDueResult, runDue } from "./jobs.ts";
import { type FireResult, fireSchedules, type Schedule } from "./schedules.ts";

/** A client the worker serves this minute. */
export interface ServedClient<C = unknown> {
  id: string;
  db: CrmDb;
  /** What its schedules' handlers are given. */
  context: C;
}

export interface TickOptions<C> {
  clients: readonly ServedClient<C>[];
  schedules: readonly Schedule<C>[];
  /** The kinds each client's due jobs are handed to (with `runJobs` left out). */
  kinds?: readonly JobKind<never>[];
  /**
   * Runs a client's due jobs in place of `runDue` over `kinds`: the worker hands them to its waker,
   * which runs one client at a time.
   */
  runJobs?: (client: ServedClient<C>) => Promise<RunDueResult | undefined>;
  at: Date;
  /** Each client's `runDue` budget. */
  budget?: RunBudget;
  /** Clients run at once. */
  concurrency?: number;
  claimMs?: number;
}

export interface ClientTick {
  id: string;
  schedules?: FireResult;
  jobs?: RunDueResult;
  /** What failed for this client (its database, say); the other clients ran. */
  error?: unknown;
}

/** One minute's tick over `clients`. */
export async function minuteTick<C>(options: TickOptions<C>): Promise<ClientTick[]> {
  const results: ClientTick[] = [];
  const queue = [...options.clients];
  const one = async (client: ServedClient<C>): Promise<ClientTick> => {
    const tick: ClientTick = { id: client.id };
    try {
      tick.schedules = await fireSchedules(
        client.db,
        options.schedules,
        options.at,
        client.context,
      );
      tick.jobs = options.runJobs
        ? await options.runJobs(client)
        : await runDue({
            db: client.db,
            kinds: options.kinds ?? [],
            budget: options.budget,
            claimMs: options.claimMs,
          });
    } catch (error) {
      tick.error = error;
      console.error(`queue: the tick failed for client ${client.id}`, error);
    }
    return tick;
  };
  const lanes = Array.from({ length: Math.max(1, options.concurrency ?? 4) }, async () => {
    for (let client = queue.shift(); client; client = queue.shift()) {
      results.push(await one(client));
    }
  });
  await Promise.all(lanes);
  return results;
}
