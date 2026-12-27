// The pipeline's audit rows (pipeline.ts): what is redacted, the row and its change chunks, and
// the hourly count of reads.

import type { CrmDb } from "@composable-os/db";
import { type Compilable, type CompiledQuery, sql } from "kysely";
import type { OperationError, SerializedOperationError } from "../errors.ts";
import type { GateDecision } from "../gate.ts";
import { errorForLog } from "../log.ts";
import type { AnyOperation, RecordChange } from "../operation.ts";
import { type Actor, originSchema } from "../principals.ts";
import { restrictedInputKeys } from "../records/restricted.ts";
import type { InvocationContext } from "./context.ts";
import { privateInputKeys, saidInputKeys } from "./private-changes.ts";

export type AuditOutcome = "ok" | "forbidden" | "denied" | "review" | "error";

const SECRET_KEY = /pass(word)?|secret|token|api[-_]?key|authori[sz]ation|cookie/i;
const REDACTED = "[redacted]";

/** Deep-copies `value` with secret-looking keys (and `extra` keys) replaced by "[redacted]". */
export function redactInput(value: unknown, extra: readonly string[] = []): unknown {
  if (Array.isArray(value)) return value.map((item) => redactInput(item, extra));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, v]) => [
        key,
        SECRET_KEY.test(key) || extra.includes(key) ? REDACTED : redactInput(v, extra),
      ]),
    );
  }
  return value;
}

/** Two read-audit summaries as one: lists under the same key are joined, without repeats. */
export function mergeReadAudit(
  into: Record<string, unknown> | null,
  summary: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...into };
  for (const [key, value] of Object.entries(summary)) {
    const before = out[key];
    out[key] =
      Array.isArray(before) && Array.isArray(value) ? [...new Set([...before, ...value])] : value;
  }
  return out;
}

/**
 * The input keys an audit row leaves out: the operation's own `redact` and `auditRedact`, and the
 * restricted fields of the object it names (ADR 0811), so no row holds an author's restricted
 * words, even a refused write's.
 */
export function auditRedactions(op: AnyOperation, input: unknown): readonly string[] {
  const extra = [
    ...(op.auditRedact ?? []),
    ...restrictedInputKeys(input),
    // A private record's words (ADR 2030).
    ...privateInputKeys(input),
    // What was said in a chat (ADR 2190).
    ...saidInputKeys(input),
  ];
  return extra.length ? [...(op.redact ?? []), ...extra] : (op.redact ?? []);
}

/**
 * Reads by humans are not audited; every write, refusal and non-human call is. A non-human read
 * that succeeds is counted in core_audit_read_counts instead of getting its own row (ADR 0090);
 * one that fails or is refused still gets a full audit row.
 */
export function isAudited(op: AnyOperation, actor: Actor): boolean {
  return op.risk !== "read" || actor !== "human" || op.auditReads === true;
}

/** The UTC hour a read is counted in: 'YYYY-MM-DDTHH:00:00.000Z'. */
export function readCountHour(at: string): string {
  return `${at.slice(0, 13)}:00:00.000Z`;
}

/** Who, within the actor, a read is counted against: the connected app, extension or automation. */
function readCaller(ctx: InvocationContext): string {
  const o = ctx.origin;
  return o.sessionId ?? o.extensionId ?? ctx.extension?.id ?? o.automationId ?? o.clientId ?? "";
}

/**
 * A read count's later `last_at`, the row's or the new one: SQLite's scalar `max`, Postgres's
 * `greatest` (Postgres has no scalar `max`).
 */
export function laterOf() {
  return sql<string>`greatest(core_audit_read_counts.last_at, excluded.last_at)`;
}

/** Counts one successful non-human read (an upsert of one row). Never throws. */
export async function countRead(
  op: AnyOperation,
  ctx: InvocationContext,
  at: string,
  simulated: boolean,
): Promise<void> {
  const save = ctx.db.unit
    ? async (statements: Compilable[]) => ctx.db.unit?.apart(statements)
    : (statements: Compilable[]) => ctx.db.batch(statements);
  try {
    await save([
      ctx.db.query
        .insertInto("core_audit_read_counts")
        .values({
          hour: readCountHour(at),
          actor: ctx.actor,
          user_id: ctx.user.id,
          caller: readCaller(ctx),
          operation: op.name,
          count: 1,
          simulated: simulated ? 1 : 0,
          first_at: at,
          last_at: at,
        })
        .onConflict((oc) =>
          oc.columns(["hour", "actor", "user_id", "caller", "operation"]).doUpdateSet((eb) => ({
            count: eb("core_audit_read_counts.count", "+", 1),
            simulated: eb("core_audit_read_counts.simulated", "+", eb.ref("excluded.simulated")),
            last_at: laterOf(),
          })),
        ),
    ]);
  } catch (error) {
    console.error("failed to count read", op.name, errorForLog(error));
  }
}

