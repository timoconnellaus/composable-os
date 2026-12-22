// Documents for the books (stage 61 step 6, ADRs 0884 and 1660): each invoice, payment, credit note
// and refund as its own entry in the outbox, under its customer's contact (decision 3). Read from
// stage 35's document event log and never from invoices/ or orders/ code; nothing here writes an
// invoice, a payment or an order.
//
// - **Once.** Each event of the log is counted once (`core_accounting_item`, source
//   `invoice_event`, its seq), and each entry has a fixed reference, so a run that stops half way
//   queues nothing twice. The events still to queue are those with no item: there is no cursor
//   to fall behind or skip.
// - **In order.** An invoice waits for its contact, and a payment, a credit note's refund and a
//   reversal for their document (`dependsOn`); the runner sends each once the one before is in
//   the books, and holds it while that one is held.
// - **One contact for a customer.** A bill-to's contact has one reference
//   (`cos:contact:<person or organisation id>:1`), so twenty invoices for a new customer queue
//   one contact. Finding a contact the bookkeeper already has, and asking a person when the match
//   is unsure (decision 8), is not built yet: the stage's Status says so.
// - **Nothing before the start date** (decision 6): an invoice issued before it is not queued,
//   and neither are its payments or credit notes.
// - **A person's details apart.** The bill-to's name, email, tax number and address are kept in
//   the contact entry's `detail` alone, so an erase clears them there (step 9).
// - **A void is not sent from here.** It is asked for by a person and always reviewed (ADR 0881).
import type { CoreDatabase } from "@composable-os/db";
import { CompiledQuery, type Kysely } from "kysely";
import { localParts } from "../time/local.ts";
import { type MapRef, type QueuePostInput, queuePost } from "./outbox.ts";

type Db = Kysely<CoreDatabase>;

/** The most events of the log one run queues entries for. */
export const DOCUMENT_EVENTS_PER_RUN = 100;

/** The events an entry is built from; `sent`, `credited` (a credit note's `issued` says it) and `voided` are not. */
const HANDLED_EVENTS = [
  "issued",
  "payment_applied",
  "payment_reversed",
  "refund_confirmed",
  "paid_back",
] as const;

/**
 * The document events no entry is queued for yet, as a query to add the start date (and what to
 * select) to. The runner's "is there work" check and the builder read the same rows.
 */
export const UNCOUNTED_DOCUMENT_EVENTS = `SELECT 1 FROM core_invoice_event e
  JOIN core_invoice inv ON inv.id = e.invoice_id
  WHERE e.document_kind IN ('invoice', 'credit_note')
    AND e.event IN (${HANDLED_EVENTS.map((name) => `'${name}'`).join(", ")})
    AND (e.event = 'issued' OR e.amount > 0)
    AND NOT EXISTS (SELECT 1 FROM core_accounting_item i
      WHERE i.source_kind = 'invoice_event' AND i.source_id = CAST(e.seq AS text))`;

interface EventRow {
  seq: number | string;
  document_kind: "invoice" | "credit_note";
  document_id: string;
  invoice_id: string;
  event: (typeof HANDLED_EVENTS)[number];
  payment_id: string | null;
  method: string | null;
  amount: number | string | null;
  at: string | Date;
}

interface DocumentRow {
  id: string;
  number: string | null;
  person_id: string | null;
  organisation_id: string | null;
  bill_to_name: string | null;
  bill_to_address: string | null;
  bill_to_tax_number: string | null;
  bill_to_email: string | null;
  issued_on: string | Date | null;
  total: number | string;
}

interface LineRow {
  description: string;
  quantity_milli: number | string;
  unit_price: number | string;
  tax_key: string | null;
  line_net: number | string;
  line_tax: number | string;
  source?: string | null;
  source_category?: string | null;
}

export interface QueueDocumentsInput {
  db: Db;
  connectionId: string;
  /** Nothing issued before it is queued. */
  startDate: string;
  /** The organisation's zone: the day an event's moment falls on. */
  zone: string;
  now: string;
  limit?: number;
}

export interface QueueDocumentsResult {
  /** Events an entry was queued (or found queued) for. */
  queued: number;
  /** Events left for a later run: their document's entry is not queued yet. */
  waiting: number;
  /** Whether a full page was read, so more may be waiting. */
  more: boolean;
}

