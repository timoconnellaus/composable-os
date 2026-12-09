-- The triggers of content: published text, acknowledgements, journeys and screens,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_publish_ack --------------------------------------------------------------------------------

-- core_publish_ack_new (0971)
CREATE FUNCTION core_publish_ack_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_publish_ack a WHERE a.object_type = NEW.object_type
      AND a.record_id = NEW.record_id AND a.version = NEW.version
      AND a.account_id = NEW.account_id) THEN
    RAISE EXCEPTION 'core_publish_ack_immutable';
  ELSIF NOT EXISTS (SELECT 1 FROM core_publish_version v WHERE v.object_type = NEW.object_type
      AND v.record_id = NEW.record_id AND v.version = NEW.version AND v.current) THEN
    RAISE EXCEPTION 'core_publish_ack_not_current';
  ELSIF NOT EXISTS (SELECT 1 FROM core_user u WHERE u.id = NEW.account_id AND u.kind = 'human'
      AND u.deactivated_at IS NULL) THEN
    RAISE EXCEPTION 'core_publish_ack_not_a_person';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_publish_ack_new BEFORE INSERT ON core_publish_ack
  FOR EACH ROW
  EXECUTE FUNCTION core_publish_ack_new();

-- core_publish_ack_no_update (0971)
CREATE FUNCTION core_publish_ack_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_publish_ack_immutable';
END
$$;
CREATE TRIGGER core_publish_ack_no_update BEFORE UPDATE ON core_publish_ack
  FOR EACH ROW
  EXECUTE FUNCTION core_publish_ack_no_update();

-- core_publish_ack_no_delete (0971): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_publish_ack_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_user u WHERE u.id = OLD.account_id)
      AND EXISTS (SELECT 1 FROM core_publish_version v WHERE v.object_type = OLD.object_type
      AND v.record_id = OLD.record_id AND v.version = OLD.version) THEN
    RAISE EXCEPTION 'core_publish_ack_immutable';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_publish_ack_no_delete BEFORE DELETE ON core_publish_ack
  FOR EACH ROW
  EXECUTE FUNCTION core_publish_ack_no_delete();

-- core_journey_version ----------------------------------------------------------------------------

-- core_journey_version_no_update (1170)
CREATE FUNCTION core_journey_version_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_version_immutable';
END
$$;
CREATE TRIGGER core_journey_version_no_update BEFORE UPDATE ON core_journey_version
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_version_no_update();

-- core_journey_version_no_delete (1170)
CREATE FUNCTION core_journey_version_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_version_immutable';
END
$$;
CREATE TRIGGER core_journey_version_no_delete BEFORE DELETE ON core_journey_version
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_version_no_delete();

-- core_journey_version_from_draft (1170)
CREATE FUNCTION core_journey_version_from_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_journey_version v WHERE v.id = NEW.id) THEN
    RAISE EXCEPTION 'core_journey_version_immutable';
  ELSIF NOT EXISTS (
      SELECT 1 FROM core_journey j
      WHERE j.id = NEW.journey_id AND j.draft_rev = NEW.draft_rev AND j.status <> 'archived'
        AND j.draft = NEW.definition
        AND (NEW.drafted_by = 'assistant') = j.draft_ai) THEN
    RAISE EXCEPTION 'core_journey_draft_changed';
  ELSIF NEW.number <> 1 + coalesce(
      (SELECT max(v.number) FROM core_journey_version v
          WHERE v.journey_id = NEW.journey_id), 0) THEN
    RAISE EXCEPTION 'core_journey_draft_changed';
  ELSIF NOT EXISTS (SELECT 1 FROM core_user u WHERE u.id = NEW.published_by) THEN
    RAISE EXCEPTION 'core_journey_publisher';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_journey_version_from_draft BEFORE INSERT ON core_journey_version
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_version_from_draft();

-- core_journey ------------------------------------------------------------------------------------

-- core_journey_new (1170)
CREATE FUNCTION core_journey_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_journey j WHERE j.id = NEW.id) THEN
    RAISE EXCEPTION 'core_journey_fixed';
  ELSIF NEW.status != 'draft' OR NEW.current_version_id IS NOT NULL OR NEW.draft_rev != 0 THEN
    RAISE EXCEPTION 'core_journey_new';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_journey_new BEFORE INSERT ON core_journey
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_new();

-- core_journey_draft_rev (1170)
CREATE FUNCTION core_journey_draft_rev() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_draft_changed';
END
$$;
CREATE TRIGGER core_journey_15_draft_rev BEFORE UPDATE OF draft_rev ON core_journey
  FOR EACH ROW WHEN (NEW.draft_rev != OLD.draft_rev + 1)
  EXECUTE FUNCTION core_journey_draft_rev();

