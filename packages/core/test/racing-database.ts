// A race landed where it would land, on either run (stage 67 step 5): a handle over the run's
// database that runs a write of the test's just before the call's first batch commits, or just
// after a read of the call's whose SQL matches. A test of a guard proves with it that a batch
// planned from a stale read is refused. It wraps the handle, not D1's binding, so the Postgres run
// has it too.
import type { CrmDb } from "@composable-os/db";
import type {
  KyselyPlugin,
  PluginTransformQueryArgs,
  PluginTransformResultArgs,
  QueryId,
  QueryResult,
  RootOperationNode,
  UnknownRow,
} from "kysely";

export interface Race {
  /** Runs once, before the first batch the call commits. */
  beforeBatch?: () => Promise<unknown>;
  /**
   * Runs once, after the first read whose SQL (and bound values) `matches`, before the call sees
   * its rows.
   */
  afterRead?: {
    matches: (sql: string, parameters: readonly unknown[]) => boolean;
    run: () => Promise<unknown>;
  };
}

export interface RacingDatabase {
  /** The handle to give the call: `context(user, { db: racing.db })`. */
  readonly db: CrmDb;
  /** Whether the race ran (a test asserts it, so a changed path cannot skip it unseen). */
  readonly fired: boolean;
}

/** `db` (the test file's handle, `./helpers.ts`) with `race` landed in it. */
export function racingDatabase(db: CrmDb, race: Race): RacingDatabase {
  let fired = false;
  let batched = false;
  let read = false;
  const nodes = new WeakMap<QueryId, RootOperationNode>();
  const executor = db.query.getExecutor();
  const plugin: KyselyPlugin = {
    transformQuery({ node, queryId }: PluginTransformQueryArgs): RootOperationNode {
      if (race.afterRead && !read) nodes.set(queryId, node);
      return node;
    },
    async transformResult({
      result,
      queryId,
    }: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
      const node = nodes.get(queryId);
      if (!race.afterRead || read || !node) return result;
      const compiled = executor.compileQuery(node, queryId);
      if (node.kind !== "SelectQueryNode" && node.kind !== "RawNode") return result;
      if (!race.afterRead.matches(compiled.sql, compiled.parameters)) return result;
      read = true;
      fired = true;
      await race.afterRead.run();
      return result;
    },
  };
  const query = race.afterRead ? db.query.withPlugin(plugin) : db.query;
  const handle: CrmDb = {
    query,
    async batch(statements) {
      if (race.beforeBatch && !batched) {
        batched = true;
        fired = true;
        await race.beforeBatch();
      }
      return db.batch(statements);
    },
    ...(db.size ? { size: () => (db.size as () => Promise<number | null>)() } : {}),
    ...(db.readOnly ? { readOnly: () => (db.readOnly as () => CrmDb)() } : {}),
  };
  return {
    db: handle,
    get fired() {
      return fired;
    },
  };
}