function dateOf(value: string | Date | null): string | null {
  if (value === null) return null;
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

function reference(kind: string, sourceId: string): string {
  return `cos:${kind}:${sourceId}:1`;
}

/** A line as the books take it; a deduction ("less deposit paid") takes its amount off. */
function documentLine(line: LineRow) {
  const sign = line.source === "deduction" ? -1 : 1;
  const net = sign * Number(line.line_net);
  const quantity = Number(line.quantity_milli) / 1000;
  const unitPrice = Number(line.unit_price);
  // A discounted or deducted line's net is not quantity × price: it goes as one of its net.
  const plain = sign === 1 && Math.round(quantity * unitPrice) === net;
  const account: MapRef = line.source_category
    ? { map: "category", key: line.source_category }
    : { map: "invoice_default" };
  return {
    text: line.description.slice(0, 500),
    account,
    taxRate: line.tax_key ? ({ map: "tax", key: line.tax_key } satisfies MapRef) : null,
    quantity: plain ? quantity : 1,
    unitPrice: plain ? unitPrice : net,
    net,
    tax: sign * Number(line.line_tax),
  };
}

/** The account a payment went into, or came back out of: the mapping row for how it was paid. */
function moneyAccount(method: string | null, recordedKind: string | null): MapRef {
  if (!method || method === "provider") return { map: "clearing" };
  if (method === "recorded") return { map: "method", key: recordedKind ?? "other" };
  return { map: "method", key: method };
}

class Builder {
  readonly #db: Db;
  readonly #input: QueueDocumentsInput;

  constructor(input: QueueDocumentsInput) {
    this.#db = input.db;
    this.#input = input;
  }

  #queue(entry: Omit<QueuePostInput, "connectionId">) {
    return queuePost(
      this.#db,
      { ...entry, connectionId: this.#input.connectionId },
      this.#input.now,
    );
  }

  async #post(ref: string): Promise<{ id: string; day: string } | null> {
    const row = await this.#db
      .selectFrom("core_accounting_post")
      .select(["id", "belongs_date"])
      .where("connection_id", "=", this.#input.connectionId)
      .where("reference", "=", ref)
      .executeTakeFirst();
    return row ? { id: row.id, day: dateOf(row.belongs_date as string | Date) as string } : null;
  }

  async #postId(ref: string): Promise<string | null> {
    return (await this.#post(ref))?.id ?? null;
  }

  /** The bill-to's contact entry, queued once for the customer; its id. */
  async #contact(doc: DocumentRow, day: string): Promise<string | null> {
    const sourceId = doc.organisation_id ?? doc.person_id ?? doc.id;
    const existing = await this.#postId(reference("contact", sourceId));
    if (existing) return existing;
    const detail: Record<string, unknown> = { name: (doc.bill_to_name ?? "").slice(0, 255) };
    const body: Record<string, unknown> = { name: { detail: "name" } };
    if (doc.bill_to_email) {
      detail.email = doc.bill_to_email;
      body.email = { detail: "email" };
    }
    if (doc.bill_to_tax_number) {
      detail.taxNumber = doc.bill_to_tax_number.slice(0, 50);
      body.taxNumber = { detail: "taxNumber" };
    }
    const lines = (doc.bill_to_address ?? "")
      .split("\n")
      .map((line) => line.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 4);
    if (lines.length) {
      detail.address = { lines };
      body.address = { detail: "address" };
    }
    const queued = await this.#queue({
      kind: "contact",
      sourceKind: doc.organisation_id ? "organisation" : doc.person_id ? "person" : "invoice",
      sourceId,
      belongsDate: day,
      amount: 0,
      body,
      detail,
    });
    return queued?.id ?? null;
  }

  async #invoice(id: string): Promise<DocumentRow | null> {
    const row = await this.#db
      .selectFrom("core_invoice")
      .select([
        "id",
        "number",
        "person_id",
        "organisation_id",
        "bill_to_name",
        "bill_to_address",
        "bill_to_tax_number",
        "bill_to_email",
        "issued_on",
        "total",
        "due_on",
      ])
      .where("id", "=", id)
      .executeTakeFirst();
    return (row as (DocumentRow & { due_on: string | Date | null }) | undefined) ?? null;
  }

  /** An invoice issued: its contact first, then the invoice under it. */
  async issuedInvoice(event: EventRow): Promise<string | null> {
    const doc = (await this.#invoice(event.document_id)) as
      | (DocumentRow & { due_on: string | Date | null })
      | null;
    const issued = dateOf(doc?.issued_on ?? null);
    if (!doc || !issued || !doc.number) return null;
    const contact = await this.#contact(doc, issued);
    if (!contact) return null;
    const lines = (await this.#db
      .selectFrom("core_invoice_line")
      .select([
        "description",
        "quantity_milli",
        "unit_price",
        "tax_key",
        "line_net",
        "line_tax",
        "source",
        "source_category",
      ])
      .where("invoice_id", "=", doc.id)
      .orderBy("position")
      .execute()) as LineRow[];
    const due = dateOf(doc.due_on) ?? issued;
    const queued = await this.#queue({
      kind: "invoice",
      sourceKind: "invoice",
      sourceId: doc.id,
      belongsDate: issued,
      amount: Number(doc.total),
      lines: lines.map(documentLine),
      body: {
        number: doc.number,
        contact: { dep: "books_ref" },
        dueDate: due < issued ? issued : due,
      },
      dependsOn: contact,
    });
    return queued?.id ?? null;
  }

  /** A credit note issued: under the invoice's contact, in the invoice's own accounts. */
  async issuedCreditNote(event: EventRow): Promise<string | null> {
    const doc = (await this.#db
      .selectFrom("core_credit_note")
      .select([
        "id",
        "number",
        "person_id",
        "organisation_id",
        "bill_to_name",
        "bill_to_address",
        "bill_to_tax_number",
        "bill_to_email",
        "issued_on",
        "total",
      ])
      .where("id", "=", event.document_id)
      .executeTakeFirst()) as DocumentRow | undefined;
    const issued = dateOf(doc?.issued_on ?? null);
    if (!doc || !issued || !doc.number) return null;
    const contact = await this.#contact(doc, issued);
    if (!contact) return null;
    const lines = (await this.#db
      .selectFrom("core_credit_note_line")
      .select(["description", "quantity_milli", "unit_price", "tax_key", "line_net", "line_tax"])
      .where("credit_note_id", "=", doc.id)
      .orderBy("position")
      .execute()) as LineRow[];
    const queued = await this.#queue({
      kind: "credit_note",
      sourceKind: "credit_note",
      sourceId: doc.id,
      belongsDate: issued,
      amount: Number(doc.total),
      lines: lines.map(documentLine),
      body: { number: doc.number, contact: { dep: "books_ref" }, dueDate: issued },
      dependsOn: contact,
    });
    return queued?.id ?? null;
  }

  /** Money against a document already queued: a payment in, or a refund or a reversal out. */
  async money(event: EventRow): Promise<string | null> {
    const amount = Number(event.amount ?? 0);
    if (amount <= 0) return null;
    const document = await this.#post(reference(event.document_kind, event.document_id));
    // Its document's entry comes first (the log is read in order); until it is there, it waits.
    if (!document) return null;
    const number =
      (
        await this.#db
          .selectFrom(event.document_kind === "invoice" ? "core_invoice" : "core_credit_note")
          .select("number")
          .where("id", "=", event.document_id)
          .executeTakeFirst()
      )?.number ?? "";
    const payment = event.payment_id
      ? await this.#db
          .selectFrom("core_order_payment")
          .select(["method", "recorded_kind", "received_on"])
          .where("event_id", "=", event.payment_id)
          .executeTakeFirst()
      : undefined;
    const at = localParts(
      typeof event.at === "string" ? event.at : event.at.toISOString(),
      this.#input.zone,
    ).date;
    const paid = event.event === "payment_applied";
    // A payment carries the day it was received; money back, the day it went.
    const own = paid ? (dateOf((payment?.received_on as string | Date | null) ?? null) ?? at) : at;
    // Never before its document's day: a deposit received before the invoice was issued goes on
    // the invoice's day, so it is not left behind the start date.
    const day = own < document.day ? document.day : own;
    const text = paid
      ? `Payment on invoice ${number}`
      : event.event === "payment_reversed"
        ? `Payment reversed on invoice ${number}`
        : `Refund on ${event.document_kind === "invoice" ? "invoice" : "credit note"} ${number}`;
    const queued = await this.#queue({
      kind: paid ? "payment" : "refund",
      sourceKind: "invoice_event",
      sourceId: `ev${event.seq}`,
      belongsDate: day,
      amount,
      body: {
        document: { dep: "books_ref" },
        account: moneyAccount(
          payment?.method ?? event.method,
          (payment?.recorded_kind as string | null | undefined) ?? null,
        ),
        amount,
        text,
      },
      dependsOn: document.id,
    });
    return queued?.id ?? null;
  }
}

