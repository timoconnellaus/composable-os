// An open unit (ADR 2601): one transaction held open while several operations run, each through
// the same handle, so they are kept together or not at all. Every other write is a batch sent whole
// (ADR 0014); this is the one place a transaction waits for code between statements, so it is short
// by rule and the server holds it to that too.
//
// - It takes the client's lock first, as every batch does. Nothing else writes for the client while
//   it is open, and every read in it sees the last write before it and the unit's own.
// - The server ends it when the code stops sending statements (`idle_in_transaction_session_timeout`)
//   or one takes too long (`statement_timeout`), so a process that hangs does not keep the lock.
// - Any statement that fails undoes it at once: Postgres refuses the rest of a failed transaction,
//   and the lock is not kept while the code finds out.
import { Kysely } from "kysely";
import type { PoolClient, QueryResult } from "pg";
import { type CrmDb, databaseOf, reaches } from "./handle.ts";
import {
  asSent,
  compile,
  connectionFailure,
  EXTENSIONS_SCHEMA,
  type HandleUnits,
  LOCK,
  OneSyncUnit,
  type Outcome,
  PostgresUnitDialect,
  postgresPlaceOf,
  SETTINGS,
  type Statement,
  toDatabaseError,
} from "./postgres.ts";
import type { CoreDatabase } from "./schema.ts";

/** A call through the handle of a unit that has already been kept or undone. */
export class UnitEndedError extends Error {
  override name = "UnitEndedError";
  constructor(why: string) {
    super(`This unit has ended (${why}); nothing more can be read or saved in it`);
  }
}

export interface OpenUnit {
  /** The handle every operation of the unit is given. It has no `readOnly` and runs no query SQL. */
  readonly db: CrmDb;
  /** Why the unit was undone, once a statement of it failed. */
  readonly failure: unknown;
  /** Keeps everything, or throws and keeps nothing. */
  keep(): Promise<void>;
  /** Undoes everything. Does nothing once the unit has ended. */
  undo(why: string): Promise<void>;
}

/**
 * Opens a unit on `handle`'s database. `limitMs` is how long the server lets a statement run (the
 * wait for the client's lock included) and the unit sit idle between two. `log` hears of what fails
 * after the unit has ended, which changes nothing about how it ended.
 */
