-- Extension source as rows (stage 68 step 3, ADR 1310 decision 15), in place of the
-- ExtensionWorkspace Durable Object's git repositories and key-value storage. Block CS's first
-- migration: numbered below the baseline (1880) and still after it (postgres-operator.ts).
--
-- core_extension_source     one row per extension in the workspace: its latest version (head), the
--                           working copy's flags, the shipped record, and `revision`, the guard
--                           every write to the extension moves (one writer per extension)
-- core_extension_blob       a file's text by its content hash, shared between versions
-- core_extension_version    a version: its parent, message, author, time, files (path to hash)
--                           and the source hash of the files (what builds are cached by)
-- core_extension_working    the working copy, a row per file
-- core_extension_build      builds by build key (source hash, runtime and checker), the newest 200
-- core_extension_summary    a proposal's AI summary by (extension, version, base)

CREATE TABLE core_extension_source (
  extension_id text COLLATE "C" PRIMARY KEY,
  head text COLLATE "C",
  changed boolean NOT NULL DEFAULT false,
  ejected_at timestamptz,
  shipped_hash text COLLATE "C",
  shipped_commit text COLLATE "C",
  -- Moved by every write to the extension. A write states the revision it read; when another
  -- write moved it first the statement sets it to -1, which this check refuses, and nothing of the
  -- write's batch is kept (packages/core/src/extensions/source.ts).
  revision bigint NOT NULL DEFAULT 1 CONSTRAINT core_extension_source_moved CHECK (revision > 0)
);

CREATE TABLE core_extension_blob (
  hash text COLLATE "C" PRIMARY KEY,
  text text COLLATE "C" NOT NULL
);

CREATE TABLE core_extension_version (
  extension_id text COLLATE "C" NOT NULL REFERENCES core_extension_source (extension_id) ON DELETE CASCADE,
  version_id text COLLATE "C" NOT NULL,
  parent text COLLATE "C",
  seq bigint NOT NULL,
  message text COLLATE "C" NOT NULL,
  author_name text COLLATE "C" NOT NULL,
  author_email text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL,
  files jsonb NOT NULL,
  source_hash text COLLATE "C" NOT NULL,
  PRIMARY KEY (extension_id, version_id),
  -- A history is a line: one version after each (and one first).
  CONSTRAINT core_extension_version_line UNIQUE NULLS NOT DISTINCT (extension_id, parent)
);

CREATE TABLE core_extension_working (
  extension_id text COLLATE "C" NOT NULL REFERENCES core_extension_source (extension_id) ON DELETE CASCADE,
  path text COLLATE "C" NOT NULL,
  text text COLLATE "C" NOT NULL,
  PRIMARY KEY (extension_id, path)
);

CREATE TABLE core_extension_build (
  key text COLLATE "C" PRIMARY KEY,
  build jsonb NOT NULL,
  stored_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX core_extension_build_stored ON core_extension_build (stored_at DESC);

CREATE TABLE core_extension_summary (
  extension_id text COLLATE "C" NOT NULL,
  version_id text COLLATE "C" NOT NULL,
  base text COLLATE "C" NOT NULL,
  text text COLLATE "C" NOT NULL,
  model text COLLATE "C" NOT NULL,
  PRIMARY KEY (extension_id, version_id, base)
);