-- core_journey_draft_changes (1170)
CREATE FUNCTION core_journey_draft_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_draft_changed';
END
$$;
CREATE TRIGGER core_journey_14_draft_changes BEFORE UPDATE OF draft, draft_updated_at, draft_updated_by, draft_updated_via, draft_ai ON core_journey
  FOR EACH ROW WHEN ((NEW.draft IS DISTINCT FROM OLD.draft
      OR NEW.draft_updated_at IS DISTINCT FROM OLD.draft_updated_at
      OR NEW.draft_updated_by IS DISTINCT FROM OLD.draft_updated_by
      OR NEW.draft_updated_via IS DISTINCT FROM OLD.draft_updated_via
      OR NEW.draft_ai IS DISTINCT FROM OLD.draft_ai)
      AND NEW.draft_rev IS DISTINCT FROM OLD.draft_rev + 1)
  EXECUTE FUNCTION core_journey_draft_changes();

-- core_journey_fixed (1170)
CREATE FUNCTION core_journey_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_fixed';
END
$$;
CREATE TRIGGER core_journey_13_fixed BEFORE UPDATE OF id, kind ON core_journey
  FOR EACH ROW WHEN (NEW.id IS DISTINCT FROM OLD.id OR NEW.kind IS DISTINCT FROM OLD.kind)
  EXECUTE FUNCTION core_journey_fixed();

-- core_journey_status (1170)
CREATE FUNCTION core_journey_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'archived' OR NEW.status = 'draft' THEN
    RAISE EXCEPTION 'core_journey_status';
  ELSIF NEW.status IN ('live', 'paused') AND NEW.current_version_id IS NULL THEN
    RAISE EXCEPTION 'core_journey_status';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_journey_12_status BEFORE UPDATE OF status ON core_journey
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION core_journey_status();

-- core_journey_current (1170)
CREATE FUNCTION core_journey_current() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.current_version_id IS NULL OR NOT EXISTS (SELECT 1 FROM core_journey_version v
      WHERE v.id = NEW.current_version_id AND v.journey_id = NEW.id
      AND v.number > COALESCE((SELECT o.number FROM core_journey_version o
      WHERE o.id = OLD.current_version_id), 0)) THEN
    RAISE EXCEPTION 'core_journey_current';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_journey_11_current BEFORE UPDATE OF current_version_id ON core_journey
  FOR EACH ROW WHEN (NEW.current_version_id IS DISTINCT FROM OLD.current_version_id)
  EXECUTE FUNCTION core_journey_current();

-- core_journey_archived (1170)
CREATE FUNCTION core_journey_archived() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_status';
END
$$;
CREATE TRIGGER core_journey_10_archived BEFORE UPDATE ON core_journey
  FOR EACH ROW WHEN (OLD.status = 'archived')
  EXECUTE FUNCTION core_journey_archived();

-- core_journey_no_delete (1170)
CREATE FUNCTION core_journey_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_fixed';
END
$$;
CREATE TRIGGER core_journey_no_delete BEFORE DELETE ON core_journey
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_no_delete();

-- core_journey_entry ------------------------------------------------------------------------------

-- core_journey_entry_new (1170)
CREATE FUNCTION core_journey_entry_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_journey_entry e WHERE e.id = NEW.id) THEN
    RAISE EXCEPTION 'core_journey_entry_fixed';
  ELSIF NEW.state IN ('finished', 'stopped') OR NOT EXISTS (SELECT 1 FROM core_journey j
      JOIN core_journey_version v ON v.journey_id = j.id WHERE j.id = NEW.journey_id
      AND v.id = NEW.version_id AND j.status = 'live') THEN
    RAISE EXCEPTION 'core_journey_not_live';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_journey_entry_new BEFORE INSERT ON core_journey_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_entry_new();

-- core_journey_entry_fixed (1170): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_journey_entry_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.journey_id IS DISTINCT FROM OLD.journey_id
      OR NEW.person_id IS DISTINCT FROM OLD.person_id
      OR NEW.entered_at IS DISTINCT FROM OLD.entered_at
      OR NEW.entered_by IS DISTINCT FROM OLD.entered_by
      OR NEW.entered_by_user IS DISTINCT FROM OLD.entered_by_user
      OR NEW.cause_standing IS DISTINCT FROM OLD.cause_standing
      OR NEW.cause_record IS DISTINCT FROM OLD.cause_record
      OR OLD.state IN ('finished', 'stopped') OR (NEW.version_id IS DISTINCT FROM OLD.version_id
      AND NOT EXISTS (SELECT 1 FROM core_journey_version v WHERE v.id = NEW.version_id
      AND v.journey_id = OLD.journey_id AND v.number > (SELECT o.number FROM core_journey_version o
      WHERE o.id = OLD.version_id))) THEN
    RAISE EXCEPTION 'core_journey_entry_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_journey_entry_fixed BEFORE UPDATE ON core_journey_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_entry_fixed();

