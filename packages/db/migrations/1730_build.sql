-- Migration 1730: the builder's draft, its changes and the versions published (stage 87, ADR
-- 1090). A business's admins change its setup in Build: each step the builder takes is a change,
-- kept in order in one shared draft; Publish replays the draft on live as the person publishing and
-- records a version, with what undoes each change, so History can go back.

-- One row while a draft exists (one per business): when it started, who started it, what the
-- copy is (step 2 fills it; until then the draft is checked by a dry run), the checks' state for
-- the current list, and the publish lock.
CREATE TABLE core_build_draft (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  started_by TEXT NOT NULL,
  -- `none` until step 2: the draft is checked by a dry run and applied only at Publish.
  copy_state TEXT NOT NULL DEFAULT 'none',
  copy_filled_at TEXT,
  copy_bookmark TEXT,
  -- What the checks said for the list as it stands (JSON: { state, seq, issues, at }).
  checks TEXT,
  -- Set while a publish runs: who holds it, and when it was taken.
  publish_lock TEXT,
  publish_locked_at TEXT,
  -- Set when the draft is a going back (History): the version it goes back to.
  going_back_to INTEGER
);

-- One row a change: its place in the draft, what it is, what it did on the dry run (or the copy),
-- its plain words, who asked for it and when, what it depends on, and, once published, the version
-- it went into and what undoes it.
CREATE TABLE core_build_change (
  id TEXT PRIMARY KEY,
  draft_id TEXT,
  seq INTEGER NOT NULL,
  -- start | operation | extension | product | screen (only `operation` before step 3).
  kind TEXT NOT NULL,
  operation TEXT,
  extension_id TEXT,
  extension_commit TEXT,
  product_version INTEGER,
  input TEXT NOT NULL DEFAULT '{}',
  result TEXT,
  words TEXT NOT NULL,
  -- Record, Screen, Menu, Setting or Automation.
  label TEXT NOT NULL,
  asked_by TEXT NOT NULL,
  made_at TEXT NOT NULL,
  -- JSON array of the change ids this one uses.
  depends_on TEXT NOT NULL DEFAULT '[]',
  -- draft | published | undone | failed
  state TEXT NOT NULL DEFAULT 'draft',
  error TEXT,
  version_id INTEGER,
  -- What undoes it once live (JSON: { operation, input } or null when nothing does).
  reverse TEXT
);
CREATE INDEX core_build_change_draft ON core_build_change (draft_id, seq);
CREATE INDEX core_build_change_version ON core_build_change (version_id, seq);

-- One row a published version: its number, who published it, when, how many changes, and the
-- business's product as it then stood.
CREATE TABLE core_build_version (
  number INTEGER PRIMARY KEY,
  published_by TEXT NOT NULL,
  published_at TEXT NOT NULL,
  changes INTEGER NOT NULL,
  -- JSON: { start, additions, product } as it stood after this version (step 5 fills it out).
  product TEXT NOT NULL DEFAULT '{}',
  -- Set on a version that went back: the version it went back to.
  went_back_to INTEGER
);
