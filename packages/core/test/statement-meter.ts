// What a call runs: every statement's bound variables. The local runtime enforces neither D1's
// 1,000 statements per invocation nor, for every statement shape, its 100 bound variables per
// statement, so a test that must stay inside them counts them through this handle.
//
// Stage 67 step 5: a view of the run's own meter (`meterDatabase`, ./database-meter.ts), so a test
// that uses it runs on D1 and on Postgres alike. New tests use `meterDatabase()` itself.
import type { CrmDb } from "@composable-os/db";
import { meterDatabase } from "./database.ts";

export interface StatementMeter {
  /** The database to hand to `context(…, { db })`: every statement through it is counted. */
  db: CrmDb;
  /** Bound variables of each statement run since the last reset, in order. */
  readonly bound: readonly number[];
  reset(): void;
}

export function meterStatements(): StatementMeter {
  const meter = meterDatabase();
  return {
    db: meter.db,
    get bound() {
      return meter.bound;
    },
    reset: () => meter.reset(),
  };
}
