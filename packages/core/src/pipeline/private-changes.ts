// What the pipeline does with a change to a private record (ADR 2030): it commits, and its audit
// row says that a record of that object changed and whose call it was, and nothing else hears of
// it. No automation event, live topic, embedding, journey signal, tally, value mark or timeline
// post, and no field's name or value in the audit row, whose readers (audit.ts) leave it out.
import { type RawBuilder, type SqlBool, sql } from "kysely";
import { getObject, listObjects } from "../fields/index.ts";
import type { RecordChange } from "../operation.ts";
import { isPrivateRecord, keepsPrivate } from "../visibility/index.ts";

/** The one key a private record's audited diff has. */
const PRIVATE_DIFF_KEY = "$private";

/** The diff an audit row keeps of a change to a private record. */
export const PRIVATE_DIFF = { [PRIVATE_DIFF_KEY]: { before: null, after: null } } as const;

/** Whether `change` is to a private record, by what it held before or holds after. */
export function isPrivateChange(change: RecordChange): boolean {
  const object = getObject(change.object);
  return isPrivateRecord(object, change.before) || isPrivateRecord(object, change.after);
}

/** A predicate no private record's audited change (aliased `alias`) meets. */
export function notPrivateChange(alias: string): RawBuilder<SqlBool> {
  return sql<SqlBool>`${sql.ref(`${alias}.diff`)} -> ${sql.lit(PRIVATE_DIFF_KEY)} IS NULL`;
}

/**
 * Input keys an audit row never keeps of a write naming an object that keeps records private:
 * its values, whichever record it is, so a refused write's words are in no row either.
 */
export function privateInputKeys(input: unknown): string[] {
  const name = (input as { object?: unknown } | null)?.object;
  const object = typeof name === "string" ? getObject(name) : undefined;
  return object && keepsPrivate(object) ? ["values", "records"] : [];
}

/** Whether any installed object keeps records private: nothing to leave out otherwise. */
export function anyPrivate(): boolean {
  return listObjects().some(keepsPrivate);
}