export async function openUnit(
  handle: CrmDb,
  limitMs: number,
  log: (what: string, error: unknown) => void,
): Promise<OpenUnit> {
  const place = postgresPlaceOf(handle);
  if (!place) throw new Error("A unit opens on a client's own Postgres handle only");
  const { connection, schema } = place;
  let client: PoolClient;
  try {
    client = await connection.connect();
  } catch (error) {
    throw connectionFailure(error);
  }

  let ended: string | null = null;
  let failure: unknown;
  let broken: Error | undefined;
  let current: OneSyncUnit | undefined;
  const onError = (error: Error) => {
    broken ??= error;
  };
  const onEnd = () => {
    broken ??= new Error("Connection terminated unexpectedly");
    current?.ended();
  };
  client.on("error", onError);
  client.on("end", onEnd);
  const release = () => {
    client.off("error", onError);
    client.off("end", onEnd);
    client.release(broken);
  };

  // One group at a time: `current` is the one an ended connection fails.
  let last: Promise<unknown> = Promise.resolve();
  const send = (statements: readonly Statement[]): Promise<Outcome> => {
    const sent = statements.map(asSent);
    const next = last.then(
      () =>
        new Promise<Outcome>((settle) => {
          if (broken) {
            settle({ error: broken, status: null, atServer: false, discard: true });
            return;
          }
          current = new OneSyncUnit(sent, client, settle);
          (client as unknown as { query(submittable: OneSyncUnit): void }).query(current);
        }),
    );
    last = next;
    return next;
  };

  /** Ends the transaction as undone and gives the connection back. */
  const drop = async (why: string): Promise<void> => {
    ended = why;
    const outcome = await send([{ sql: "ROLLBACK", parameters: [] }]);
    // A connection that did not come back idle is closed, which undoes what it held.
    if ("error" in outcome || outcome.status !== "I") {
      broken ??= "error" in outcome ? outcome.error : new Error("the unit did not roll back");
    }
    release();
  };

  const run = async (statements: readonly Statement[]): Promise<QueryResult[]> => {
    if (ended) throw new UnitEndedError(ended);
    const outcome = await send(statements);
    if (!("error" in outcome) && !outcome.refused && outcome.status === "T") return outcome.results;
    const raw =
      "error" in outcome
        ? outcome.atServer
          ? outcome.error
          : connectionFailure(outcome.error)
        : (outcome.refused ?? new Error("a statement ended the unit's transaction"));
    // The first failure ends the unit; one that was already on its way is told so.
    if (ended) throw new UnitEndedError(ended);
    failure = raw;
    await drop("a statement in it failed");
    // Read once the connection is back: a unique failure's columns are looked up on one.
    failure = await toDatabaseError(raw, connection, schema);
    throw failure;
  };

  const limit = String(Math.max(1, Math.ceil(limitMs)));
  await run([
    { sql: "BEGIN ISOLATION LEVEL READ COMMITTED", parameters: [] },
    {
      sql: "SELECT set_config('statement_timeout', $1, true), set_config('idle_in_transaction_session_timeout', $1, true)",
      parameters: [limit],
    },
  ]);
  // A group of its own, so the limit is in force while it waits.
  await run([
    { sql: LOCK, parameters: [schema] },
    { sql: SETTINGS, parameters: [`"${schema}", ${EXTENSIONS_SCHEMA}`] },
  ]);

  const units: HandleUnits = {
    read: async (statement) => (await run([statement]))[0] as QueryResult,
    write: run,
  };
  const apart: Parameters<CrmDb["batch"]>[0][number][] = [];
  let flushed = false;
  const kept: (() => void)[] = [];
  const database = databaseOf(handle);
  const db: CrmDb = reaches(
    {
      query: reaches(
        new Kysely<CoreDatabase>({ dialect: new PostgresUnitDialect(units, false) }),
        database,
      ),
      async batch(statements) {
        if (statements.length) await run(statements.map(compile));
      },
      unit: {
        apart: (statements) => {
          apart.push(...statements);
          // Handed over by a call still running when the unit ended: there is no end to wait for.
          if (flushed) void writeApart();
        },
        kept: (fn) => {
          kept.push(fn);
        },
      },
    },
    database,
  );

  /** What was handed over for the end, on the client's own handle now that the lock is free. */
  const writeApart = async () => {
    flushed = true;
    if (!apart.length) return;
    try {
      await handle.batch(apart.splice(0));
    } catch (error) {
      log("a unit's audit rows were not written", error);
    }
  };

  return {
    db,
    get failure() {
      return failure;
    },
    async keep() {
      if (ended) {
        await writeApart();
        throw failure ?? new UnitEndedError(ended);
      }
      ended = "it was saved";
      const outcome = await send([{ sql: "COMMIT", parameters: [] }]);
      const failed =
        "error" in outcome
          ? outcome.error
          : outcome.status !== "I" || outcome.results[0]?.command !== "COMMIT"
            ? new Error("the unit was not saved")
            : null;
      const atServer = "error" in outcome && outcome.atServer;
      if (failed && !atServer) broken ??= failed;
      release();
      if (failed) {
        ended = "it could not be saved";
        failure = atServer
          ? await toDatabaseError(failed, connection, schema)
          : connectionFailure(failed);
        await writeApart();
        throw failure;
      }
      await writeApart();
      for (const fn of kept) {
        try {
          fn();
        } catch (error) {
          log("a unit's after-save step failed", error);
        }
      }
    },
    async undo(why) {
      if (!ended) await drop(why);
      await writeApart();
    },
  };
}
