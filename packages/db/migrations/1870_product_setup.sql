-- Migration 1870: the product setup ledger (stage 91 step 2, ADR 1160, ADR 1161). A product's
-- setup (products/<id>/setup.ts: the set-up records and settings a business starts with) is run
-- by the host as the system user after the client's packs install, one operation call per entry.
-- This table records, per entry key of the product the client runs, what that entry did here, so
-- nothing runs twice and a later release can tell an untouched copy (it follows the product's
-- change) from one the business edited (it is left).
--
-- It is the client's: exported and imported with its database. Stage 82's starters use the same
-- table (kind `starter`) when they are built.
--
-- One row per (product, key). Besides the entries, each product the client has run setup for has
-- one row of kind `start`, key `$start` (no entry key starts with `$`): state `new` while the
-- client is a new business on the product (every entry applies) and `running` once a run of it
-- finished with nothing failed, or from the start for a business that was already running when it
-- came to the product (a release adding setup, `cos client product set`): only upgrade entries.
CREATE TABLE core_product_setup (
  product TEXT NOT NULL,
  key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('start', 'record', 'settings', 'call', 'starter')),
  -- What the entry made or wrote, as JSON: `{ "object": "jobs.stage", "id": "rec_…" }` for a
  -- record (or the record a `find` matched), `{ "pack": "jobs" }` for settings, the id a call
  -- answered with; null when it made nothing.
  made TEXT,
  -- The hash of the entry as applied here (setupEntryHash): what the business's copy is of.
  entry_hash TEXT,
  -- The hash of the entry as the product last shipped it: differs from entry_hash when the
  -- product changed an entry this business edited (left, the product's version noted).
  shipped_hash TEXT,
  -- The hash of the values the entry wrote, read back after writing: the business's copy is
  -- untouched while reading them again gives the same hash.
  values_hash TEXT,
  state TEXT NOT NULL CHECK (
    state IN ('new', 'running', 'applied', 'skipped', 'kept', 'failed')
  ),
  -- Why: a failure's message, or why an entry was skipped (`not-an-upgrade`, `found`).
  reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (product, key)
);
