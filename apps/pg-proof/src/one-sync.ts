// An experiment for the handle, not used by it: a whole unit of work as ONE extended-protocol
// message group (Parse, Bind, Describe, Execute for each statement, then a single Sync), sent as a
// pg "submittable". pg's own pipeline mode sends a Sync after every statement; Hyperdrive was seen
// to forward those groups to the database one at a time, so a unit cost one database round trip
// per statement. With one Sync the database runs the group as one implicit transaction (unless it
// holds its own BEGIN), and it is one message group for Hyperdrive to forward.
import type pg from "pg";

export interface UnitStatement {
  sql: string;
  parameters: readonly (string | number | boolean | null)[];
}

export interface UnitResult {
  command: string;
  rows: (string | null)[][];
}

/** What pg's Connection offers a submittable (pg-protocol's writer); @types/pg does not declare it. */
interface Writer {
  parse(query: { text: string; name?: string; types?: number[] }): void;
  bind(config: { portal?: string; statement?: string; values?: unknown[] }): void;
  describe(msg: { type: "P" | "S"; name?: string }): void;
  execute(config: { portal?: string; rows?: number }): void;
  sync(): void;
}

class OneSync {
  callback: ((error: Error | undefined, results: UnitResult[]) => void) | undefined;
  readonly #statements: readonly UnitStatement[];
  readonly #results: UnitResult[] = [];
  #rows: (string | null)[][] | null = null;
  #error: Error | undefined;

  constructor(statements: readonly UnitStatement[]) {
    this.#statements = statements;
  }

  submit(connection: Writer) {
    for (const statement of this.#statements) {
      connection.parse({ text: statement.sql, types: [] });
      connection.bind({
        values: statement.parameters.map((v) => (v === null ? null : String(v))),
      });
      connection.describe({ type: "P" });
      connection.execute({ rows: 0 });
    }
    connection.sync();
  }
  handleRowDescription() {
    this.#rows = [];
  }
  handleDataRow(msg: { fields: (string | null)[] }) {
    this.#rows?.push(msg.fields);
  }
  handleCommandComplete(msg: { text: string }) {
    this.#results.push({ command: msg.text, rows: this.#rows ?? [] });
    this.#rows = null;
  }
  handleEmptyQuery() {}
  handlePortalSuspended() {}
  handleError(error: Error) {
    // pg drops the active query on an error message, so the ReadyForQuery that follows the Sync
    // goes to the client, not here (the client waits for it before it sends anything else).
    // Refused before anything was sent, the same (pg refuses a submittable on a pipelined client).
    this.#error ??= error;
    this.callback?.(error, []);
    this.callback = undefined;
  }
  handleReadyForQuery() {
    this.callback?.(this.#error, this.#results);
  }
}

/**
 * Runs the statements as one message group with one Sync; the client's transaction status after.
 * The client must not be in pg's pipeline mode, which refuses submittables.
 */
export function oneSync(
  client: pg.PoolClient | pg.Client,
  statements: readonly UnitStatement[],
): Promise<{ results: UnitResult[]; txStatus: string | null }> {
  return new Promise((resolve, reject) => {
    const unit = new OneSync(statements);
    const timer = setTimeout(() => reject(new Error("no ReadyForQuery within 5 s")), 5000);
    unit.callback = (error, results) => {
      clearTimeout(timer);
      const txStatus = (client as unknown as { _txStatus?: string })._txStatus ?? null;
      if (error) reject(Object.assign(error, { txStatus }));
      else resolve({ results, txStatus });
    };
    // A submittable: pg calls its submit() with the connection and its handlers with the replies.
    (client as unknown as { query(submittable: OneSync): void }).query(unit);
  });
}
