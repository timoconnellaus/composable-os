-- Migration 1670: demo data (Settings → Your business → General, "Load the demo gym"). A demo
-- dataset (packages/demo-data) is loaded through operations as the admin who pressed the button,
-- a budget of steps at a time, so a load is a job the page steps until it is done. Clear removes
-- exactly what it made, and nothing else.

-- One row per dataset being loaded or loaded: the day its dates are relative to (fixed when it
-- starts, so a load spanning midnight stays one dataset), how far it has got, and who started it.
CREATE TABLE core_demo_job (
  dataset TEXT PRIMARY KEY,
  anchor TEXT NOT NULL,
  timezone TEXT NOT NULL,
  currency TEXT NOT NULL,
  seed INTEGER NOT NULL,
  cursor INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  started_by TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  -- Why the last step stopped the job, when one did (the page shows it; Load again retries).
  error TEXT
);

-- Every record a demo load made, by the dataset step that made it, so a re-run makes nothing twice,
-- a later step names an earlier step's record, and Clear erases exactly these, newest first.
CREATE TABLE core_demo_records (
  dataset TEXT NOT NULL,
  step_key TEXT NOT NULL,
  object_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (dataset, step_key)
);
CREATE INDEX core_demo_records_position ON core_demo_records (dataset, position);
