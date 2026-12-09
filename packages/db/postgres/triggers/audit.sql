-- The triggers of the audit trail: entries, changes, redactions and purges,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_audit_redactions ---------------------------------------------------------------------------

-- core_audit_redactions_no_update (0008)
CREATE FUNCTION core_audit_redactions_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_audit_redactions is append-only';
END
$$;
CREATE TRIGGER core_audit_redactions_no_update BEFORE UPDATE ON core_audit_redactions
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_redactions_no_update();

-- core_audit_redactions_apply_change (0008): a redaction erases the change's before and after values
CREATE FUNCTION core_audit_redactions_apply_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_audit_changes SET diff = (
      SELECT coalesce(jsonb_object_agg(j.key,
        jsonb_build_object('before', '[erased]', 'after', '[erased]')), '{}'::jsonb)
      FROM jsonb_each(CASE WHEN jsonb_typeof(core_audit_changes.diff) = 'object'
          THEN core_audit_changes.diff END) j)
  WHERE id = NEW.change_id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_audit_redactions_apply_change AFTER INSERT ON core_audit_redactions
  FOR EACH ROW WHEN (NEW.change_id IS NOT NULL)
  EXECUTE FUNCTION core_audit_redactions_apply_change();

-- core_audit_redactions_apply_audit (0400): a redaction erases the entry's input, result and error (keeping the error's code)
CREATE FUNCTION core_audit_redactions_apply_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_audit SET
    input = '"[erased]"',
    result = CASE WHEN result IS NULL THEN NULL ELSE '"[erased]"'::jsonb END,
    error = CASE WHEN error IS NULL THEN NULL
      ELSE jsonb_build_object('code', error -> 'code', 'message', '[erased]') END
  WHERE id = NEW.audit_id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_audit_redactions_apply_audit AFTER INSERT ON core_audit_redactions
  FOR EACH ROW WHEN (NEW.audit_id IS NOT NULL)
  EXECUTE FUNCTION core_audit_redactions_apply_audit();

-- core_audit_redactions_no_delete (0400): past the latest purge's cutoff, with an audit retention set (no purge yet: kept, as SQLite's comparison with '' was false)
CREATE FUNCTION core_audit_redactions_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
      (SELECT value ->> 'years' FROM core_settings WHERE key = 'audit_retention') IS NOT NULL
      AND coalesce(coalesce(
        (SELECT a.at FROM core_audit a WHERE a.id = OLD.audit_id),
        (SELECT c.at FROM core_audit_changes c WHERE c.id = OLD.change_id)
      ) < (SELECT max(cutoff) FROM core_audit_purges), false)
    ) THEN
    RAISE EXCEPTION 'core_audit_redactions is append-only';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_audit_redactions_no_delete BEFORE DELETE ON core_audit_redactions
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_redactions_no_delete();

-- core_audit_changes ------------------------------------------------------------------------------

-- core_audit_changes_no_update (0008): append-only, but for a redaction's erasing of the diff (json_group_object is jsonb_object_agg)
CREATE FUNCTION core_audit_changes_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
      EXISTS (SELECT 1 FROM core_audit_redactions r WHERE r.change_id = OLD.id)
      AND NEW.id IS NOT DISTINCT FROM OLD.id
      AND NEW.audit_id IS NOT DISTINCT FROM OLD.audit_id
      AND NEW.object_type IS NOT DISTINCT FROM OLD.object_type
      AND NEW.record_id IS NOT DISTINCT FROM OLD.record_id
      AND NEW.action IS NOT DISTINCT FROM OLD.action
      AND NEW.at IS NOT DISTINCT FROM OLD.at
      AND NEW.diff IS NOT DISTINCT FROM (
      SELECT coalesce(jsonb_object_agg(j.key,
        jsonb_build_object('before', '[erased]', 'after', '[erased]')), '{}'::jsonb)
      FROM jsonb_each(CASE WHEN jsonb_typeof(OLD.diff) = 'object' THEN OLD.diff END) j)
    ) THEN
    RAISE EXCEPTION 'core_audit_changes is append-only';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_audit_changes_no_update BEFORE UPDATE ON core_audit_changes
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_changes_no_update();

