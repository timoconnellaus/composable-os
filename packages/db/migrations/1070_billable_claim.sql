-- Stage 39 step 8 (ADR 0757): `billable`, the seam between a pack's lines (a job's) and stage 35's
-- invoices. A record of an object that declares `billable` is taken by an invoice exactly once:
-- one claim row per record, written in the batch that puts it on a draft invoice, so two drafts
-- can never hold one line (the primary key refuses the second, whatever the code above it read).
--
-- A claim lives as long as its invoice holds the record: removing the line from the draft, or
-- deleting the draft, deletes it; issuing the invoice keeps it (the record is billed); a void, or
-- a credit note that credits the whole line, deletes it (the record is unbilled again). Each of
-- those is a batch of the invoice operations (packages/core/src/invoices/billable.ts).
--
-- No x_* table is touched: the record is named by its object and id, as an order line names what
-- it sells.
CREATE TABLE core_billable_claim (
  -- The record taken: its object's registry name (jobs.line) and its id.
  object TEXT NOT NULL,
  record_id TEXT NOT NULL,
  -- The invoice holding it, and the line of that invoice made from it.
  invoice_id TEXT NOT NULL REFERENCES core_invoice (id),
  invoice_line_id TEXT NOT NULL UNIQUE REFERENCES core_invoice_line (id),
  -- The record it belongs to (the job): what the invoice is about, and whose `invoicedAt` the
  -- host sets at issue and clears once no live invoice claims any of its records.
  of_object TEXT NOT NULL,
  of_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT,
  PRIMARY KEY (object, record_id)
);
CREATE INDEX core_billable_claim_invoice_idx ON core_billable_claim (invoice_id);
CREATE INDEX core_billable_claim_of_idx ON core_billable_claim (of_object, of_id);

-- A claim is made only onto a line of a draft invoice, the line it names being on that invoice:
-- an issued invoice takes nothing new.
CREATE TRIGGER core_billable_claim_insert
BEFORE INSERT ON core_billable_claim
WHEN NOT EXISTS (
  SELECT 1 FROM core_invoice_line l JOIN core_invoice i ON i.id = l.invoice_id
  WHERE l.id = NEW.invoice_line_id AND l.invoice_id = NEW.invoice_id AND i.state = 'draft'
)
BEGIN
  SELECT RAISE(ABORT, 'core_billable_claim_not_draft');
END;

-- A claim is never changed: it is made, and deleted.
CREATE TRIGGER core_billable_claim_update
BEFORE UPDATE ON core_billable_claim
BEGIN
  SELECT RAISE(ABORT, 'core_billable_claim_final');
END;
