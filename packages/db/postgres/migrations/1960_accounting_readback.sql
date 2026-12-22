-- Paid in the books (stage 61 step 6, decision 5; the spec named this migration 1331, before the
-- baseline). A payment the books show on an invoice the host posted, which the host did not send,
-- waits here until a person records it on the invoice or dismisses it. Nothing is marked paid by
-- itself (ADR 0427).
--
-- - core_accounting_readback: one row per payment in the books, unique by the books' own ref, so
--   reading the books again never makes a second row.
-- - core_accounting_settings.readback_at: when the runner last read the open invoices' payments,
--   so it reads them twice a day.
CREATE TABLE core_accounting_readback (
  id text COLLATE "C" PRIMARY KEY,
  connection_id text COLLATE "C" NOT NULL,
  post_id text COLLATE "C" NOT NULL,
  invoice_id text COLLATE "C" NOT NULL,
  books_ref text COLLATE "C" NOT NULL,
  paid_on date NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  state text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'recorded', 'dismissed')),
  payment_id text COLLATE "C",
  reason text COLLATE "C" CHECK (reason IS NULL OR length(reason) BETWEEN 1 AND 500),
  decided_by text COLLATE "C",
  decided_at timestamptz,
  created_at timestamptz NOT NULL,
  UNIQUE (connection_id, books_ref),
  CHECK ((state = 'open') = (decided_by IS NULL AND decided_at IS NULL)),
  CHECK ((state = 'recorded') = (payment_id IS NOT NULL)),
  CHECK ((state = 'dismissed') = (reason IS NOT NULL))
);

CREATE INDEX core_accounting_readback_invoice ON core_accounting_readback (invoice_id, state);

ALTER TABLE core_accounting_settings ADD COLUMN readback_at timestamptz;
