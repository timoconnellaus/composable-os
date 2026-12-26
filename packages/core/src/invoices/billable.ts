// `billable` (stage 39 step 8, ADR 0757): the host's side of the seam between a pack's lines (a
// job's) and stage 35's invoices. Neither writes the other's records: the invoice operations read a
// billable record, write an invoice line from it and claim the record, and move the record, as the
// host, as the invoice is issued, voided or credited. The pack never writes an invoice, and the
// invoice code never writes a line's words or numbers.
//
//   - taken: a record in the declared `claimable` state, allowed by `takes`, priced, and held by
//     no other invoice is put on a draft. Its claim (core_billable_claim, migration 1070) is
//     written in the draft's batch, with the invoice line, and the record's `invoice` field set to
//     the draft; the primary key refuses a second claim, so two drafts never hold one record;
//   - given back from a draft: removing the line, or deleting the draft, deletes the claim and
//     clears the field in that batch;
//   - billed: issuing the invoice moves each claimed record to `billed` and sets what it belongs
//     to's `invoicedAt` when it is empty;
//   - released: a void, a credit note crediting the whole line, or one leaving the invoice
//     credited in full deletes the claim and moves the record back to `claimable`; once no live
//     issued invoice holds any of its records, `invoicedAt` is cleared and the office is told (its
//     stage is not moved back);
//   - held: while a record is on an invoice, no write moves it out of `claimable` but the host's
//     move to `billed` (`on_invoice`, naming the invoice).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { BillableDefinition, ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";
import { fromRow, loadRecord, type RecordOutput, updateRecord } from "../operations/record.ts";
import { currencyDecimals } from "../orders/settings.ts";
import { viewColumnOf } from "../records/columns.ts";
import { onEveryRecordMove } from "../records/move-hooks.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import {
  DOCUMENT_MAX_LINES,
  type DocumentRow,
  type InvoiceRow,
  KIND_TABLES,
  LINE_MAX_QUANTITY,
  LINE_MAX_UNIT_PRICE,
  type LineRow,
  priced,
} from "./drafts.ts";
import type { InvoiceSettings, TaxRate } from "./settings.ts";
import { unitPriceFromNet } from "./tax.ts";

/** An object that declares `billable`, as the registry knows it. */
export type BillableObject = ObjectDefinition & { billable: BillableDefinition };

/** A billable record, read org-wide by the host. */
export interface BillableRecord {
  object: BillableObject;
  record: RecordOutput;
}

/** A claim, with the invoice holding it. */
export interface Claim {
  object: string;
  record_id: string;
  invoice_id: string;
  invoice_line_id: string;
  of_object: string;
  of_id: string;
  invoice_state: string;
  invoice_number: string | null;
}

// biome-ignore lint/suspicious/noExplicitAny: registry-driven views, not keys of the typed schema.
type AnyDb = Kysely<any>;

const isBillable = (object: ObjectDefinition | undefined): object is BillableObject =>
  Boolean(object?.billable);

/** The objects whose records are billable lines of `ofObject`'s records (a job's lines). */
export function billablesOf(ofObject: string): BillableObject[] {
  return listObjects().filter(
    (o): o is BillableObject => isBillable(o) && o.billable.ofObject === ofObject,
  );
}

/** The billable object `name`, or a refusal naming it. */
export function requireBillable(name: string): BillableObject {
  const object = getObject(name);
  if (!isBillable(object)) {
    throw new ValidationError(`${name} is not something an invoice takes lines from`, {
      field: "billable",
      rule: "not_billable",
    });
  }
  return object;
}

/**
 * The caller holds the object's declared permission (who sees prices): an admin, or one an admin
 * granted it (ADR 0625). It is a restricted permission (the contract requires it), so the
 * caller's role alone never holds it.
 */
export function requireBillablePermission(ctx: HandlerContext, def: BillableDefinition): void {
  if (ctx.user.role === "admin" || (ctx.permissionGrants ?? []).includes(def.permission)) return;
  throw new ForbiddenError(
    `Putting these lines on an invoice needs ${def.permission}, which admins hold and an admin may grant`,
    { permission: def.permission, restricted: true, rule: "billable_permission" },
  );
}