-- core_journey_step_log ---------------------------------------------------------------------------

-- core_journey_step_log_no_update (1170)
CREATE FUNCTION core_journey_step_log_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_journey_step_log_fixed';
END
$$;
CREATE TRIGGER core_journey_step_log_no_update BEFORE UPDATE ON core_journey_step_log
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_step_log_no_update();

-- core_journey_step_log_new (1170): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_journey_step_log_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_journey_step_log l WHERE l.id = NEW.id) THEN
    RAISE EXCEPTION 'core_journey_step_log_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_journey_step_log_new BEFORE INSERT ON core_journey_step_log
  FOR EACH ROW
  EXECUTE FUNCTION core_journey_step_log_new();

-- core_screen_version -----------------------------------------------------------------------------

-- core_screen_version_insert (1490): the day is the UTC date of created_at
CREATE FUNCTION core_screen_version_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state != 'open' OR EXISTS (SELECT 1 FROM core_screen_version v WHERE v.id = NEW.id) THEN
    RAISE EXCEPTION 'core_screen_version_open_first';
  END IF;
  IF (SELECT count(*) FROM core_screen_version v WHERE v.kind = NEW.kind AND v.state = 'open'
      AND v.expires_at > NEW.created_at) >= 3 THEN
    RAISE EXCEPTION 'core_screen_version_too_many_open';
  END IF;
  IF coalesce((SELECT d.versions FROM core_screen_day d
      WHERE d.day = CAST(NEW.created_at AT TIME ZONE 'UTC' AS date)), 0) >= 50 THEN
    RAISE EXCEPTION 'core_screen_version_day_full';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_screen_version_insert BEFORE INSERT ON core_screen_version
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_version_insert();

-- core_screen_version_counted (1490): the day is the UTC date of created_at (SQLite cut it from the ISO string)
CREATE FUNCTION core_screen_version_counted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_screen_day (day, versions) VALUES (CAST(NEW.created_at AT TIME ZONE 'UTC' AS date), 1)
  ON CONFLICT (day) DO UPDATE SET versions = core_screen_day.versions + 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_screen_version_counted AFTER INSERT ON core_screen_version
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_version_counted();

-- core_screen_version_sealed_fixed (1490)
CREATE FUNCTION core_screen_version_sealed_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_screen_version_sealed';
END
$$;
CREATE TRIGGER core_screen_version_11_sealed_fixed BEFORE UPDATE ON core_screen_version
  FOR EACH ROW WHEN (OLD.state = 'sealed' OR NEW.id != OLD.id OR NEW.kind != OLD.kind)
  EXECUTE FUNCTION core_screen_version_sealed_fixed();

-- core_screen_version_seal (1490)
CREATE FUNCTION core_screen_version_seal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.file_count != (SELECT count(*) FROM core_screen_version_file f
      WHERE f.version_id = NEW.id) OR NEW.total_bytes != (SELECT coalesce(sum(f.size), 0) FROM core_screen_version_file f
      WHERE f.version_id = NEW.id) OR NOT EXISTS (SELECT 1 FROM core_screen_version_file f
      WHERE f.version_id = NEW.id AND f.path = NEW.entry) THEN
    RAISE EXCEPTION 'core_screen_version_seal_mismatch';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_screen_version_10_seal BEFORE UPDATE ON core_screen_version
  FOR EACH ROW WHEN (OLD.state = 'open' AND NEW.state = 'sealed')
  EXECUTE FUNCTION core_screen_version_seal();

-- core_screen_version_delete (1490)
CREATE FUNCTION core_screen_version_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_screen_version_hold h WHERE h.version_id = OLD.id)
      OR (SELECT count(*) FROM core_screen_version v WHERE v.state = 'sealed'
      AND v.kind = OLD.kind AND (v.sealed_at > OLD.sealed_at OR (v.sealed_at = OLD.sealed_at
      AND v.id > OLD.id))) < 10 THEN
    RAISE EXCEPTION 'core_screen_version_kept';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_screen_version_delete BEFORE DELETE ON core_screen_version
  FOR EACH ROW WHEN (OLD.state = 'sealed')
  EXECUTE FUNCTION core_screen_version_delete();

-- core_screen_version_file ------------------------------------------------------------------------

