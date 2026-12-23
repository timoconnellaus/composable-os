// `quoted` (stage 104 step 18, ADR 1850): what a customer accepting a quote changes on the record
// the quote is about (a job). In the acceptance's own batch, as the host: the record's accepted
// fact, and the lines the quote carried approved, so that they can be invoiced (`billable`). The
// customer's acceptance is never refused for it: a record that is gone, or already accepted
// another way, is left as it is, and a line the quote does not carry stays where it was.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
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

/** Whether `record` says what `line` of `quote` says: its words, how many, and the price of one. */
function says(
  object: BillableObject,
  record: RecordOutput,
  quote: QuoteRow,
  line: LineRow,
): boolean {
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

/** The record's lines still in `from`, oldest first. */
async function waiting(
  db: Kysely<CoreDatabase>,
  object: BillableObject,
  parentId: string,
  from: string,
): Promise<RecordOutput[]> {
  const of = columnOf(object, object.billable.of);
  const state = object.states ? columnOf(object, object.states.field) : null;
  if (!of || !state) return [];
  const rows = (await (db as AnyDb)
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where(of, "=", parentId)
    .where(state, "=", from)
    .orderBy("created_at")
    .orderBy("id")
    .limit(LINES_READ)
    .execute()) as Record<string, unknown>[];
  return rows.map((row) => fromRow(object, row));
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
  await updateRecord(
    host,
    object,
    record.id,
    {
      [def.acceptedAt]: ctx.now,
      ...(def.acceptedBy ? { [def.acceptedBy.field]: def.acceptedBy.value } : {}),
      ...(def.acceptedHow ? { [def.acceptedHow]: `Quote ${quote.number ?? ""}`.trim() } : {}),
    },
    { by: "host" },
  );

  const from = def.lines;
  const line = from && billablesOf(object.name).find((o) => o.name === from.object);
  if (!from || !line?.states) return;
  // Each line of the quote approves one line at most, so two alike are both needed on it.
  const left = [...lines];
  for (const each of await waiting(ctx.db, line, record.id, from.from)) {
    if (from.only && each.values[from.only.field] !== from.only.value) continue;
    const at = left.findIndex((l) => says(line, each, quote, l));
    if (at < 0) continue;
    left.splice(at, 1);
    await updateRecord(
      host,
      line,
      each.id,
      { [line.states.field]: line.billable.claimable },
      { by: "host" },
    );
  }
}