const column = (object: ObjectDefinition, name: string): string => {
  const field = object.fields.find((f) => f.name === name);
  const col = field ? viewColumnOf(field) : null;
  if (!col) throw new ValidationError(`${object.name}.${name} cannot be read`);
  return col;
};

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

// --- Claims -------------------------------------------------------------------------------------

function claimQuery(db: Kysely<CoreDatabase>) {
  return db
    .selectFrom("core_billable_claim as c")
    .innerJoin("core_invoice as i", "i.id", "c.invoice_id")
    .select([
      "c.object",
      "c.record_id",
      "c.invoice_id",
      "c.invoice_line_id",
      "c.of_object",
      "c.of_id",
      "i.state as invoice_state",
      "i.number as invoice_number",
    ]);
}

/** The claims on records `ids` of `object`, by record id. */
export async function claimsOn(
  db: Kysely<CoreDatabase>,
  object: string,
  ids: readonly string[],
): Promise<Map<string, Claim>> {
  const out = new Map<string, Claim>();
  for (let i = 0; i < ids.length; i += 90) {
    const rows = await claimQuery(db)
      .where("c.object", "=", object)
      .where("c.record_id", "in", ids.slice(i, i + 90))
      .execute();
    for (const row of rows) out.set(row.record_id, row as Claim);
  }
  return out;
}

/** The claims an invoice holds. */
export async function claimsOfInvoice(
  db: Kysely<CoreDatabase>,
  invoiceId: string,
): Promise<Claim[]> {
  return (await claimQuery(db).where("c.invoice_id", "=", invoiceId).execute()) as Claim[];
}

/** The claim made from invoice line `lineId`, or null. */
export async function claimOfLine(db: Kysely<CoreDatabase>, lineId: string): Promise<Claim | null> {
  return ((await claimQuery(db).where("c.invoice_line_id", "=", lineId).executeTakeFirst()) ??
    null) as Claim | null;
}

/** How an invoice holding a record is named to a person: its number, or "a draft invoice". */
export function invoiceName(claim: Pick<Claim, "invoice_number" | "invoice_state">): string {
  return claim.invoice_number && claim.invoice_state !== "draft"
    ? `invoice ${claim.invoice_number}`
    : "a draft invoice";
}

function claimedRefusal(record: BillableRecord, claim: Claim): ConflictError {
  return new ConflictError(
    `"${record.record.title ?? record.record.id}" is already on ${invoiceName(claim)}: take it off that one first`,
    {
      rule: "already_claimed",
      record: { object: record.object.name, id: record.record.id },
      invoiceId: claim.invoice_id,
      invoiceNumber: claim.invoice_number,
    },
  );
}

// --- Reading what may be taken -----------------------------------------------------------------

/** Whether `def.takes` lets `record` be taken, given what it belongs to. */
function takenByKind(
  object: BillableObject,
  record: RecordOutput,
  parent: RecordOutput | null,
): boolean {
  const takes = object.billable.takes;
  if (!takes) return true;
  const by = text(parent?.values[takes.by]);
  const kind = text(record.values[takes.field]);
  if (by === null || kind === null) return false;
  return (takes.when[by] ?? []).includes(kind);
}

/** Why `record` cannot be taken now, or null when it can (a claim is checked apart). */
function notClaimable(
  object: BillableObject,
  record: RecordOutput,
  parent: RecordOutput | null,
): string | null {
  const def = object.billable;
  const state = object.states ? text(record.values[object.states.field]) : null;
  if (state !== def.claimable) return `it is ${state ?? "not ready"}, not ${def.claimable}`;
  if (!parent) return "what it belongs to is gone";
  if (!takenByKind(object, record, parent)) return "it is not billed on this kind of job";
  return null;
}

function notClaimableRefusal(object: BillableObject, record: RecordOutput, why: string) {
  return new ConflictError(`"${record.title ?? record.id}" cannot be put on an invoice: ${why}`, {
    rule: "not_claimable",
    record: { object: object.name, id: record.id },
  });
}

/** The record `id` of billable `object`, read org-wide; not found when gone or in the Trash. */
export async function loadBillable(
  ctx: HandlerContext,
  object: BillableObject,
  id: string,
): Promise<BillableRecord> {
  const record = await loadRecord(orgReader(ctx.db), object, id);
  if (!record) throw new NotFoundError(object.name, id);
  return { object, record };
}

