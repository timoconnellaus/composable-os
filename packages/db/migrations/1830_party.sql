-- Migration 1830: parties, a core record on any object (stage 89 step 5, ADR 1141).
--
-- core_party: a person or an organisation on a record of an extension object, in a role the
-- object declares (`parties: { roles }` in its manifest): an agency, a landlord and a tenant on a
-- job; a decision maker on a deal. One table read the same way everywhere, as notes, files and
-- tasks are: the record page lists its people, the person page lists every record they are on
-- and as what, across objects.
--
-- Only the operations write it (`party.add`, `party.remove`), with the record's object's own
-- read and update permissions; the role is checked against the object's declaration there, not
-- here (a declaration changes with its pack, the rows it allowed stay).
--
-- The record is named by (object type, record id), as tags and activity links name theirs, with
-- no foreign key: a pack record in the Trash keeps its parties and has them back when restored.
-- The party is a core_person or core_organisation row by foreign key: an erase or the Trash's
-- purge (a hard delete) removes their parties with them; a merge moves them to the survivor in
-- its batch (person.merge, organisation.merge). Being a party gives no access to the record
-- (ADR 1141 decision 4).
CREATE TABLE core_party (
  id TEXT PRIMARY KEY NOT NULL,
  -- The record it is on: an extension object (`jobs.job`) and its record id.
  object_type TEXT NOT NULL CHECK (object_type LIKE '%.%'),
  record_id TEXT NOT NULL,
  -- Who is on it: exactly one of a person and an organisation.
  person_id TEXT REFERENCES core_person (id) ON DELETE CASCADE,
  organisation_id TEXT REFERENCES core_organisation (id) ON DELETE CASCADE,
  -- One of the object's declared role values (`tenant`).
  role TEXT NOT NULL CHECK (length(role) BETWEEN 1 AND 40),
  -- Staff's words about them on this record ("has the keys"); never in an audit row's input.
  note TEXT CHECK (note IS NULL OR length(note) <= 500),
  -- The staff account (usr_…) or principal that added it, and when.
  added_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK ((person_id IS NULL) != (organisation_id IS NULL))
) WITHOUT ROWID;

-- Someone is on a record once in each role (a landlord who is also the tenant has two rows).
CREATE UNIQUE INDEX core_party_record_uq
  ON core_party (object_type, record_id, coalesce(person_id, organisation_id), role);
-- What a person, or an organisation, is on: the person page's "On these records".
CREATE INDEX core_party_person_idx ON core_party (person_id, object_type) WHERE person_id IS NOT NULL;
CREATE INDEX core_party_organisation_idx
  ON core_party (organisation_id, object_type) WHERE organisation_id IS NOT NULL;

-- Guarded: migrations land out of order (docs/parallel-work.md).
UPDATE core_meta SET value = '1830'
  WHERE key = 'schema_version' AND CAST(value AS INTEGER) < 1830;