export function defaultSummary(output: unknown, changes: RecordChange[]): unknown {
  if (changes.length) {
    return {
      count: changes.length,
      // A shift's warnings are recorded with its write (stage 45, ADR 0622).
      records: changes.slice(0, 50).map(({ object, id, action, warnings }) => ({
        object,
        id,
        action,
        ...(warnings?.length
          ? { warnings: warnings.map(({ code, account }) => ({ code, account })) }
          : {}),
      })),
    };
  }
  if (output && typeof output === "object") {
    const o = output as Record<string, unknown>;
    if (typeof o.id === "string") return { id: o.id };
    if (Array.isArray(o.items)) return { count: o.items.length };
  }
  return null;
}

interface AuditRow {
  id: string;
  op: AnyOperation;
  ctx: InvocationContext;
  input: unknown;
  at: string;
  gate: GateDecision;
  outcome: AuditOutcome;
  result?: unknown;
  error?: OperationError;
  pendingActionId?: string | null;
}

/**
 * A refusal as its audit row keeps it. Some refusals are for the caller alone (why someone is on
 * hold): such an error says in `details.logged` the message and the details its row holds, in place
 * of both. The row holds what is named there and nothing else, so what an error gains later stays
 * out until it is named. It is in the details, not the class, so it holds when the refusal passes
 * through a pack's tool.
 */
export function errorForAudit(error: OperationError): SerializedOperationError {
  const kept = error.toJSON();
  const details = asDetails(kept.details);
  const own = loggedOf(details);
  if (own) return { code: kept.code, ...own };
  // A tool's error holds the refusal it met in its own details.
  const met = loggedOf(asDetails(details?.details));
  return met
    ? { code: kept.code, message: met.message, details: { ...details, details: met.details } }
    : kept;
}

/** What an error with these details has its audit row hold (`errorForAudit`). */
export interface LoggedRefusal {
  message: string;
  details: Record<string, unknown>;
}

function loggedOf(details: Record<string, unknown> | undefined): LoggedRefusal | null {
  const logged = asDetails(details?.logged);
  return typeof logged?.message === "string"
    ? { message: logged.message, details: asDetails(logged.details) ?? {} }
    : null;
}

const asDetails = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

export function auditInsert(db: CrmDb, row: AuditRow): Compilable {
  return db.query.insertInto("core_audit").values({
    id: row.id,
    at: row.at,
    operation: row.op.name,
    risk: row.op.risk,
    actor: row.ctx.actor,
    user_id: row.ctx.user.id,
    origin: JSON.stringify(originSchema.parse(row.ctx.origin)),
    input: JSON.stringify(redactInput(row.input, auditRedactions(row.op, row.input)) ?? null),
    result:
      row.result === undefined
        ? null
        : JSON.stringify(
            row.op.redactResult ? redactInput(row.result, row.op.redactResult) : row.result,
          ),
    gate_decision: row.gate,
    outcome: row.outcome,
    error: row.error ? JSON.stringify(errorForAudit(row.error)) : null,
    pending_action_id: row.pendingActionId ?? null,
  });
}

/** Bytes of JSON per audit-changes statement; one bound value is kept under 2 MB. */
const CHANGES_CHUNK_BYTES = 500_000;

/**
 * core_audit_changes rows as few statements as possible: each inserts a chunk from one JSON
 * parameter via json_each, so bulk operations touching thousands of records stay within the
 * statements-per-invocation and bound-parameter limits. Rows keep their order.
 */
export function auditChangeInserts(
  db: CrmDb,
  auditId: string,
  at: string,
  rows: { o: string; r: string; a: string; d: string }[],
): (Compilable | CompiledQuery)[] {
  const statements: (Compilable | CompiledQuery)[] = [];
  let chunk: typeof rows = [];
  let bytes = 0;
  const flush = () => {
    if (!chunk.length) return;
    const json = JSON.stringify(chunk);
    statements.push(
      sql`
        INSERT INTO core_audit_changes (audit_id, object_type, record_id, action, diff, at)
        SELECT ${auditId}, j.value ->> 'o', j.value ->> 'r', j.value ->> 'a',
          CAST(j.value ->> 'd' AS jsonb), CAST(${at} AS timestamptz)
        FROM jsonb_array_elements(CAST(${json} AS jsonb)) WITH ORDINALITY AS j(value, n)
        ORDER BY j.n
      `.compile(db.query),
    );
    chunk = [];
    bytes = 0;
    return;
  };
  for (const row of rows) {
    const size = row.d.length + row.r.length + 64;
    if (bytes + size > CHANGES_CHUNK_BYTES) flush();
    chunk.push(row);
    bytes += size;
  }
  flush();
  return statements;
}

/** Writes a standalone audit row (refusals and failures). Never throws. Not in test mode. */
export async function auditAlone(row: AuditRow): Promise<void> {
  if (row.ctx.simulate) return;
  try {
    const statement = auditInsert(row.ctx.db, row);
    // In an open unit it waits for the unit's end, so it is kept when the unit is undone (ADR 2601).
    if (row.ctx.db.unit) row.ctx.db.unit.apart([statement]);
    else await row.ctx.db.batch([statement]);
  } catch (error) {
    console.error("failed to write audit row", row.op.name, errorForLog(error));
  }
}