/** What `record` belongs to (a job), read org-wide; null when gone. */
async function parentOf(ctx: HandlerContext, record: BillableRecord): Promise<RecordOutput | null> {
  const parentId = text(record.record.values[record.object.billable.of]);
  const parent = getObject(record.object.billable.ofObject);
  if (!parentId || !parent) return null;
  return loadRecord(orgReader(ctx.db), parent, parentId);
}

/**
 * A record put on a draft one at a time (`invoice.addLine`'s billable source): claimable, allowed,
 * and on no invoice. Returns it with what it belongs to.
 */
export async function takeOne(
  ctx: HandlerContext,
  ref: { object: string; id: string },
): Promise<{ record: BillableRecord; parent: RecordOutput }> {
  const object = requireBillable(ref.object);
  requireBillablePermission(ctx, object.billable);
  const record = await loadBillable(ctx, object, ref.id);
  const parent = await parentOf(ctx, record);
  const why = notClaimable(object, record.record, parent);
  if (why || !parent) throw notClaimableRefusal(object, record.record, why ?? "");
  const claim = (await claimsOn(ctx.db, object.name, [record.record.id])).get(record.record.id);
  if (claim) throw claimedRefusal(record, claim);
  return { record, parent };
}

/**
 * Every record of `parent`'s billable lines that may be taken now (or those named by `ids`), in
 * the order they were made: claimable, allowed by `takes`, and on no invoice. A named record that
 * is not is refused, naming it.
 */
export async function takeAll(
  ctx: HandlerContext,
  parentObject: ObjectDefinition,
  parent: RecordOutput,
  ids: readonly string[] | undefined,
): Promise<BillableRecord[]> {
  const objects = billablesOf(parentObject.name);
  if (!objects.length) {
    throw new ValidationError(
      `An invoice takes no lines from ${parentObject.label ?? parentObject.name}`,
      {
        field: "about",
        rule: "not_billable",
      },
    );
  }
  for (const object of objects) requireBillablePermission(ctx, object.billable);
  const out: BillableRecord[] = [];
  const named = ids ? new Set(ids) : null;
  for (const object of objects) {
    const def = object.billable;
    const states = object.states;
    if (!states) continue;
    // One read of the parent's records in the claimable state (or the ones named), through the
    // seam org-wide: a record in the Trash is in no view.
    let query = (ctx.db as AnyDb)
      .selectFrom(visibleSource(orgReader(ctx.db), object))
      .selectAll()
      .where(column(object, def.of), "=", parent.id);
    if (named) query = query.where("id", "in", [...named]);
    else query = query.where(column(object, states.field), "=", def.claimable);
    const rows = (await query
      .orderBy("created_at")
      .orderBy("id")
      .limit(DOCUMENT_MAX_LINES + 1)
      .execute()) as Record<string, unknown>[];
    const records = rows.map((row) => fromRow(object, row));
    const claims = await claimsOn(
      ctx.db,
      object.name,
      records.map((r) => r.id),
    );
    for (const record of records) {
      const why = notClaimable(object, record, parent);
      const claim = claims.get(record.id);
      if (named) {
        if (why) throw notClaimableRefusal(object, record, why);
        if (claim) throw claimedRefusal({ object, record }, claim);
        named.delete(record.id);
      } else if (why || claim) {
        continue;
      }
      out.push({ object, record });
    }
  }
  // A named id that is none of the parent's lines.
  const missing = named ? [...named][0] : undefined;
  if (missing) throw new NotFoundError(objects[0]?.name ?? "line", missing);
  if (!out.length) {
    throw new ValidationError(`Nothing on "${parent.title ?? parent.id}" is ready to invoice`, {
      field: "lineIds",
      rule: "nothing_to_bill",
    });
  }
  return out;
}

