// Triggers the reconciler builds on extension tables (stage 67 step 7), written once for SQLite or
// Postgres: a SQLite trigger is `CREATE TRIGGER … BEGIN … END`; a Postgres one is a PL/pgSQL
// function and a trigger that runs it, both under the trigger's name, as the baseline's ported
// triggers are (packages/db/postgres/triggers/). A step that refuses (`raise`) is SQLite's
// `SELECT RAISE(ABORT, 'code') [FROM …] WHERE …` and Postgres's `IF … THEN RAISE EXCEPTION 'code'`,
// so the error decoder reads the same rule code from both. At the switch the SQLite form goes.
import { fitName, ident } from "./naming.ts";

/** One step of a trigger's body: a statement, or a refusal with the rule code it raises. */
export type TriggerStep =
  | string
  | { raise: string; from?: string | undefined; where?: string | undefined };

export interface TriggerSpec {
  /** The name, before it is fitted to the database's identifiers. */
  name: string;
  timing: "BEFORE" | "AFTER";
  event: "INSERT" | "UPDATE" | "DELETE";
  /** `UPDATE OF` these columns (already identifiers). */
  of?: readonly string[] | undefined;
  table: string;
  /** A condition on `OLD` and `NEW` the trigger runs only when. */
  when?: string | undefined;
  steps: readonly TriggerStep[];
}

/** The longest name Postgres keeps (NAMEDATALEN - 1); a longer one would be cut silently. */
export const POSTGRES_NAME_MAX = 63;

/**
 * A name as the database keeps it: SQLite's `fitName` (121 characters); on Postgres a name past
 * 63 bytes is cut and ended with eight hex digits of a hash of the whole name (FNV-1a), so two long
 * names that share a start stay two, and a name is the same every time it is made.
 */
export function databaseName(name: string, pg: boolean): string {
  const fitted = fitName(name);
  if (!pg || fitted.length <= POSTGRES_NAME_MAX) return ident(fitted);
  let hash = 0x811c9dc5;
  for (let i = 0; i < fitted.length; i += 1) {
    hash ^= fitted.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ident(`${fitted.slice(0, POSTGRES_NAME_MAX - 9)}_${hash.toString(16).padStart(8, "0")}`);
}

function sqliteStep(step: TriggerStep): string {
  if (typeof step === "string") return `${step};`;
  return `SELECT RAISE(ABORT, '${step.raise}')${step.from ? ` FROM ${step.from}` : ""}${step.where ? ` WHERE ${step.where}` : ""};`;
}

function postgresStep(step: TriggerStep): string {
  if (typeof step === "string") return `${step};`;
  const raise = `RAISE EXCEPTION '${step.raise}';`;
  if (!step.from && !step.where) return raise;
  const where = step.where ? ` WHERE ${step.where}` : "";
  const test = step.from ? `EXISTS (SELECT 1 FROM ${step.from}${where})` : `(${step.where})`;
  return `IF ${test} THEN ${raise} END IF;`;
}

/**
 * The statements that make a trigger: one on SQLite; on Postgres its function, then the trigger
 * (`FOR EACH ROW`, as every SQLite trigger is). A `BEFORE` trigger lets the row through as it is.
 * A Postgres trigger's `WHEN` reads no subquery, so there the condition opens the function's body.
 */
export function createTrigger(spec: TriggerSpec, pg: boolean): string[] {
  const name = databaseName(spec.name, pg);
  const table = ident(spec.table);
  const event = `${spec.event}${spec.of?.length ? ` OF ${spec.of.join(", ")}` : ""}`;
  if (!pg) {
    return [
      `CREATE TRIGGER ${name} ${spec.timing} ${event} ON ${table}${spec.when ? ` WHEN ${spec.when}` : ""} BEGIN ${spec.steps.map(sqliteStep).join(" ")} END`,
    ];
  }
  const back = spec.timing === "AFTER" ? "NULL" : spec.event === "DELETE" ? "OLD" : "NEW";
  const body = spec.steps.map(postgresStep).join(" ");
  const guarded = spec.when ? `IF (${spec.when}) THEN ${body} END IF;` : body;
  return [
    `CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${guarded} RETURN ${back}; END $$`,
    `CREATE TRIGGER ${name} ${spec.timing} ${event} ON ${table} FOR EACH ROW EXECUTE FUNCTION ${name}()`,
  ];
}

/**
 * The statement that drops a trigger, safe when it does not exist: on Postgres its function, with
 * the trigger that runs it (`CASCADE`), so the table need not be named or still be there.
 */
export function dropTrigger(name: string, pg: boolean): string {
  const fitted = databaseName(name, pg);
  return pg ? `DROP FUNCTION IF EXISTS ${fitted}() CASCADE` : `DROP TRIGGER IF EXISTS ${fitted}`;
}

/** `a` and `b` differ, nulls compared as values: SQLite's `IS NOT`, Postgres's `IS DISTINCT FROM`. */
export const differs = (a: string, b: string, pg: boolean) =>
  pg ? `${a} IS DISTINCT FROM ${b}` : `${a} IS NOT ${b}`;

/** An instant column's whole unix seconds (null when SQLite cannot read the text). */
export const unixSeconds = (expr: string, pg: boolean) =>
  pg
    ? `CAST(floor(extract(epoch FROM ${expr})) AS bigint)`
    : `CAST(strftime('%s', ${expr}) AS INTEGER)`;

/** The database's clock, whole unix seconds. */
export const nowSeconds = (pg: boolean) =>
  pg
    ? "CAST(floor(extract(epoch FROM now())) AS bigint)"
    : "CAST(strftime('%s', 'now') AS INTEGER)";
