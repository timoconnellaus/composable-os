// The database the three sign-ins are given (stage 67 step 10): the client's handle, a CrmDb.
// better-auth gets its Kysely adapter over the handle's own Kysely, so every statement it runs is
// one unit of the client's schema (packages/db/src/postgres.ts), with no transaction of its own (the handle
// refuses interactive ones, ADR 0014).
import type { CrmDb } from "@composable-os/db";
import type { BetterAuthOptions as LibraryOptions } from "better-auth";

/** What a sign-in is given: the client's handle. */
export type AuthDatabase = CrmDb;

/** The handle a sign-in reads and writes through. */
export function authHandle(db: AuthDatabase): CrmDb {
  return db;
}

type KyselyPlugin = Parameters<CrmDb["query"]["withPlugin"]>[0];
type ResultArgs = Parameters<NonNullable<KyselyPlugin["transformResult"]>>[0];

/**
 * The columns better-auth's models (staff, customer and practitioner) keep as dates. Postgres's
 * handle returns a `timestamptz` as an ISO string (stage 67, "What the handle gives the code"),
 * and better-auth's adapter on Postgres expects a Date back for each, so these are made Dates.
 */
const DATE_COLUMNS = [
  "created_at",
  "updated_at",
  "expires_at",
  "access_token_expires_at",
  "refresh_token_expires_at",
] as const;
const DATE_COLUMN_SET = new Set<string>(DATE_COLUMNS);

/** A column of one of better-auth's dates: itself, or as a join selects it (`_joined_<model>_<column>`). */
function isDateColumn(name: string): boolean {
  if (DATE_COLUMN_SET.has(name)) return true;
  return name.startsWith("_joined_") && DATE_COLUMNS.some((column) => name.endsWith(`_${column}`));
}

function withDates(row: Record<string, unknown>): Record<string, unknown> {
  let out = row;
  for (const [name, value] of Object.entries(row)) {
    if (typeof value !== "string" || !isDateColumn(name)) continue;
    if (out === row) out = { ...row };
    out[name] = new Date(value);
  }
  return out;
}

/** Better-auth's date columns read back as Dates. */
export const authDatesPlugin: KyselyPlugin = {
  transformQuery: (args) => args.node,
  transformResult: async (args: ResultArgs) => ({
    ...args.result,
    rows: args.result.rows.map((row) => withDates(row as Record<string, unknown>)),
  }),
};

/**
 * better-auth's `database` for a handle: the Kysely adapter over the handle's Kysely (dates read
 * back as Dates), with no transactions.
 */
export function betterAuthDatabase(db: CrmDb): NonNullable<LibraryOptions["database"]> {
  return { db: db.query.withPlugin(authDatesPlugin), type: "postgres", transaction: false };
}