/** Whom an invoice about `parent` bills: its organisation with its Person as contact, else the Person. */
export function billToOf(
  object: BillableObject,
  parent: RecordOutput,
): { personId: string; organisationId: string | null } {
  const def = object.billable;
  const personId = text(parent.values[def.billTo.person]);
  const organisationId = def.billTo.organisation
    ? text(parent.values[def.billTo.organisation])
    : null;
  if (!personId) {
    throw new ValidationError(
      `"${parent.title ?? parent.id}" has no customer to bill: give it one first`,
      { field: def.billTo.person, rule: "no_bill_to" },
    );
  }
  return { personId, organisationId };
}

// --- The invoice line --------------------------------------------------------------------------

/** The tax rate a record's tax code names, when it is a live rate of the business; else the default. */
function rateOf(settings: InvoiceSettings, code: string | null): TaxRate | null {
  const named = code ? settings.taxRates.find((r) => r.key === code && !r.retired) : undefined;
  if (named) return named;
  const fallback = settings.defaultTaxRate
    ? settings.taxRates.find((r) => r.key === settings.defaultTaxRate && !r.retired)
    : undefined;
  return fallback ?? null;
}

/** The invoice line written from `taken`, and its claim, at `position` on `doc`. */
export function lineFrom(
  ctx: HandlerContext,
  doc: DocumentRow,
  settings: InvoiceSettings,
  taken: BillableRecord,
  position: number,
): { line: LineRow; claim: NewClaim } {
  const { object, record } = taken;
  const def = object.billable;
  const name = record.title ?? record.id;
  const where = { object: object.name, id: record.id };
  const price = record.values[def.unitPrice];
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    throw new ValidationError(`"${name}" has no price: price it before invoicing it`, {
      field: def.unitPrice,
      rule: "not_priced",
      record: where,
    });
  }
  const unitNet = Math.round(price * 10 ** currencyDecimals(doc.currency));
  if (unitNet > LINE_MAX_UNIT_PRICE) {
    throw new ValidationError(`"${name}" costs more for one than an invoice line holds`, {
      field: def.unitPrice,
      rule: "price_too_high",
      record: where,
    });
  }
  const quantity = record.values[def.quantity];
  const milli = typeof quantity === "number" ? Math.round(quantity * 1000) : 0;
  if (milli < 1 || milli > LINE_MAX_QUANTITY * 1000) {
    throw new ValidationError(
      milli < 1
        ? `"${name}" has no quantity to bill`
        : `"${name}" is more than an invoice line holds (${LINE_MAX_QUANTITY})`,
      { field: def.quantity, rule: "quantity", record: where },
    );
  }
  const rate = rateOf(settings, def.taxCode ? text(record.values[def.taxCode]) : null);
  const unit = def.unit ? text(record.values[def.unit]) : null;
  const description = text(record.values[def.description]) ?? name;
  const line = priced(
    {
      id: newId(KIND_TABLES.invoice.lineId),
      document_id: doc.id,
      position,
      description: description.slice(0, 500),
      quantity_milli: milli,
      unit: unit ? unit.slice(0, 20) : null,
      unit_price: unitPriceFromNet(unitNet, rate?.rate ?? 0, doc.tax_mode),
      tax_key: rate?.key ?? null,
      tax_label: rate?.label ?? null,
      tax_rate: rate?.rate ?? 0,
      discount_kind: null,
      discount_value: null,
      discount_reason: null,
      // A typed line of the invoice, as the order sees it; its price before tax kept, so a
      // change between with and without tax prices it again from that (`repriced`).
      source: "custom",
      source_object: null,
      source_id: null,
      source_price: unitNet,
      source_category: null,
      deducts_invoice_id: null,
      created_at: ctx.now,
    },
    doc.tax_mode,
  );
  return {
    line,
    claim: {
      object: object.name,
      record_id: record.id,
      invoice_id: doc.id,
      invoice_line_id: line.id,
      of_object: def.ofObject,
      of_id: text(record.values[def.of]) ?? "",
      created_at: ctx.now,
      created_by: ctx.user.id,
    },
  };
}

export interface NewClaim {
  object: string;
  record_id: string;
  invoice_id: string;
  invoice_line_id: string;
  of_object: string;
  of_id: string;
  created_at: string;
  created_by: string;
}

/**
 * Queues the claims, after their lines (the trigger reads them on the draft): each record's
 * `invoice` set to the draft, as the host. The primary key refuses a record another draft took
 * meanwhile, and the whole batch with it.
 */
