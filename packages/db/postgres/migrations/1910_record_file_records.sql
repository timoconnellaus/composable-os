-- Migration 1910 (stage 105, ADR 0834 amended 2026-12-16): a record file may belong to a record,
-- not only to a note. `object_type`, `record_id` and `field` name the record and the file field
-- whose value it is; a file belongs to a note, to a record, or (waiting for one, `attached_at`
-- null) to neither, never to both. One file per record and field. Attached to a record, a file
-- stays with it: only a renamed object or field moves it (the reconciler's renames), nothing else
-- of it changes. A file waiting for its owner is now `attached_at IS NULL` (it was `note_id IS
-- NULL`), so the daily purge and the uploader's waiting count leave a record's files alone.
-- Nothing here names an x_* table: the paths that hard-delete records delete their files in the
-- same batch (the erase, the reconciler's dropped objects and fields).
--
-- Breaking (docs/stages/70-deploy-to-aws.md, The deploy): it replaces a check on a table that
-- exists, and the release before reads a file with no note as one still waiting, so after a
-- rollback its daily purge would delete a record's files. A rollback does not cross it.
-- cos: breaking

ALTER TABLE core_record_file ADD COLUMN object_type text COLLATE "C";
ALTER TABLE core_record_file ADD COLUMN record_id text COLLATE "C";
ALTER TABLE core_record_file ADD COLUMN field text COLLATE "C";

-- The baseline's `(note_id IS NULL) = (attached_at IS NULL)`, Postgres's second unnamed check.
ALTER TABLE core_record_file DROP CONSTRAINT core_record_file_check1;
ALTER TABLE core_record_file ADD CONSTRAINT core_record_file_owner CHECK (
  (object_type IS NULL) = (record_id IS NULL)
  AND (record_id IS NULL) = (field IS NULL)
  AND (note_id IS NULL OR record_id IS NULL)
  AND ((note_id IS NULL AND record_id IS NULL) = (attached_at IS NULL))
);

CREATE UNIQUE INDEX core_record_file_record_uq ON core_record_file (object_type, record_id, field) WHERE record_id IS NOT NULL;

DROP INDEX core_record_file_staged_age_idx;
CREATE INDEX core_record_file_staged_age_idx ON core_record_file (created_at) WHERE attached_at IS NULL;
DROP INDEX core_record_file_staged_idx;
CREATE INDEX core_record_file_staged_idx ON core_record_file (uploaded_by, created_at) WHERE attached_at IS NULL;

-- core_record_file_fixed (1910): a note's file never changes; a record's only follows a renamed
-- object or field (object_type, field), never to another record or a note.
CREATE OR REPLACE FUNCTION core_record_file_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.note_id IS NOT NULL
    OR NEW.object_type IS NULL OR NEW.field IS NULL
    OR (NEW.id, NEW.note_id, NEW.record_id, NEW.key, NEW.name, NEW.type, NEW.bytes, NEW.width,
        NEW.height, NEW.sha256, NEW.uploaded_by, NEW.created_at, NEW.attached_at)
      IS DISTINCT FROM (OLD.id, OLD.note_id, OLD.record_id, OLD.key, OLD.name, OLD.type, OLD.bytes,
        OLD.width, OLD.height, OLD.sha256, OLD.uploaded_by, OLD.created_at, OLD.attached_at) THEN
    RAISE EXCEPTION 'core_record_file_fixed';
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER core_record_file_fixed ON core_record_file;
CREATE TRIGGER core_record_file_fixed BEFORE UPDATE ON core_record_file
  FOR EACH ROW WHEN (OLD.note_id IS NOT NULL OR OLD.record_id IS NOT NULL)
  EXECUTE FUNCTION core_record_file_fixed();
