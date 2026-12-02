-- Registry migration 1736: a client's preview hostname (stage 87 step 2, ADR 1091).
--
-- A business's builder shows its app running on a copy of its data, in a frame on its own
-- hostname, `<id>-preview.<domain>`, served by cos-app as its staff hostname is: the address alone
-- chooses the draft scope, never a cookie on the live one (ADR 0619's rules hold). The hostname is
-- a fourth surface, `preview`, written by `cos client add` and `cos client preview` and looked up
-- exactly as every other.
--
-- SQLite cannot change a CHECK in place, so the table is made again with the wider check, its rows
-- copied as they are, and its indexes and triggers made again as 0790, 0791 and 0799 made them.
-- Nothing refers to the table, so dropping it touches no other row.
CREATE TABLE registry_hostnames_1736 (
  hostname TEXT PRIMARY KEY CHECK (
    length(hostname) BETWEEN 1 AND 253
    AND hostname = lower(hostname)
    AND hostname NOT GLOB '*[^a-z0-9.-]*'
    AND hostname NOT GLOB '.*'
    AND hostname NOT GLOB '*.'
    AND hostname NOT GLOB '*..*'
    AND hostname NOT GLOB '-*'
    AND hostname NOT GLOB '*-'
    AND hostname NOT GLOB '*.-*'
    AND hostname NOT GLOB '*-.*'
    AND hostname NOT GLOB '*.[0-9]'
    AND hostname NOT GLOB '*.[0-9][0-9]'
    AND hostname NOT GLOB '*.[0-9][0-9][0-9]'
  ),
  -- What this check cannot say (a label over 63 characters, a longer numeric last label) the
  -- code refuses on read and reports as a problem (`readRegistry`); `cos` validates with
  -- `canonicalHostname` before it writes (step 7).
  client TEXT NOT NULL REFERENCES registry_clients (id) ON DELETE CASCADE,
  surface TEXT NOT NULL CHECK (surface IN ('staff', 'web', 'desk', 'preview')),
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Migration 0791.
  is_primary INTEGER NOT NULL DEFAULT 0
    CHECK (is_primary IN (0, 1) AND (is_primary = 0 OR verified = 1)),
  -- Migration 0799.
  custom_hostname_id TEXT
    CHECK (custom_hostname_id IS NULL OR (length(custom_hostname_id) BETWEEN 1 AND 64))
) WITHOUT ROWID;

INSERT INTO registry_hostnames_1736
  (hostname, client, surface, verified, created_at, is_primary, custom_hostname_id)
SELECT hostname, client, surface, verified, created_at, is_primary, custom_hostname_id
FROM registry_hostnames;

DROP TABLE registry_hostnames;

ALTER TABLE registry_hostnames_1736 RENAME TO registry_hostnames;

CREATE INDEX registry_hostnames_client ON registry_hostnames (client);

CREATE UNIQUE INDEX registry_hostnames_primary
  ON registry_hostnames (client, surface) WHERE is_primary = 1;

CREATE TRIGGER registry_hostnames_stamp_insert AFTER INSERT ON registry_hostnames
BEGIN
  UPDATE registry_meta SET value = value + 1, nonce = lower(hex(randomblob(8)))
  WHERE key = 'version';
END;

CREATE TRIGGER registry_hostnames_stamp_update AFTER UPDATE ON registry_hostnames
BEGIN
  UPDATE registry_meta SET value = value + 1, nonce = lower(hex(randomblob(8)))
  WHERE key = 'version';
END;

CREATE TRIGGER registry_hostnames_stamp_delete AFTER DELETE ON registry_hostnames
BEGIN
  UPDATE registry_meta SET value = value + 1, nonce = lower(hex(randomblob(8)))
  WHERE key = 'version';
END;

-- A running host reads the registry again when its stamp moves.
UPDATE registry_meta SET value = value + 1, nonce = lower(hex(randomblob(8))) WHERE key = 'version';