export async function writeClaims(ctx: HandlerContext, claims: readonly NewClaim[]): Promise<void> {
  if (!claims.length) return;
  ctx.write(...claims.map((c) => ctx.db.insertInto("core_billable_claim").values(c)));
  for (const claim of claims) {
    const object = requireBillable(claim.object);
    await updateRecord(
      ctx,
      object,
      claim.record_id,
      { [object.billable.invoice]: claim.invoice_id },
      { by: "host" },
    );
  }
}

/**
 * Gives back from a draft the records its lines `lineIds` were made from: the claims deleted (before
 * the lines: they name them) and each record's `invoice` cleared, as the host.
 */
export async function giveBack(
  ctx: HandlerContext,
  invoiceId: string,
  lineIds: readonly string[],
): Promise<void> {
  if (!lineIds.length) return;
  const wanted = new Set(lineIds);
  const claims = (await claimsOfInvoice(ctx.db, invoiceId)).filter((c) =>
    wanted.has(c.invoice_line_id),
  );
  await releaseClaims(ctx, claims, false);
}

/** Deletes `claims` and clears each record's `invoice`; `billed` ones move back to claimable. */
async function releaseClaims(
  ctx: HandlerContext,
  claims: readonly Claim[],
  fromBilled: boolean,
): Promise<void> {
  for (const claim of claims) {
    ctx.write(
      ctx.db
        .deleteFrom("core_billable_claim")
        .where("object", "=", claim.object)
        .where("record_id", "=", claim.record_id),
    );
    const object = getObject(claim.object);
    if (!isBillable(object)) continue;
    const def = object.billable;
    const record = await loadRecord(orgReader(ctx.db), object, claim.record_id);
    // A record in the Trash keeps its claim's end: nothing to move.
    if (!record) continue;
    const state = object.states ? text(record.values[object.states.field]) : null;
    const values: Record<string, unknown> = { [def.invoice]: null };
    if (fromBilled && object.states && state === def.billed) {
      values[object.states.field] = def.claimable;
    }
    await updateRecord(ctx, object, claim.record_id, values, { by: "host" });
  }
}

// --- Issue, void and credit ---------------------------------------------------------------------

/**
 * In `invoice.issue`'s batch: each record the invoice holds moves to `billed`, and what it
 * belongs to gets `invoicedAt` when it has none. A record no longer claimable (gone, or moved)
 * refuses the issue: the draft is changed first.
 */
export async function billOnIssue(ctx: HandlerContext, doc: InvoiceRow): Promise<void> {
  const claims = await claimsOfInvoice(ctx.db, doc.id);
  const parents = new Map<string, { object: BillableObject; id: string }>();
  for (const claim of claims) {
    const object = requireBillable(claim.object);
    const def = object.billable;
    const record = await loadRecord(orgReader(ctx.db), object, claim.record_id);
    const state = record && object.states ? text(record.values[object.states.field]) : null;
    if (!record || !object.states || state !== def.claimable) {
      throw new ConflictError(
        `A line on this invoice is no longer ready to bill (${record?.title ?? claim.record_id}): remove it from the draft`,
        { rule: "not_claimable", record: { object: claim.object, id: claim.record_id } },
      );
    }
    await updateRecord(
      ctx,
      object,
      claim.record_id,
      { [object.states.field]: def.billed },
      { by: "host" },
    );
    if (def.invoicedAt && claim.of_id) {
      parents.set(`${def.ofObject}\u0000${claim.of_id}`, { object, id: claim.of_id });
    }
  }
  for (const { object, id } of parents.values()) {
    const def = object.billable;
    const parentObject = getObject(def.ofObject);
    if (!parentObject || !def.invoicedAt) continue;
    const parent = await loadRecord(orgReader(ctx.db), parentObject, id);
    if (!parent || text(parent.values[def.invoicedAt]) !== null) continue;
    await updateRecord(ctx, parentObject, id, { [def.invoicedAt]: ctx.now }, { by: "host" });
  }
}

const LIVE_INVOICE: ReadonlySet<string> = new Set(["issued", "sent", "part_paid", "paid"]);

