-- Migration 1830: parties (stage 89 step 5, ADR 1141).
--
-- core_party: a person or an organisation on a record, in a role the record's object declares
-- (`parties: { roles: [{ value, label }] }` on an extension object): a job's tenant, a deal's
-- decision maker. One record across the platform, read the same way on every object, as notes,
-- files and tasks are. Being a party gives no access to the record (ADR 1141 decision 4).
--
-- The record it is on is named by object type and id (as core_record_tags and the activity links
-- are), with no foreign key: an extension object's table is the reconciler's, and a renamed
-- object re-points its object_type with theirs. Its person or organisation is one of the two,
-- never both.
--
-- Erase and merge carry it in their own batches (records/parties.ts). The Trash keeps it: a
-- record or a person in the Trash keeps its parties, and they are read again on restore. When a
-- person or an organisation is purged for good, its parties go with it (the triggers below).
CREATE TABLE core_party (
  id TEXT PRIMARY KEY NOT NULL,
  object_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  person_id TEXT,
  organisation_id TEXT,
  -- The role's value, as the object declares it (checked by the operations, which read the
  -- declaration: a role the object stops declaring keeps its rows, shown by their value).
  role TEXT NOT NULL CHECK (length(role) BETWEEN 1 AND 40),
  note TEXT CHECK (note IS NULL OR length(note) <= 1000),
  -- Who added it: a staff account, or null for the host (a pack's data step).
  added_by TEXT,
  created_at TEXT NOT NULL,
  CHECK ((person_id IS NULL) <> (organisation_id IS NULL))
) WITHOUT ROWID;

-- One person or organisation once in each role on a record.
CREATE UNIQUE INDEX core_party_unique_idx
  ON core_party (object_type, record_id, coalesce(person_id, organisation_id), role);
-- A record's parties, in the order they were added.
CREATE INDEX core_party_record_idx ON core_party (object_type, record_id, created_at);
-- What a person or an organisation is on, across every object.
CREATE INDEX core_party_person_idx ON core_party (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_party_organisation_idx ON core_party (organisation_id)
  WHERE organisation_id IS NOT NULL;

-- A person or an organisation purged from the Trash takes its parties with it.
CREATE TRIGGER core_party_person_purge AFTER DELETE ON core_person
BEGIN
  DELETE FROM core_party WHERE person_id = OLD.id;
END;

CREATE TRIGGER core_party_organisation_purge AFTER DELETE ON core_organisation
BEGIN
  DELETE FROM core_party WHERE organisation_id = OLD.id;
END;

-- Guarded: migrations land out of order (docs/parallel-work.md).
UPDATE core_meta SET value = '1830'
  WHERE key = 'schema_version' AND CAST(value AS INTEGER) < 1830;
