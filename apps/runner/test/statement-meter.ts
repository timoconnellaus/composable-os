// Counts what a path costs (docs/cloudflare-costs.md): the statements it sends, each with its SQL
// and parameters, through the handle handed to the path. It is the shared meter's
// (@composable-os/db/testing/database-meter) over the test file's schema, whose handle is `env.DB`.
// Postgres reports no rows read or written per statement, so a cost is a count of statements.
import type { CrmDb } from "@composable-os/db";
import { meterDatabase } from "./database.ts";

export interface MeteredStatement {
  sql: string;
  params: unknown[];
}

export interface StatementMeter {
  /** The handle to hand to the path: every statement through it is counted. */
  db: CrmDb;
  /** Zeroes the counts before the call being measured. */
  reset(): void;
  readonly statements: readonly MeteredStatement[];
}

export function meterStatements(): StatementMeter {
  const meter = meterDatabase();
  return {
    db: meter.db,
    reset: () => meter.reset(),
    get statements() {
      return meter.log.map(({ sql, params }) => ({ sql, params: [...params] }));
    },
  };
}
