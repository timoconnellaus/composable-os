// A test run's connections to the local Postgres, taken again when the connect itself fails
// (stage 67 step 10). In Node a test file keeps one pool (postgres-schema.ts), and the files run
// side by side, each with its own. In workerd each unit of work opens a connection of its own
// (hyperdriveConnection): a deployment's Hyperdrive answers that connect from its pool and queues
// it when the pool is busy, but a test run's binding reaches Postgres directly. Either way a run
// can ask for more connections than the server keeps (`sorry, too many clients already`), and a
// connect under that churn can be dropped before the server answers (`Connection terminated
// unexpectedly`). Only the connect is taken again:
// nothing of the unit has been sent, so trying again never runs a statement twice. A failure once
// connected, or a refusal with any other SQLSTATE, is the unit's, as before.
import type { PoolClient } from "pg";
import type { PostgresConnection } from "../src/postgres.ts";

/** SQLSTATEs a connect is refused with while the server is busy: too many clients, starting up. */
const BUSY = new Set(["53300", "57P03"]);

/** How many times a connect is tried before its failure is the unit's. */
const TRIES = 12;

function busy(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string")
    return BUSY.has(code) || /^E(CONNRESET|CONNREFUSED|PIPE)$/.test(code);
  return (
    error instanceof Error &&
    /Connection terminated|connection attempt failed|connection timeout|ECONNRESET/i.test(
      error.message,
    )
  );
}

/** `connection`, its connect tried again (backing off, up to about 6 s) while the server is busy. */
export function retryingConnect(connection: PostgresConnection): PostgresConnection {
  return {
    async connect(): Promise<PoolClient> {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await connection.connect();
        } catch (error) {
          if (attempt >= TRIES || !busy(error)) throw error;
          const wait = Math.min(1_000, 20 * 2 ** attempt) * (0.5 + Math.random());
          await new Promise((resolve) => setTimeout(resolve, wait));
        }
      }
    },
  };
}
