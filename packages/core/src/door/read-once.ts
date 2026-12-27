// The database, each question asked of it once (stage 190, ADR 2501). A door's list asks "may they
// come in" at some thirty moments of the next three days, and nearly every read of it is the same
// at each of them: what they hold, what they signed, what they owe. Here the second time is the
// first's answer, so a person costs what one asking does and a little more.
//
// For one short piece of work that only reads: what is written meanwhile is not seen, and the next
// minute works out whoever it touched again.
import type { CoreDatabase } from "@composable-os/db";
import {
  type CompiledQuery,
  type DatabaseConnection,
  type Dialect,
  type Driver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type QueryResult,
} from "kysely";
import type { HandlerContext } from "../operation.ts";

type Row = Record<string, unknown>;

/** The same call, over a database that is asked each question once. */
export function readingOnce(ctx: HandlerContext): HandlerContext {
  const from = ctx.db;
  const asked = new Map<string, Promise<QueryResult<unknown>>>();
  const connection: DatabaseConnection = {
    async executeQuery<R>(query: CompiledQuery): Promise<QueryResult<R>> {
      const key = JSON.stringify([query.sql, query.parameters]);
      const answer = asked.get(key) ?? from.executeQuery(query);
      asked.set(key, answer);
      const result = (await answer) as QueryResult<Row>;
      // Each asker has rows of its own: one that fills a row in changes nobody else's.
      return { ...result, rows: result.rows.map((row) => ({ ...row })) } as QueryResult<R>;
    },
    // biome-ignore lint/correctness/useYield: nothing here is streamed; this always throws.
    async *streamQuery() {
      throw new Error("a database that is asked once does not stream");
    },
  };
  const refuse = async () => {
    throw new Error("a database that is asked once has no transactions");
  };
  const driver: Driver = {
    init: async () => {},
    acquireConnection: async () => connection,
    beginTransaction: refuse,
    commitTransaction: refuse,
    rollbackTransaction: refuse,
    releaseConnection: async () => {},
    destroy: async () => {},
  };
  const dialect: Dialect = {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => driver,
    createQueryCompiler: () => new PostgresQueryCompiler(),
    createIntrospector: (db) => new PostgresIntrospector(db),
  };
  return Object.create(ctx, {
    db: { value: new Kysely<CoreDatabase>({ dialect }) },
  }) as HandlerContext;
}
