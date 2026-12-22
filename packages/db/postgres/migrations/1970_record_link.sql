-- A customer's link to one record (stage 35 step 8, stage 39 step 6, ADR 1640): the address a
-- business emails so a customer with no account opens one invoice (and later one job). Each
-- email carries its own link, so an older email still opens the record until its links are
-- withdrawn.
--
-- - Only the SHA-256 of the token is kept (as an order's and a quote's): a row here opens nothing
--   for whoever reads the table.
-- - `revoked_at` ends a link for good; nothing sets it back.
-- - A quote's link stays core_quote.token_hash (migration 1032): one per sending.
CREATE TABLE core_record_link (
  id text COLLATE "C" PRIMARY KEY,
  object text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  token_hash text COLLATE "C" NOT NULL UNIQUE CHECK (length(token_hash) = 64 AND token_hash !~ '^.*[^0-9a-f].*$'),
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX core_record_link_record ON core_record_link (object, record_id, created_at);