/**
 * Queues the entries for the document events not yet counted, oldest first. Safe to run twice:
 * an entry is queued once by its reference, an event counted once by its seq.
 */
export async function queueDocuments(input: QueueDocumentsInput): Promise<QueueDocumentsResult> {
  const { db } = input;
  const limit = input.limit ?? DOCUMENT_EVENTS_PER_RUN;
  const events = (
    await db.executeQuery<EventRow>(
      CompiledQuery.raw(
        `${UNCOUNTED_DOCUMENT_EVENTS.replace(
          "SELECT 1",
          "SELECT e.seq, e.document_kind, e.document_id, e.invoice_id, e.event, e.payment_id, e.method, e.amount, e.at",
        )}
           AND inv.issued_on >= ?1
         ORDER BY e.seq
         LIMIT ?2`,
        [input.startDate, limit],
      ),
    )
  ).rows;
  const builder = new Builder(input);
  const result: QueueDocumentsResult = { queued: 0, waiting: 0, more: events.length === limit };
  for (const event of events) {
    const postId =
      event.event === "issued"
        ? event.document_kind === "invoice"
          ? await builder.issuedInvoice(event)
          : await builder.issuedCreditNote(event)
        : await builder.money(event);
    if (!postId) {
      result.waiting += 1;
      continue;
    }
    await db.executeQuery(
      CompiledQuery.raw(
        `INSERT INTO core_accounting_item (source_kind, source_id, post_id, belongs_date, amount,
           created_at)
         SELECT 'invoice_event', ?1, p.id, p.belongs_date, ?3, ?4
         FROM core_accounting_post p WHERE p.id = ?2
         ON CONFLICT (source_kind, source_id) DO NOTHING`,
        [String(event.seq), postId, Number(event.amount ?? 0), input.now],
      ),
    );
    result.queued += 1;
  }
  return result;
}
