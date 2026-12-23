// `quoted` (stage 104 step 18, ADR 1850): what a customer accepting a quote changes on the record
// the quote is about (a job). In the acceptance's own batch, as the host: the record's accepted
// fact, and the lines the quote carried approved, so that they can be invoiced (`billable`). The
// customer's acceptance is never refused for it: a record that is gone, or already accepted
// another way, is left as it is, and a line the quote does not carry stays where it was. Where the
// office changes the record or a line at the same moment, the acceptance reads again and goes
// through on what is there (`readAgain` on quote.accept).
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { ConflictError, NotFoundError } from "../errors.ts";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { fromRow, loadRecord, type RecordOutput, updateRecord } from "../operations/record.ts";
import { hostView } from "../orders/moves.ts";
import { currencyDecimals } from "../orders/settings.ts";
import { viewColumnOf } from "../records/columns.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { type BillableObject, billablesOf } from "./billable.ts";
import type { LineRow, QuoteRow } from "./drafts.ts";
import { unitPriceFromNet } from "./tax.ts";

// biome-ignore lint/suspicious/noExplicitAny: registry-driven views, not keys of the typed schema.
type AnyDb = Kysely<any>;

/** The most lines of one record read to find those the quote carried. */
const LINES_READ = 500;

const words = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, 500).trim() : "");

const columnOf = (object: ObjectDefinition, name: string): string | null => {
  const field = object.fields.find((f) => f.name === name);
  return field ? (viewColumnOf(field) ?? null) : null;
};

/**
 * Whether `record` says what `line` of `quote` says: its words, how many, and the price of one.
 * A line with money off never does: the record holds the full price, and would be billed at it.
 */
function says(
  object: BillableObject,
  record: RecordOutput,
  quote: QuoteRow,
  line: LineRow,
): boolean {
  if (line.discount_kind !== null) return false;
  const def = object.billable;
  const price = record.values[def.unitPrice];
  const quantity = record.values[def.quantity];
  if (typeof price !== "number" || typeof quantity !== "number") return false;
  const net = Math.round(price * 10 ** currencyDecimals(quote.currency));
  return (
    words(record.values[def.description]) === words(line.description) &&
    Math.round(quantity * 1000) === line.quantity_milli &&
    unitPriceFromNet(net, line.tax_rate, quote.tax_mode) === line.unit_price
  );
}

/** The record's lines in `states`, oldest first. */
async function linesIn(
  db: Kysely<CoreDatabase>,
  object: BillableObject,
  parentId: string,
  states: readonly string[],
): Promise<RecordOutput[]> {
  const of = columnOf(object, object.billable.of);
  const state = object.states ? columnOf(object, object.states.field) : null;
  if (!of || !state) return [];
  const rows = (await (db as AnyDb)
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where(of, "=", parentId)
    .where(state, "in", states)
    .orderBy("created_at")
    .orderBy("id")
    .limit(LINES_READ)
    .execute()) as Record<string, unknown>[];
  return rows.map((row) => fromRow(object, row));
}

/**
 * Fails the batch (`moved_meanwhile`) when the record was accepted another way between this read
 * and the commit: an acceptance the office took on the phone is never written over.
 */
function stillOpen(ctx: HandlerContext, object: ObjectDefinition, id: string, field: string): void {
  const table = objectTableOf(object.name);
  const column = fieldStorage(object.name, field)?.column;
  if (!table || !column) return;
  ctx.write(
    sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1 WHERE EXISTS (SELECT 1 FROM ${sql.table(table)} WHERE id = ${id} AND ${sql.ref(column)} IS NOT NULL)`.compile(
      ctx.db,
    ),
  );
}

/**
 * `write`, on a record read a moment before. Where the office has since moved it or put it in the
 * Trash, a `moved_meanwhile` conflict: the acceptance reads again, as when that is found at the
 * commit.
 */
async function unlessMoved(write: Promise<unknown>): Promise<void> {
  try {
    await write;
  } catch (error) {
    const left =
      error instanceof ConflictError &&
      (error.details as { reason?: unknown } | undefined)?.reason === "not_in_position";
    if (left || error instanceof NotFoundError) {
      throw new ConflictError("The record was changed while the quote was being accepted", {
        reason: "moved_meanwhile",
      });
    }
    throw error;
  }
}

/** Queues what accepting `quote` changes on the record it is about, in the acceptance's batch. */
export async function acceptOnRecord(
  ctx: HandlerContext,
  quote: QuoteRow,
  lines: readonly LineRow[],
): Promise<void> {
  const object = quote.about_object ? getObject(quote.about_object) : undefined;
  const def = object?.quoted;
  if (!object || !def || !quote.about_id) return;
  const record = await loadRecord(orgReader(ctx.db), object, quote.about_id);
  if (!record || (record.values[def.acceptedAt] ?? null) !== null) return;
  // The customer holds a link and reads no job: the host reads and writes it for them.
  const host = hostView(ctx);
  stillOpen(ctx, object, record.id, def.acceptedAt);
  await unlessMoved(
    updateRecord(
      host,
      object,
      record.id,
      {
        [def.acceptedAt]: ctx.now,
        ...(def.acceptedBy ? { [def.acceptedBy.field]: def.acceptedBy.value } : {}),
        ...(def.acceptedHow ? { [def.acceptedHow]: `Quote ${quote.number ?? ""}`.trim() } : {}),
      },
      { by: "host" },
    ),
  );

  const from = def.lines;
  const line = from && billablesOf(object.name).find((o) => o.name === from.object);
  if (!from || !line?.states) return;
  const { field } = line.states;
  const approved = line.billable.claimable;
  const found = (await linesIn(ctx.db, line, record.id, [from.from, approved])).filter(
    (each) => !from.only || each.values[from.only.field] === from.only.value,
  );
  // Each line of the quote approves one line at most, so two alike are both needed on it. One
  // approved already was quoted too, and takes its line of the quote first.
  const left = [...lines];
  const carried = (each: RecordOutput) => {
    const at = left.findIndex((l) => says(line, each, quote, l));
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  };
  for (const each of found) if (each.values[field] === approved) carried(each);
  for (const each of found) {
    if (each.values[field] !== from.from || !carried(each)) continue;
    await unlessMoved(
      updateRecord(host, line, each.id, { [field]: approved }, { by: "host", from: from.from }),
    );
  }
}