-- core_screen_version_file_insert (1490)
CREATE FUNCTION core_screen_version_file_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_screen_version v WHERE v.id = NEW.version_id
      AND v.state = 'open') OR NOT EXISTS (SELECT 1 FROM core_screen_blob b
      WHERE b.sha256 = NEW.sha256 AND b.size = NEW.size) THEN
    RAISE EXCEPTION 'core_screen_version_file_refused';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_screen_version_file_insert BEFORE INSERT ON core_screen_version_file
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_version_file_insert();

-- core_screen_version_file_update (1490)
CREATE FUNCTION core_screen_version_file_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_screen_version_sealed';
END
$$;
CREATE TRIGGER core_screen_version_file_update BEFORE UPDATE ON core_screen_version_file
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_version_file_update();

-- core_screen_version_file_delete (1490): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_screen_version_file_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_screen_version v WHERE v.id = OLD.version_id) THEN
    RAISE EXCEPTION 'core_screen_version_sealed';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_screen_version_file_delete BEFORE DELETE ON core_screen_version_file
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_version_file_delete();

-- core_screen_blob --------------------------------------------------------------------------------

-- core_screen_blob_insert (1490): a blob already stored is not stored again (RAISE(IGNORE)); the day is the UTC date of stored_at
CREATE FUNCTION core_screen_blob_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_screen_blob b WHERE b.sha256 = NEW.sha256
      OR b.object_key = NEW.object_key) THEN
    RETURN NULL;
  END IF;
  IF coalesce((SELECT d.bytes FROM core_screen_day d
      WHERE d.day = CAST(NEW.stored_at AT TIME ZONE 'UTC' AS date)), 0) + NEW.size > 262144000 THEN
    RAISE EXCEPTION 'core_screen_day_full';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_screen_blob_insert BEFORE INSERT ON core_screen_blob
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_blob_insert();

-- core_screen_blob_counted (1490): the day is the UTC date of stored_at
CREATE FUNCTION core_screen_blob_counted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_screen_day (day, bytes) VALUES (CAST(NEW.stored_at AT TIME ZONE 'UTC' AS date), NEW.size)
  ON CONFLICT (day) DO UPDATE SET bytes = core_screen_day.bytes + NEW.size;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_screen_blob_counted AFTER INSERT ON core_screen_blob
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_blob_counted();

-- core_screen_blob_update (1490)
CREATE FUNCTION core_screen_blob_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_screen_blob_fixed';
END
$$;
CREATE TRIGGER core_screen_blob_update BEFORE UPDATE ON core_screen_blob
  FOR EACH ROW WHEN (NEW.sha256 != OLD.sha256 OR NEW.size != OLD.size
      OR NEW.object_key != OLD.object_key)
  EXECUTE FUNCTION core_screen_blob_update();

-- core_screen_blob_delete (1490): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_screen_blob_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_screen_version_file f WHERE f.sha256 = OLD.sha256) THEN
    RAISE EXCEPTION 'core_screen_blob_in_use';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_screen_blob_delete BEFORE DELETE ON core_screen_blob
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_blob_delete();

-- core_screen_version_upload ----------------------------------------------------------------------

-- core_screen_version_upload_insert (1490): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_screen_version_upload_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_screen_version_upload u WHERE u.version_id = NEW.version_id
      AND u.sha256 = NEW.sha256) THEN
    IF NOT EXISTS (SELECT 1 FROM core_screen_version v WHERE v.id = NEW.version_id
        AND v.state = 'open') THEN
      RAISE EXCEPTION 'core_screen_version_not_open';
    END IF;
    IF (SELECT count(*) FROM core_screen_version_upload u
        WHERE u.version_id = NEW.version_id) >= 1000 THEN
      RAISE EXCEPTION 'core_screen_version_too_many_files';
    END IF;
    IF (SELECT coalesce(sum(u.size), 0) FROM core_screen_version_upload u
        WHERE u.version_id = NEW.version_id) + NEW.size > 52428800 THEN
      RAISE EXCEPTION 'core_screen_version_too_large';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_screen_version_upload_insert BEFORE INSERT ON core_screen_version_upload
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_version_upload_insert();

-- core_screen_version_hold ------------------------------------------------------------------------

-- core_screen_version_hold_insert (1490): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_screen_version_hold_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_screen_version v WHERE v.id = NEW.version_id
      AND v.state = 'sealed') THEN
    RAISE EXCEPTION 'core_screen_version_not_sealed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_screen_version_hold_insert BEFORE INSERT ON core_screen_version_hold
  FOR EACH ROW
  EXECUTE FUNCTION core_screen_version_hold_insert();