-- core_audit_changes_no_delete (0061): past the latest purge's cutoff, with an audit retention set (no purge yet: kept, as SQLite's comparison with '' was false)
CREATE FUNCTION core_audit_changes_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
      (SELECT value ->> 'years' FROM core_settings WHERE key = 'audit_retention') IS NOT NULL
      AND coalesce(OLD.at < (SELECT max(cutoff) FROM core_audit_purges), false)
    ) THEN
    RAISE EXCEPTION 'core_audit_changes is append-only';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_audit_changes_no_delete BEFORE DELETE ON core_audit_changes
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_changes_no_delete();

-- core_audit_purges -------------------------------------------------------------------------------

-- core_audit_purges_no_update (0061)
CREATE FUNCTION core_audit_purges_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_audit_purges is append-only';
END
$$;
CREATE TRIGGER core_audit_purges_no_update BEFORE UPDATE ON core_audit_purges
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_purges_no_update();

-- core_audit_purges_no_delete (0061)
CREATE FUNCTION core_audit_purges_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_audit_purges is append-only';
END
$$;
CREATE TRIGGER core_audit_purges_no_delete BEFORE DELETE ON core_audit_purges
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_purges_no_delete();

-- core_audit_purges_check (0061): the cutoff is at least the retention years before now, and those years are the setting's
CREATE FUNCTION core_audit_purges_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
      to_jsonb(NEW.retention_years) IS NOT DISTINCT FROM (
        SELECT value -> 'years' FROM core_settings WHERE key = 'audit_retention')
      AND NEW.cutoff <= now() - make_interval(years => CAST(NEW.retention_years AS int))
    ) THEN
    RAISE EXCEPTION 'audit purge cutoff is inside the retention window';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_audit_purges_check BEFORE INSERT ON core_audit_purges
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_purges_check();

-- core_audit --------------------------------------------------------------------------------------

-- core_audit_no_update (0400): append-only, but for a redaction's erasing of input, result and error
CREATE FUNCTION core_audit_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
      EXISTS (SELECT 1 FROM core_audit_redactions r WHERE r.audit_id = OLD.id)
      AND NEW.id IS NOT DISTINCT FROM OLD.id
      AND NEW.at IS NOT DISTINCT FROM OLD.at
      AND NEW.operation IS NOT DISTINCT FROM OLD.operation
      AND NEW.risk IS NOT DISTINCT FROM OLD.risk
      AND NEW.actor IS NOT DISTINCT FROM OLD.actor
      AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
      AND NEW.origin IS NOT DISTINCT FROM OLD.origin
      AND NEW.gate_decision IS NOT DISTINCT FROM OLD.gate_decision
      AND NEW.outcome IS NOT DISTINCT FROM OLD.outcome
      AND NEW.input IS NOT DISTINCT FROM '"[erased]"'::jsonb
      AND NEW.result IS NOT DISTINCT FROM (CASE WHEN OLD.result IS NULL THEN NULL
        ELSE '"[erased]"'::jsonb END)
      AND NEW.error IS NOT DISTINCT FROM (CASE WHEN OLD.error IS NULL THEN NULL
      ELSE jsonb_build_object('code', OLD.error -> 'code', 'message', '[erased]') END)
    ) THEN
    RAISE EXCEPTION 'core_audit is append-only';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_audit_no_update BEFORE UPDATE ON core_audit
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_no_update();

-- core_audit_no_delete (0400): past the latest purge's cutoff, with an audit retention set (no purge yet: kept, as SQLite's comparison with '' was false)
CREATE FUNCTION core_audit_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
      (SELECT value ->> 'years' FROM core_settings WHERE key = 'audit_retention') IS NOT NULL
      AND coalesce(OLD.at < (SELECT max(cutoff) FROM core_audit_purges), false)
    ) THEN
    RAISE EXCEPTION 'core_audit is append-only';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_audit_no_delete BEFORE DELETE ON core_audit
  FOR EACH ROW
  EXECUTE FUNCTION core_audit_no_delete();
