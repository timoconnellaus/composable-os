-- Migration 1740: an agent started by a pack's own code is started by `extension`, no longer by
-- `plugin` (stage 87 step 10, ADR 1090: plugins, ADR 0347, are withdrawn). `starter_kind` was
-- `plugin` for a job an extension started; its grant is still checked against the extension's
-- declared permissions (grants.ts), under its new name.
--
-- SQLite cannot alter a CHECK constraint, so core_agent_job is rebuilt with the same rows and its
-- `plugin` rows become `extension`. Nothing else names the table but core_agent_job_refs, whose
-- rows reference it with ON DELETE CASCADE: dropping the table deletes its rows first, which would
-- cascade to them even with foreign keys deferred. So they are copied aside and put back after.
-- The table has no triggers or views; its two indexes are recreated as migration 0371 made them.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE core_agent_job_refs_keep (job_id TEXT NOT NULL, ref TEXT NOT NULL);
INSERT INTO core_agent_job_refs_keep (job_id, ref) SELECT job_id, ref FROM core_agent_job_refs;

CREATE TABLE core_agent_job_next (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES core_user (id) ON DELETE CASCADE,
  starter_kind TEXT NOT NULL CHECK (starter_kind IN ('user', 'routine', 'extension')),
  starter_id TEXT NOT NULL,
  profile TEXT,
  role TEXT NOT NULL,
  title TEXT NOT NULL,
  brief TEXT NOT NULL,
  records TEXT NOT NULL CHECK (json_valid(records)),
  access TEXT NOT NULL CHECK (json_valid(access)),
  budget TEXT NOT NULL CHECK (json_valid(budget)),
  mode TEXT NOT NULL CHECK (mode IN ('awaited', 'background')),
  review_everything INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL CHECK (state IN (
    'awaiting_confirm', 'refused', 'queued', 'running', 'paused',
    'done', 'stopped', 'failed', 'cancelled'
  )),
  -- What the judge said about the grant (labels and probabilities), or why it could not.
  judged TEXT CHECK (judged IS NULL OR json_valid(judged)),
  justification TEXT,
  progress TEXT CHECK (progress IS NULL OR json_valid(progress)),
  steps INTEGER NOT NULL DEFAULT 0,
  spent_microusd INTEGER NOT NULL DEFAULT 0,
  fields_filled INTEGER NOT NULL DEFAULT 0,
  result TEXT,
  error TEXT,
  -- The object has been told to start (its alarm owns the work from then on).
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO core_agent_job_next
  (id, user_id, starter_kind, starter_id, profile, role, title, brief, records, access, budget,
   mode, review_everything, state, judged, justification, progress, steps, spent_microusd,
   fields_filled, result, error, started_at, finished_at, created_at, updated_at)
SELECT id, user_id, CASE starter_kind WHEN 'plugin' THEN 'extension' ELSE starter_kind END,
  starter_id, profile, role, title, brief, records, access, budget, mode, review_everything, state,
  judged, justification, progress, steps, spent_microusd, fields_filled, result, error, started_at,
  finished_at, created_at, updated_at
FROM core_agent_job;

DROP TABLE core_agent_job;
ALTER TABLE core_agent_job_next RENAME TO core_agent_job;

CREATE INDEX core_agent_job_user_idx ON core_agent_job (user_id, state, created_at);
CREATE INDEX core_agent_job_state_idx ON core_agent_job (state, created_at);

INSERT OR IGNORE INTO core_agent_job_refs (job_id, ref)
SELECT job_id, ref FROM core_agent_job_refs_keep;
DROP TABLE core_agent_job_refs_keep;