/**
 * In a credit note's batch (and a void's): the records it releases. `whole` (a void, or the
 * invoice credited in full) releases every record the invoice holds; otherwise those whose line
 * this and earlier credit notes credit in full (`creditedMilli`, by invoice line). Each released
 * record is unbilled again; what it belongs to loses `invoicedAt` once no live issued invoice
 * holds any of its records, and the office is told.
 */
export async function releaseOnCredit(
  ctx: HandlerContext,
  invoice: InvoiceRow,
  invoiceLines: readonly LineRow[],
  options: { whole: boolean; creditedMilli: ReadonlyMap<string, number> },
): Promise<void> {
  const claims = await claimsOfInvoice(ctx.db, invoice.id);
  if (!claims.length) return;
  const quantity = new Map(invoiceLines.map((l) => [l.id, l.quantity_milli]));
  const released = options.whole
    ? claims
    : claims.filter(
        (c) =>
          (options.creditedMilli.get(c.invoice_line_id) ?? 0) >=
          (quantity.get(c.invoice_line_id) ?? 1),
      );
  if (!released.length) return;
  await releaseClaims(ctx, released, true);

  // What they belong to: still invoiced while a live issued invoice holds any of its records.
  const gone = new Set(released.map((c) => `${c.object}\u0000${c.record_id}`));
  const parents = new Map<string, Claim>();
  for (const c of released) parents.set(`${c.of_object}\u0000${c.of_id}`, c);
  for (const claim of parents.values()) {
    const object = getObject(claim.object);
    const invoicedAt = isBillable(object) ? object.billable.invoicedAt : undefined;
    if (!invoicedAt) continue;
    const others = (await claimQuery(ctx.db)
      .where("c.of_object", "=", claim.of_object)
      .where("c.of_id", "=", claim.of_id)
      .execute()) as Claim[];
    const stillInvoiced = others.some(
      (o) =>
        !gone.has(`${o.object}\u0000${o.record_id}`) &&
        LIVE_INVOICE.has(o.invoice_state) &&
        !(o.invoice_id === invoice.id && options.whole),
    );
    if (stillInvoiced) continue;
    const parentObject = getObject(claim.of_object);
    if (!parentObject) continue;
    const parent = await loadRecord(orgReader(ctx.db), parentObject, claim.of_id);
    if (!parent || text(parent.values[invoicedAt]) === null) continue;
    await updateRecord(
      ctx,
      parentObject,
      parent.id,
      { [invoicedAt]: null },
      { by: "host", withdraws: [invoicedAt] },
    );
    // The office is told: its stage is not moved back by the host.
    const what = parent.title ?? parent.id;
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ userId: ctx.user.id }, { role: "admin" }],
        type: "system.message",
        title: `${what} is no longer invoiced`,
        body:
          `Invoice ${invoice.number ?? invoice.id} was ${options.whole ? "voided or credited in full" : "credited"}, ` +
          `so no invoice holds the lines of ${what} now: they show as unbilled again. Its stage ` +
          "was not moved back: move it if it should be, and bill the lines again or void them.",
        link: { kind: "record", object: parentObject.name, id: parent.id },
        source: { actor: ctx.actor, userId: ctx.user.id },
      },
      ctx.now,
    );
    ctx.write(...plan.statements);
  }
}

// --- A record on an invoice is held -------------------------------------------------------------

/**
 * While a record is on an invoice (draft or issued), no write moves it out of `claimable` but the
 * host's move to `billed` at issue: voiding or replacing a line on a draft invoice is refused,
 * naming the invoice, until it is taken off the draft or released.
 */
onEveryRecordMove(async (ctx, move) => {
  const object = move.object;
  if (!isBillable(object) || !object.states) return;
  const def = object.billable;
  const field = object.states.field;
  const before = text(move.before?.[field]);
  const after = text(move.after[field]);
  if (before !== def.claimable || after === def.claimable) return;
  if (after === def.billed && move.by === "host") return;
  const claim = (await claimsOn(ctx.db, object.name, [move.id])).get(move.id);
  if (!claim) return;
  throw new ConflictError(`This is on ${invoiceName(claim)}: take it off the invoice first`, {
    rule: "on_invoice",
    invoiceId: claim.invoice_id,
    invoiceNumber: claim.invoice_number,
    invoiceState: claim.invoice_state,
  });
});
